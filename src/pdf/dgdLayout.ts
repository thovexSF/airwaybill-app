import { DGDItem } from '../types/dgd'

/**
 * How typed values fit the Shipper's Declaration: wrapping, letter size, row heights and which items
 * go on which sheet. `DGDDocument` (PDF) and `DGDOverlay` (editing on the sheet) both read it, so what
 * is typed takes the same room on screen as on paper. Coordinates are PDF points.
 */

/** Table geometry, read off the sheet: column rules, header bottom and the dotted footer rule. */
export const COL = [48.5, 86, 239.5, 277.5, 312, 442, 477.5, 558]
export const BODY_TOP = 405
export const BODY_BOTTOM = 605
/** A row never gets shorter than this (two lines); it grows with its longest cell. */
export const ROW_H = 20
const ROWS_TOP = BODY_TOP + 4
const ROWS_H = BODY_BOTTOM - ROWS_TOP
export const CELL_SIZE = 7.2
export const CELL_LEADING = 1.1
const MIN_SIZE = 5

/** Advance widths of Helvetica and Helvetica-Bold, characters 32 to 126, in thousandths of an em. */
const REGULAR = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584]
const BOLD = [278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 333, 333, 584, 584, 584, 611, 975, 722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 333, 278, 333, 584, 556, 333, 556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500, 389, 280, 389, 584]

function textWidth(text: string, size: number, bold: boolean): number {
  const table = bold ? BOLD : REGULAR
  let w = 0
  // An accented letter is as wide as its plain one.
  for (const ch of text.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) w += table[ch.charCodeAt(0) - 32] ?? (ch === '—' ? 1000 : 600)
  return (w / 1000) * size
}

/** Breaks at spaces, and inside a word only when the word alone is wider than the box. */
export function wrapText(text: string, width: number, size: number, bold: boolean): string[] {
  const out: string[] = []
  for (const paragraph of text.replace(/\r/g, '').split('\n')) {
    let line = ''
    for (const token of paragraph.match(/\s+|\S+/g) ?? []) {
      if (textWidth((line + token).trimEnd(), size, bold) <= width) { line += token; continue }
      if (line.trim()) { out.push(line.trimEnd()); line = '' }
      if (!token.trim()) continue
      for (const ch of token) {
        if (line && textWidth(line + ch, size, bold) > width) { out.push(line); line = '' }
        line += ch
      }
    }
    out.push(line.trimEnd())
  }
  return out
}

export interface TextBox { width: number; height: number; size: number; leading?: number; bold?: boolean }

/** The largest letter, down to 5pt, at which the text fits a box without splitting a word. */
export function fitSize(text: string = '', box: TextBox): number {
  const { width, height, size: max, leading = 1.2, bold = true } = box
  const words = text.split(/\s+/)
  let size = max
  while (size > MIN_SIZE) {
    const whole = words.every(w => textWidth(w, size, bold) <= width)
    // A hair of slack so a box measured for exactly n lines holds n.
    if (whole && wrapText(text, width, size, bold).length * size * leading <= height + 0.5) break
    size = Math.max(MIN_SIZE, size - 0.25)
  }
  return size
}

export type DGDCellKey = 'unIdNo' | 'properShippingName' | 'classDivision' | 'packingGroup' | 'quantity' | 'packingInstruction' | 'authorization'

const CELLS: { key: DGDCellKey; x: number; width: number; bold?: boolean }[] = [
  { key: 'unIdNo', x: COL[0] + 3, width: COL[1] - COL[0] - 6 },
  { key: 'properShippingName', x: COL[1] + 3, width: COL[2] - COL[1] - 6, bold: true },
  { key: 'classDivision', x: COL[2] + 3, width: COL[3] - COL[2] - 6 },
  { key: 'packingGroup', x: COL[3] + 3, width: COL[4] - COL[3] - 6 },
  { key: 'quantity', x: COL[4] + 3, width: COL[5] - COL[4] - 6 },
  // The narrowest column for what it has to hold (a radioactive label category, TI, dimensions).
  { key: 'packingInstruction', x: COL[5] + 2, width: COL[6] - COL[5] - 3 },
  // Stops short of the frame: the on-screen editor puts the row's × there.
  { key: 'authorization', x: COL[6] + 3, width: COL[7] - COL[6] - 15 },
]

export interface DGDCell { x: number; width: number; size: number; bold: boolean; lines: string[] }
export interface DGDRow { item: DGDItem; top: number; height: number; cells: Record<DGDCellKey, DGDCell> }

function cellText(item: DGDItem, key: DGDCellKey): string {
  if (key === 'classDivision' && item.subsidiaryRisk) return `${item.classDivision} (${item.subsidiaryRisk})`
  return String(item[key] ?? '')
}

function layoutItem(item: DGDItem): Omit<DGDRow, 'top'> {
  // One item has to fit on one sheet, so a huge one is set smaller as a whole.
  for (let cap = CELL_SIZE; ; cap = Math.max(MIN_SIZE, cap - 0.4)) {
    const cells = {} as Record<DGDCellKey, DGDCell>
    let height = ROW_H
    for (const { key, x, width, bold = false } of CELLS) {
      const text = cellText(item, key)
      const size = fitSize(text, { width, height: Infinity, size: cap, leading: CELL_LEADING, bold })
      const lines = wrapText(text, width, size, bold)
      cells[key] = { x, width, size, bold, lines }
      height = Math.max(height, lines.length * size * CELL_LEADING + 4)
    }
    if (height <= ROWS_H || cap === MIN_SIZE) return { item, height: Math.min(height, ROWS_H), cells }
  }
}

/** The table rows of each sheet. The box is fixed, so what does not fit continues on the next one. */
export function layoutItems(items: DGDItem[]): DGDRow[][] {
  const sheets: DGDRow[][] = [[]]
  let used = 0
  for (const item of items) {
    const row = layoutItem(item)
    if (used + row.height > ROWS_H) { sheets.push([]); used = 0 }
    sheets[sheets.length - 1].push({ ...row, top: ROWS_TOP + used })
    used += row.height
  }
  return sheets
}

/** Where the next, still empty, row of a sheet would start; null when the box is full. */
export function nextRowTop(rows: DGDRow[]): number | null {
  const last = rows[rows.length - 1]
  const top = last ? last.top + last.height : ROWS_TOP
  return top + ROW_H <= BODY_BOTTOM ? top : null
}

/** The boxes outside the table, with the letter each one starts from. */
export const FIELD_BOX = {
  shipper: { width: 234, height: 52, size: 9 },
  consignee: { width: 234, height: 46, size: 9 },
  reference: { width: 84, height: 10, size: 8 },
  departure: { width: 112, height: 37, size: 8 },
  destination: { width: 98, height: 12, size: 10 },
  handling: { width: 498, height: 24, size: 8, bold: false },
  // Two small lines fit above the date.
  signatory: { width: 196, height: 13, size: 8.5 },
}
