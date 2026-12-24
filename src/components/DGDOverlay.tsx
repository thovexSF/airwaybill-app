import React from 'react'
import { useTranslation } from 'react-i18next'
import { DGDData, DGDItem } from '../types/dgd'
import type { SignatureState } from '../lib/dgdSignature'
import {
  LOGO_BOX, CARGO_ONLY_BOX, NON_RADIOACTIVE_BOX, PASSENGER_BOX, RADIOACTIVE_BOX, SIGNATURE_BOX,
} from '../pdf/DGDDocument'
import { CELL_LEADING, CELL_SIZE, COL, DGDRow, FIELD_BOX, ROW_H, fitSize, nextRowTop } from '../pdf/dgdLayout'

/**
 * Editable fields laid over the rendered Shipper's Declaration, in the same point coordinates
 * `DGDDocument` places its values at, so typing feels like filling in the paper form. While this
 * is mounted the preview PDF is rendered with `hideValues`, so a value is never drawn twice.
 */
export function DGDOverlay({ data, scale, pageIndex, rows, isLastSheet, onField, onItem, onAddItem, onRemoveItem, signature, hasProfileSignature, onSign, onClearSignature, logo, onLogoFile, onClearLogo }: {
  data: DGDData
  /** CSS pixels per PDF point. */
  scale: number
  pageIndex: number
  /** The table rows printed on this sheet. */
  rows: DGDRow[]
  isLastSheet: boolean
  onField: (patch: Partial<DGDData>) => void
  onItem: (id: string, key: keyof DGDItem, value: string) => void
  onAddItem: (key: keyof DGDItem, value: string) => void
  onRemoveItem: (id: string) => void
  signature: SignatureState
  hasProfileSignature: boolean
  onSign: () => void
  onClearSignature: () => void
  /** Resolved logo, already drawn by the PDF. The box only receives a replacement. */
  logo?: string
  onLogoFile: (file: File) => void
  onClearLogo: () => void
}) {
  const { t } = useTranslation()
  const px = (v: number) => v * scale
  const box = (x: number, y: number, w: number, h: number): React.CSSProperties => ({
    position: 'absolute', left: px(x), top: px(y), width: px(w), height: px(h),
  })
  /** An input whose text baseline lands on `baseline`, like `At` in the PDF. */
  const line = (x: number, baseline: number, w: number, size: number) =>
    box(x - 1, baseline - size * 1.02, w, size * 1.35)
  const font = (size: number, bold = true): React.CSSProperties => ({
    fontFamily: 'Helvetica, Arial, sans-serif', fontSize: px(size), fontWeight: bold ? 700 : 400, lineHeight: 1.2,
  })

  const first = pageIndex === 0
  // One empty row after the last item, while the box has room for it.
  const emptyTop = isLastSheet ? nextRowTop(rows) : null

  const cell = (row: DGDRow | undefined, top: number, key: keyof DGDItem, opts: { x: number; w: number; size?: number; bold?: boolean; placeholder?: string; line?: boolean }) => {
    const item = row?.item
    const common = {
      className: 'dgdo-in dgdo-cell',
      'aria-label': key,
      style: { ...box(opts.x, top, opts.w + 0.5, (row?.height ?? ROW_H) - 2), ...font(opts.size ?? CELL_SIZE, !!opts.bold), lineHeight: CELL_LEADING },
      value: item ? String(item[key] ?? '') : '',
      placeholder: opts.placeholder,
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        item ? onItem(item.id, key, e.target.value) : onAddItem(key, e.target.value),
    }
    return opts.line
      ? <input {...common} style={{ ...common.style, height: px(CELL_SIZE * 1.25) }} />
      : <textarea {...common} />
  }

  const tableRow = (row: DGDRow | undefined, top: number, hints: boolean) => {
    const at = (key: 'unIdNo' | 'properShippingName' | 'quantity' | 'packingInstruction' | 'authorization', i: number, inset = 3, trim = 6) => {
      const c = row?.cells[key]
      return c ? { x: c.x, w: c.width, size: c.size, bold: c.bold } : { x: COL[i] + inset, w: COL[i + 1] - COL[i] - trim, bold: key === 'properShippingName' }
    }
    return (
      <>
        {cell(row, top, 'unIdNo', { ...at('unIdNo', 0), placeholder: hints ? 'UN1234' : undefined })}
        {cell(row, top, 'properShippingName', { ...at('properShippingName', 1), placeholder: hints ? t('dgd.overlay.psn') : undefined })}
        {cell(row, top, 'classDivision', { x: COL[2] + 2, w: 17, line: true, placeholder: hints ? t('dgd.overlay.cls') : undefined })}
        {cell(row, top, 'subsidiaryRisk', { x: COL[2] + 19, w: 17, line: true, placeholder: hints ? t('dgd.overlay.sub') : undefined })}
        <select className="dgdo-in" aria-label="Packing group"
          style={{ ...box(COL[3] + 2, top - 1, COL[4] - COL[3] - 4, ROW_H - 9), ...font(CELL_SIZE, false), appearance: 'none' }}
          value={row?.item.packingGroup ?? ''}
          onChange={e => (row ? onItem(row.item.id, 'packingGroup', e.target.value) : onAddItem('packingGroup', e.target.value))}>
          <option value="">{hints ? 'PG' : ''}</option>
          <option value="I">I</option><option value="II">II</option><option value="III">III</option>
        </select>
        {cell(row, top, 'quantity', { ...at('quantity', 4), placeholder: hints ? t('dgd.overlay.qty') : undefined })}
        {cell(row, top, 'packingInstruction', { ...at('packingInstruction', 5, 2, 3), placeholder: hints ? 'Y341' : undefined })}
        {cell(row, top, 'authorization', at('authorization', 6, 3, 15))}
        {row && (
          <button type="button" className="dgdo-x" title={t('dgd.overlay.removeLine')} aria-label={t('dgd.overlay.removeLine')}
            style={{ ...box(COL[7] - 11, top + 1, 9, 10), fontSize: px(9) }}
            onClick={() => onRemoveItem(row.item.id)}>×</button>
        )}
      </>
    )
  }

  return (
    <div style={{ position: 'absolute', inset: 0 }}>
      <style>{`
        .dgdo-in { background: transparent; border: 0; outline: 0; padding: 0 1px; margin: 0; resize: none; color: #000; box-sizing: border-box; overflow: hidden; }
        .dgdo-cell { padding: 0; overflow-wrap: anywhere; }
        .dgdo-in:hover { background: rgba(60,120,255,0.07); box-shadow: 0 0 0 1px rgba(60,120,255,0.25); }
        .dgdo-in:focus { background: rgba(255,240,150,0.45); box-shadow: 0 0 0 1px rgba(200,150,0,0.6); }
        .dgdo-in::placeholder { color: rgba(0,0,0,0.28); font-weight: 400; }
        .dgdo-opt { position: absolute; background: transparent; border: 0; padding: 0; cursor: pointer; }
        .dgdo-opt:hover { background: rgba(60,120,255,0.12); }
        .dgdo-x { position: absolute; background: none; border: 0; padding: 0; color: #b00; cursor: pointer; line-height: 1; opacity: 0.35; }
        .dgdo-x:hover { opacity: 1; }
        .dgdo-sign { position: absolute; background: rgba(139,0,0,0.04); border: 1px dashed rgba(139,0,0,0.45); color: var(--red); font-family: Helvetica, Arial, sans-serif; font-weight: 700; cursor: pointer; padding: 0; border-radius: 3px; }
        .dgdo-sign:hover { background: rgba(139,0,0,0.1); }
        .dgdo-logo:hover { background: rgba(60,120,255,0.07); box-shadow: 0 0 0 1px rgba(60,120,255,0.25); }
      `}</style>

      {first && (
        <>
          <textarea className="dgdo-in" aria-label="Shipper" style={{ ...box(53, 56, 236, 54), ...font(fitSize(data.shipperNameAndAddress, FIELD_BOX.shipper)) }}
            value={data.shipperNameAndAddress} onChange={e => onField({ shipperNameAndAddress: e.target.value })} />
          <input className="dgdo-in" aria-label="Air Waybill No." placeholder="999-12345675" style={{ ...line(420, 53, 134, 10), ...font(10) }}
            value={data.awbNo} onChange={e => onField({ awbNo: e.target.value })} />
          <input className="dgdo-in" aria-label="Shipper's reference" style={{ ...line(470, 100, 86, 8), ...font(fitSize(data.shipperReference, FIELD_BOX.reference)) }}
            value={data.shipperReference} onChange={e => onField({ shipperReference: e.target.value })} />
          <textarea className="dgdo-in" aria-label="Consignee" style={{ ...box(53, 138, 236, 48), ...font(fitSize(data.consigneeNameAndAddress, FIELD_BOX.consignee)) }}
            value={data.consigneeNameAndAddress} onChange={e => onField({ consigneeNameAndAddress: e.target.value })} />
          <div
            title={t('dgd.overlay.logoHint')}
            tabIndex={0}
            onPaste={e => {
              const f = [...e.clipboardData.files].find(x => x.type.startsWith('image/'))
              if (!f) return
              e.preventDefault()
              onLogoFile(f)
            }}
            className="dgdo-logo"
            style={{ ...box(LOGO_BOX[0], LOGO_BOX[1], LOGO_BOX[2], LOGO_BOX[3]), cursor: 'pointer' }}
          >
            <label style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', border: logo ? '1px dashed transparent' : '1px dashed rgba(0,0,0,0.35)', borderRadius: 2 }}>
              {!logo && <span style={{ fontSize: px(8), color: 'rgba(0,0,0,0.35)', fontFamily: 'Helvetica, Arial, sans-serif' }}>Logo</span>}
              <input type="file" accept="image/png,image/jpeg,image/webp" style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) onLogoFile(f) }} />
            </label>
            {logo && (
              <button type="button" className="dgdo-x" title={t('dgd.fields.logoRemoveTitle')} aria-label={t('dgd.fields.logoRemoveTitle')}
                style={{ position: 'absolute', top: 0, right: 0, fontSize: px(10) }}
                onMouseDown={e => e.preventDefault()}
                onClick={e => { e.preventDefault(); e.stopPropagation(); onClearLogo() }}>×</button>
            )}
          </div>

          <textarea className="dgdo-in" aria-label="Airport of departure" placeholder="SCL" style={{ ...box(186, 258, 114, 38), ...font(fitSize(data.airportOfDeparture, FIELD_BOX.departure)), lineHeight: 1.15 }}
            value={data.airportOfDeparture} onChange={e => onField({ airportOfDeparture: e.target.value.toUpperCase() })} />
          <input className="dgdo-in" aria-label="Airport of destination" placeholder="MIA" style={{ ...line(182, 313, 100, 10), ...font(fitSize(data.airportOfDestination, FIELD_BOX.destination)) }}
            value={data.airportOfDestination} onChange={e => onField({ airportOfDestination: e.target.value.toUpperCase() })} />

          {[
            [PASSENGER_BOX, t('dgd.fields.passengerCargo'), () => onField({ shipmentType: 'passenger_and_cargo' })],
            [CARGO_ONLY_BOX, t('dgd.fields.cargoOnly'), () => onField({ shipmentType: 'cargo_only' })],
            [NON_RADIOACTIVE_BOX, t('dgd.fields.nonRadioactive'), () => onField({ isRadioactive: false })],
            [RADIOACTIVE_BOX, t('dgd.fields.radioactive'), () => onField({ isRadioactive: true })],
          ].map(([b, title, onClick], i) => {
            const [x1, y1, x2, y2] = b as number[]
            return <button key={i} type="button" className="dgdo-opt" title={t('dgd.overlay.clickToSelect', { title })} aria-label={title as string}
              style={box(x1, y1, x2 - x1, y2 - y1)} onClick={onClick as () => void} />
          })}

          <textarea className="dgdo-in" aria-label="Additional handling information" style={{ ...box(53, 632, 500, 25), ...font(fitSize(data.additionalHandling, FIELD_BOX.handling), false) }}
            value={data.additionalHandling} onChange={e => onField({ additionalHandling: e.target.value })} />

          <input className="dgdo-in" aria-label={t('dgd.fields.signatory')} placeholder={t('dgd.overlay.name')} style={{ ...line(359, 693, 92, 8.5), ...font(fitSize(data.signatoryName, { width: 89, height: 10.5, size: 8.5 })) }}
            value={data.signatoryName} onChange={e => onField({ signatoryName: e.target.value })} />
          <input className="dgdo-in" aria-label={t('dgd.fields.title')} placeholder={t('dgd.fields.title')} style={{ ...line(454, 693, 103, 8.5), ...font(fitSize(data.signatoryTitle, { width: 100, height: 10.5, size: 8.5 })) }}
            value={data.signatoryTitle} onChange={e => onField({ signatoryTitle: e.target.value })} />
          {signature === 'valid' ? (
            <button type="button" className="dgdo-x" title={t('dgd.overlay.removeSignature')} aria-label={t('dgd.overlay.removeSignature')}
              style={{ ...box(SIGNATURE_BOX[0] + SIGNATURE_BOX[2] - 6, SIGNATURE_BOX[1] - 3, 10, 10), fontSize: px(10), opacity: 0.6 }}
              onClick={onClearSignature}>×</button>
          ) : hasProfileSignature ? (
            <button type="button" className="dgdo-sign" title={t('dgd.overlay.signTitle')} aria-label={t('dgd.overlay.sign')}
              style={{ ...box(SIGNATURE_BOX[0] - 2, SIGNATURE_BOX[1] - 2, SIGNATURE_BOX[2] + 4, SIGNATURE_BOX[3] + 12), fontSize: px(7) }}
              onClick={onSign}>
              {signature === 'modified' ? t('dgd.overlay.signAgain') : t('dgd.overlay.clickToSign')}
            </button>
          ) : (
            <div title={t('dgd.overlay.uploadSignatureTitle')} style={{ ...box(SIGNATURE_BOX[0] - 2, SIGNATURE_BOX[1] + 6, SIGNATURE_BOX[2] + 4, 22), fontSize: px(6), color: 'rgba(0,0,0,0.35)', fontFamily: 'Helvetica, Arial, sans-serif', lineHeight: 1.2 }}>
              {t('dgd.overlay.noSignature')}
            </div>
          )}
          <input className="dgdo-in" aria-label={t('dgd.fields.date')} placeholder={t('dgd.fields.date')} style={{ ...line(456, 709, 101, 9), ...font(9) }}
            value={data.signatureDate} onChange={e => onField({ signatureDate: e.target.value })} />
        </>
      )}

      {/* One list with the empty row at its end: its first letter turns it into an item without losing the focus. */}
      {[...rows, ...(emptyTop !== null ? [undefined] : [])].map((row, r) => (
        <React.Fragment key={r}>{tableRow(row, row?.top ?? emptyTop!, r === 0)}</React.Fragment>
      ))}
    </div>
  )
}
