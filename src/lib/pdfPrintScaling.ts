/**
 * Marks a PDF to print at actual size (/ViewerPreferences /PrintScaling /None).
 * Chrome's print dialog otherwise defaults to "fit to printable area", which
 * shrinks the page and adds the printer's own margin on top of the sheet's.
 *
 * react-pdf exposes no viewer preferences, so this appends an incremental
 * update that rewrites one plain object: the catalog's /ViewerPreferences
 * dictionary (react-pdf writes one with /DisplayDocTitle), or the catalog
 * itself when there is none. Anything it does not recognise is returned as is.
 */
export async function withActualSizePrinting(blob: Blob): Promise<Blob> {
  const bytes = new Uint8Array(await blob.arrayBuffer())
  const text = new TextDecoder('latin1').decode(bytes)

  const trailerAt = text.lastIndexOf('trailer')
  const startxref = /startxref\s+(\d+)\s+%%EOF\s*$/.exec(text)
  if (trailerAt < 0 || !startxref) return blob
  const trailer = text.slice(trailerAt, startxref.index)
  const root = /\/Root\s+(\d+)\s+(\d+)\s+R/.exec(trailer)
  const size = /\/Size\s+(\d+)/.exec(trailer)
  if (!root || !size) return blob
  const info = /\/Info\s+\d+\s+\d+\s+R/.exec(trailer)?.[0] ?? ''

  // The body of a flat dictionary object, or null.
  const dict = (num: string, gen: string) => {
    const m = new RegExp(`(?:^|\\s)${num}\\s+${gen}\\s+obj\\s*<<([^<>]*)>>\\s*endobj`).exec(text)
    return m ? m[1] : null
  }

  const catalog = dict(root[1], root[2])
  if (catalog === null) return blob
  const prefsRef = /\/ViewerPreferences\s+(\d+)\s+(\d+)\s+R/.exec(catalog)
  let num = root[1], gen = root[2], body: string
  if (prefsRef) {
    const prefs = dict(prefsRef[1], prefsRef[2])
    if (prefs === null) return blob
    if (prefs.includes('/PrintScaling')) return blob
    ;[num, gen] = [prefsRef[1], prefsRef[2]]
    body = `${prefs} /PrintScaling /None\n`
  } else {
    if (catalog.includes('/ViewerPreferences')) return blob
    body = `${catalog} /ViewerPreferences << /PrintScaling /None >>\n`
  }

  const lead = bytes[bytes.length - 1] === 0x0a ? '' : '\n'
  const objAt = bytes.length + lead.length
  const obj = `${num} ${gen} obj\n<<${body}>>\nendobj\n`
  const xrefAt = objAt + obj.length
  const update =
    lead + obj +
    `xref\n${num} 1\n${String(objAt).padStart(10, '0')} ${gen.padStart(5, '0')} n \n` +
    `trailer\n<< /Size ${size[1]} /Root ${root[1]} ${root[2]} R ${info} /Prev ${startxref[1]} >>\n` +
    `startxref\n${xrefAt}\n%%EOF\n`

  return new Blob([bytes, new TextEncoder().encode(update)], { type: 'application/pdf' })
}
