import React, { useState, useEffect, useRef, useCallback } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { pdf } from '@react-pdf/renderer'
import { Document, Page } from 'react-pdf'
import '../lib/pdfWorker'
import 'react-pdf/dist/Page/AnnotationLayer.css'
import 'react-pdf/dist/Page/TextLayer.css'
import { StructuredFormPanel } from '../components/StructuredFormPanel'
import { FormDialog } from '../components/FormDialog'
import { CopiesDialog } from '../components/CopiesDialog'
import { FwbPreviewDialog } from '../components/FwbPreviewDialog'
import { EawbSuggestionsButton } from '../components/EawbSuggestionsButton'
import { AWBOverlay } from '../components/AWBOverlay'
import { AWBDocument } from '../pdf/AWBDocument'
import { AWBData, defaultAWBData } from '../types/awb'
import { exampleAWB } from '../data/example'
import { applyAirlineForPrefix, dedupeCarrierAddress } from '../lib/airlines'
import { useAuth } from '../auth/AuthContext'
import { saveAWB, getAWB } from '../lib/awbService'
import { saveDocument } from '../lib/documentService'
import { awbToLabel } from '../lib/awbToLabel'
import { awbSerial8 } from '../lib/awbCheckDigit'
import { usePlan } from '../lib/usePlan'
import { recordPdfDownload } from '../lib/pdfQuota'
import { supabase } from '../lib/supabase'
import { isPartnerHost } from '../lib/partnerHost'
import { LangSwitcher } from '../components/LangSwitcher'
import { DraftToggle } from '../components/DraftToggle'
import { usePostHog } from '@posthog/react'


/** Ancho inicial del panel formulario (~58% en modal hub, ~52% en editor full). */
function initialFormWidth(): number {
  if (typeof window === 'undefined') return 640
  const hub = document.documentElement.getAttribute('data-hub-modal') === '1' || !!document.querySelector('.hub-inline-editor')
  const ratio = hub ? 0.62 : 0.52
  return Math.min(920, Math.max(440, Math.round(window.innerWidth * ratio)))
}

/** The sheet is wider than a phone at 100%, so start fitted to the viewport. */
function initialZoom(): number {
  if (typeof window === 'undefined') return 0.8
  const PAGE_PT = 612
  const RENDER_SCALE = 1.35
  if (window.innerWidth >= 900) return 1
  return Math.max(0.4, Math.min(0.9, (window.innerWidth - 16) / (PAGE_PT * RENDER_SCALE)))
}

const PDF_PAGE_SCALE = 1.35

export function EditorPage() {
  const { t } = useTranslation()
  const posthog = usePostHog()
  const { user, logout, orgName } = useAuth()
  const { plan, orgId, canDownloadDocument, docsUsedThisMonth, docLimit, loading: planLoading, refreshUsage } = usePlan()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const docId = searchParams.get('id')
  const docTypeParam = searchParams.get('docType') as 'awb' | 'hawb' | null

  const initialData: AWBData = docTypeParam === 'hawb'
    ? { ...defaultAWBData, docType: 'hawb', isDraft: true, copyNumber: 1, copyLabel: 'Original 1 (for Consignee)' }
    : defaultAWBData
  const [data, setData] = useState<AWBData>(initialData)
  const [currentId, setCurrentId] = useState<string | null>(docId)
  const [pdfUrl, setPdfUrl] = useState<string | null>(null)
  const [pdfBlob, setPdfBlob] = useState<Blob | null>(null)
  const [numPages, setNumPages] = useState<number>(1)
  const [zoom, setZoom] = useState<number>(initialZoom())
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saveMsg, setSaveMsg] = useState<string | null>(null)
  const [downloadCountedAt, setDownloadCountedAt] = useState<string | null>(null)
  // Free plan, allowance spent: documents still download, but always with the DRAFT watermark.
  const atLimit = plan === 'free' && !canDownloadDocument && !downloadCountedAt
  const renderData = atLimit ? { ...data, isDraft: true } : data
  const [formWidth, setFormWidth] = useState(initialFormWidth)
  const [pdfScale] = useState<'sm' | 'md' | 'lg'>('lg')
  const [isWideViewport, setIsWideViewport] = useState(() => window.innerWidth >= 900)
  const [overlayMode, setOverlayMode] = useState(() => window.innerWidth >= 900)
  // On narrow screens the sheet stays on screen and the form moves into a
  // dialog; edits are buffered there so Cancel discards them.
  const [formDialogOpen, setFormDialogOpen] = useState(false)
  const [copiesOpen, setCopiesOpen] = useState(false)
  const [fwbOpen, setFwbOpen] = useState(false)
  const [draft, setDraft] = useState<AWBData | null>(null)
  const [pageWidthPx, setPageWidthPx] = useState(0)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const previewScrollRef = useRef<HTMLDivElement>(null)
  const savedScroll = useRef(0)
  const restorePending = useRef(false)
  /** The viewer rebuilds when the sheet changes; once the last page has painted, put the reader back. */
  const restoreScroll = (pageIndex: number) => {
    if (restorePending.current && pageIndex === numPages - 1 && previewScrollRef.current) {
      previewScrollRef.current.scrollTop = savedScroll.current
      restorePending.current = false
    }
  }
  const dragRef = useRef(false)
  const pageWrapRef = useRef<HTMLDivElement | null>(null)
  const onboardingSeenRef = useRef(false)
  const draftKey = `awb-draft-${user?.id || 'anon'}`

  const updatePageWidth = useCallback(() => {
    const width = pageWrapRef.current?.getBoundingClientRect().width
    if (width) setPageWidthPx(width)
  }, [])

  const setPageWrap = useCallback((node: HTMLDivElement | null) => {
    pageWrapRef.current = node
    if (node) requestAnimationFrame(updatePageWidth)
  }, [updatePageWidth])

  function onDragStart(e: React.MouseEvent) {
    dragRef.current = true
    const startX = e.clientX
    const startW = formWidth
    const onMove = (ev: MouseEvent) => {
      if (!dragRef.current) return
      setFormWidth(Math.max(360, Math.min(Math.round(window.innerWidth * 0.78), startW + ev.clientX - startX)))
    }
    const onUp = () => { dragRef.current = false; window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp) }
    window.addEventListener('mousemove', onMove)
    window.addEventListener('mouseup', onUp)
  }

  useEffect(() => {
    const onResize = () => {
      const wide = window.innerWidth >= 900
      setIsWideViewport(wide)
      if (!wide) setOverlayMode(false)
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  useEffect(() => {
    const el = pageWrapRef.current
    if (!el) return
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect.width
      if (w) setPageWidthPx(w)
    })
    ro.observe(el)
    updatePageWidth()
    return () => ro.disconnect()
  }, [overlayMode, pdfBlob, updatePageWidth])

  // Auto-disable DRAFT watermark for paid plans
  useEffect(() => {
    if (plan !== 'free' && data.isDraft) {
      setData(prev => ({ ...prev, isDraft: false }))
    }
  }, [plan])

  // Load doc
  useEffect(() => {
    if (docId) {
      getAWB(docId).then(doc => {
        setData(dedupeCarrierAddress(doc.data))
        setCurrentId(doc.id)
        setDownloadCountedAt(doc.download_counted_at ?? null)
      }).catch(() => {})
    } else {
      setDownloadCountedAt(null)
      // Try local draft first, then org defaults
      const raw = localStorage.getItem(draftKey)
      if (raw) {
        try { setData(JSON.parse(raw) as AWBData); return } catch { /* ignore */ }
      }
      // Load org defaults for new AWB
      if (orgId && !isPartnerHost()) {
        supabase
          .from('organization_defaults')
          .select('*')
          .eq('organization_id', orgId)
          .single()
          .then(({ data: defaults }) => {
            if (!defaults) return
            setData(prev => ({
              ...prev,
              shipperNameAndAddress: defaults.shipper_name_and_address || prev.shipperNameAndAddress,
              shipperAccountNumber: defaults.shipper_account_number || prev.shipperAccountNumber,
              carrierName: defaults.carrier_name || prev.carrierName,
              carrierAddress: defaults.carrier_address || prev.carrierAddress,
              agentNameAndCity: defaults.issuing_carrier_agent || prev.agentNameAndCity,
              airportOfDeparture: defaults.airport_of_departure || prev.airportOfDeparture,
              awbPrefix: defaults.awb_prefix || prev.awbPrefix,
            }))
          })
      }
    }
  }, [docId, draftKey, orgId])

  // Persist local draft
  useEffect(() => {
    if (!currentId) localStorage.setItem(draftKey, JSON.stringify(data))
  }, [data, draftKey, currentId])

  // What the preview draws. Editing on the sheet leaves the typed values to the overlay, so the
  // sheet only needs rebuilding when what it draws by itself changes (waybill number, carrier
  // logo, copy, totals, draft mark); rebuilding on every keystroke reset the scroll position.
  const previewKey = overlayMode
    ? JSON.stringify(['sheet', renderData.docType, renderData.awbPrefix, renderData.awbSerial, renderData.awbAirportCode,
        renderData.airportOfDeparture, renderData.hawbNumber, renderData.isDraft, renderData.copyNumber,
        (renderData.rateItems ?? []).map(r => [r.pieces, r.grossWeight, r.weightUnit, r.total]), pdfScale])
    : JSON.stringify(['full', renderData, pdfScale])

  // Debounced PDF regeneration
  useEffect(() => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => regenerate(renderData, pdfScale), overlayMode ? 150 : 400)
    return () => { if (timerRef.current) clearTimeout(timerRef.current) }
  }, [previewKey])

  async function regenerate(d: AWBData, scale: 'sm' | 'md' | 'lg' = 'lg') {
    setGenerating(true)
    try {
      const blob = await pdf(<AWBDocument data={d} userScale={scale} hideValues={overlayMode} />).toBlob()
      savedScroll.current = previewScrollRef.current?.scrollTop ?? 0
      restorePending.current = true
      setPdfBlob(blob)
      setPdfUrl(prev => { if (prev) URL.revokeObjectURL(prev); return URL.createObjectURL(blob) })
    } catch (e) {
      console.error('PDF generation error:', e)
    }
    setGenerating(false)
  }

  async function handleSave(): Promise<string | null> {
    setSaving(true)
    setSaveMsg(null)
    try {
      let payload = data
      if (
        payload.docType !== 'hawb' &&
        payload.assignOnSave &&
        !String(payload.awbSerial || '').replace(/\D/g, '')
      ) {
        const draftSerial = `DRAFT-${Date.now().toString(36).toUpperCase()}`
        payload = { ...payload, awbSerial: draftSerial, isDraft: true }
        setData(payload)
      }
      const doc = await saveAWB(payload, currentId ?? undefined, orgId ?? undefined)
      setCurrentId(doc.id)
      setDownloadCountedAt(doc.download_counted_at ?? null)
      navigate(`/editor?id=${doc.id}`, { replace: true })
      setSaveMsg(t('editor.saved'))
      setTimeout(() => setSaveMsg(null), 2500)
      ;(window as any).clarity?.('event', 'awb_saved')
      posthog?.capture('awb_saved', { doc_type: payload.docType ?? 'awb', doc_id: doc.id, is_new: !currentId })
      setSaving(false)
      return doc.id
    } catch {
      setSaveMsg(t('editor.saveError'))
    }
    setSaving(false)
    return null
  }

  /** Create an air cargo label prefilled from this MAWB and open its editor. */
  async function handleCreateLabel() {
    setSaveMsg(null)
    try {
      const doc = await saveDocument(awbToLabel(data))
      navigate(`/label?id=${doc.id}`)
    } catch (e: any) {
      setSaveMsg(t('editor.saveError'))
    }
  }

  /** Once the free allowance is spent the file is still delivered, watermarked; we only track the event. */
  function withinQuota(): boolean {
    if (atLimit) {
      ;(window as any).clarity?.('event', 'free_pdf_limit_reached')
      posthog?.capture('free_pdf_limit_reached', { doc_type: data.docType ?? 'awb', awb_number: awbFull, plan })
    }
    return true
  }

  /** Saves the document if it is still unsaved, then counts one PDF against the plan. */
  async function countPdfDownload(source: string) {
    let docIdForDownload = currentId
    let countedAt = downloadCountedAt

    if (!docIdForDownload) {
      try {
        const doc = await saveAWB(data, undefined, orgId ?? undefined)
        docIdForDownload = doc.id
        countedAt = doc.download_counted_at ?? null
        setCurrentId(doc.id)
        setDownloadCountedAt(countedAt)
        navigate(`/editor?id=${doc.id}`, { replace: true })
        ;(window as any).clarity?.('event', 'awb_saved')
        posthog?.capture('awb_saved', { doc_type: data.docType ?? 'awb', doc_id: doc.id, is_new: true, source })
      } catch (error) {
        console.error('PDF save before download failed:', error)
      }
    }

    try {
      const result = await recordPdfDownload(orgId, docIdForDownload, countedAt)
      // Over the allowance the RPC charges nothing; the file already went out watermarked.
      if (result === 'limit_reached') {
        await refreshUsage()
      } else if (result === 'ok' || result === 'already_counted') {
        setDownloadCountedAt(new Date().toISOString())
        await refreshUsage()
      }
    } catch (error) {
      console.error('PDF usage tracking failed:', error)
    }

    ;(window as any).clarity?.('event', 'awb_downloaded')
    posthog?.capture('awb_downloaded', { doc_type: data.docType ?? 'awb', awb_number: awbFull, plan, source })
    if (!isPartnerHost()) {
      supabase.functions.invoke('notify-owner', { body: { event: 'awb_downloaded', data: { email: user?.email, awb: awbFull, plan } } })
    }
    return true
  }

  /** Gate handed to the copies dialog: check the plan, then count the issue. */
  async function authorizeCopies(): Promise<boolean> {
    if (planLoading) return false
    if (!withinQuota()) return false
    return countPdfDownload('copies')
  }


  /**
   * Every user edit goes through here so the carrier block can follow the AWB
   * prefix. It only fills fields the user has not written themselves — see
   * `applyAirlineForPrefix`.
   */
  const applyData = useCallback((next: AWBData) => {
    setData(prev => applyAirlineForPrefix(next, prev.awbPrefix))
  }, [])

  const applyDraft = useCallback((next: AWBData) => {
    setDraft(prev => applyAirlineForPrefix(next, (prev ?? next).awbPrefix))
  }, [])

  function openFormDialog() { setDraft(data); setFormDialogOpen(true) }
  function cancelFormDialog() { setDraft(null); setFormDialogOpen(false) }
  function applyFormDialog() {
    if (draft) applyData(draft)
    setDraft(null)
    setFormDialogOpen(false)
  }

  const isHawb = data.docType === 'hawb'
  const awbFull = isHawb
    ? (data.hawbNumber || 'HAWB')
    : (data.awbPrefix && data.awbSerial ? `${data.awbPrefix}-${awbSerial8(data.awbSerial)}` : 'AWB')
  const hawbBlocked = false
  const hasShipmentStarted = Boolean(
    data.awbSerial ||
    data.consigneeNameAndAddress ||
    data.airportOfDestination ||
    data.rateItems.some(item => item.pieces || item.grossWeight || item.natureAndQuantity),
  )
  const shouldShowFirstAwbGuide = !docId && !currentId && !hasShipmentStarted

  useEffect(() => {
    posthog?.capture('awb_editor_opened', {
      doc_type: data.docType ?? 'awb',
      has_doc_id: Boolean(docId),
      plan,
    })
  }, [])

  useEffect(() => {
    if (!shouldShowFirstAwbGuide || onboardingSeenRef.current) return
    onboardingSeenRef.current = true
    ;(window as any).clarity?.('event', 'awb_editor_onboarding_shown')
    posthog?.capture('awb_editor_onboarding_shown', { doc_type: data.docType ?? 'awb', plan })
  }, [shouldShowFirstAwbGuide, posthog, data.docType, plan])

  function captureOnboardingAction(action: string) {
    ;(window as any).clarity?.('event', `awb_editor_onboarding_${action}`)
    posthog?.capture('awb_editor_onboarding_action', { action, doc_type: data.docType ?? 'awb', plan })
  }

  function handleLoadExampleFromGuide() {
    captureOnboardingAction('load_example')
    setData(exampleAWB)
  }

  function handleOpenFormFromGuide() {
    captureOnboardingAction('open_form')
    setOverlayMode(false)
  }

  return (
    <div className="app sheet-editor">
      {/* Row 1 — Brand + account */}
      <div className="topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <Link to="/my-awbs" style={{ color: 'rgba(255,255,255,0.6)', fontSize: 13 }}>{t('common.myAwbs') || '← Documentos'}</Link>
          <div>
            <Link to="/my-awbs" style={{ color: '#fff', textDecoration: 'none' }} className="topbar-logo">✈ AIRWAYBILL APP</Link>
            <div className="topbar-sub">{t('editor.sub')}</div>
          </div>
        </div>
        <div className="topbar-actions">
          <span style={{ color: 'rgba(255,255,255,0.75)', fontSize: 12 }}>
            {orgName ?? user?.email}
            {plan === 'free' && docLimit !== null && (
              <span style={{ marginLeft: 6, opacity: 0.7 }}>· {docsUsedThisMonth}/{docLimit} {t('editor.freeDocs')}</span>
            )}
          </span>
          {/* Plan badge — simple label for paid users */}
          {plan !== 'free' && (
            <span style={{ background: 'rgba(255,255,255,0.15)', border: '1px solid rgba(255,255,255,0.3)', color: '#fff', fontSize: 11, fontWeight: 700, padding: '3px 10px', borderRadius: 20, textTransform: 'capitalize', cursor: 'default' }}>
              {plan}
            </span>
          )}
          {/* Upgrade — plain text link with downgrade tooltip */}
          {(plan === 'free' || plan === 'starter') && (
            <div style={{ position: 'relative' }} className="plan-badge-wrap">
              <Link to="/pricing" style={{ color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: 600, textDecoration: 'none', whiteSpace: 'nowrap' }}>
                {plan === 'starter' ? 'Upgrade to Pro' : t('common.upgrade')}
              </Link>
              {plan === 'starter' && (
                <div className="plan-downgrade-tooltip">
                  <Link to="/pricing">or Downgrade</Link>
                </div>
              )}
            </div>
          )}
          <LangSwitcher />
          <button className="btn-example" onClick={logout}>{t('common.signOut')}</button>
        </div>
      </div>

      {/* Row 2 — Document actions */}
      <div className="action-bar editor-bar" style={{ background: '#6b0000', borderBottom: '1px solid rgba(255,255,255,0.1)', padding: '0 20px', height: 38, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="btn-example" onClick={() => { if (window.confirm(t('editor.exampleConfirm'))) setData(exampleAWB) }}>{t('editor.example')}</button>
          <button className="btn-example" onClick={() => { if (window.confirm(t('editor.clearConfirm'))) { setData(defaultAWBData); setCurrentId(null); setDownloadCountedAt(null) } }}>{t('editor.clear')}</button>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {generating && <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12 }}>{t('editor.generating')}</span>}
          {saveMsg && <span style={{ color: saveMsg.includes('Error') ? '#ffaaaa' : 'rgba(255,255,255,0.8)', fontSize: 12 }}>{saveMsg}</span>}
          <button
            className="btn-save"
            onClick={handleSave}
            disabled={saving || hawbBlocked}
            title={hawbBlocked ? 'Upgrade to Pro to save HAWBs' : undefined}
          >
            {saving ? t('editor.saving') : t('editor.saveDoc')}
          </button>

          <EawbSuggestionsButton data={data} onApply={applyData} />
          {data.docType !== 'hawb' && (
            <>
              <button className="btn-example" type="button" onClick={() => setFwbOpen(true)} title="Generar FWB/17 (eAWB)">
                eAWB / FWB
              </button>
            </>
          )}
          <button className="btn-example" type="button" onClick={handleCreateLabel} title="Crear una etiqueta prellenada desde esta AWB">
            🏷 Crear Label
          </button>
          {/* One way out: the copies dialog previews, prints and downloads (and counts the free quota). */}
          <button className="btn-download" type="button" onClick={() => setCopiesOpen(true)}>
            🖨 {t('editor.print')}
          </button>
        </div>
      </div>

      {/* Free plan limit banner */}
      {atLimit && (
        <div style={{ background: '#fff3cd', borderBottom: '1px solid #ffc107', padding: '8px 20px', fontSize: 13, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>{t('editor.limitBanner')}</span>
          <Link to="/pricing" style={{ fontWeight: 700, color: 'var(--red)', textDecoration: 'none' }}>{t('editor.upgradeNow')}</Link>
        </div>
      )}

      {shouldShowFirstAwbGuide && (
        <div className="editor-onboarding" role="region" aria-label={t('editor.onboarding.title')}>
          <div className="editor-onboarding-copy">
            <div className="editor-onboarding-eyebrow">{t('editor.onboarding.eyebrow')}</div>
            <strong>{t('editor.onboarding.title')}</strong>
            <span>{t('editor.onboarding.body')}</span>
          </div>
          <ol className="editor-onboarding-steps">
            <li>{t('editor.onboarding.steps.awbNumber')}</li>
            <li>{t('editor.onboarding.steps.parties')}</li>
            <li>{t('editor.onboarding.steps.download')}</li>
          </ol>
          <div className="editor-onboarding-actions">
            <button type="button" className="editor-onboarding-primary" onClick={handleLoadExampleFromGuide}>
              {t('editor.onboarding.loadExampleCta')}
            </button>
            {overlayMode && (
              <button type="button" className="editor-onboarding-secondary" onClick={handleOpenFormFromGuide}>
                {t('editor.onboarding.openFormCta')}
              </button>
            )}
            <Link to="/settings" className="editor-onboarding-link" onClick={() => captureOnboardingAction('open_settings')}>
              {t('editor.onboarding.settingsCta')}
            </Link>
          </div>
        </div>
      )}

      <div className={`main ${overlayMode ? 'main-single' : ''}`}>
        {!overlayMode && (
          <>
            <div className="form-panel-wrap" style={{ width: formWidth }}>
              <StructuredFormPanel data={data} onChange={applyData} documentKey={currentId} />
              {/* Mobile-only: sticky download bar */}
              <div className="mobile-pdf-strip">
                {generating && <span style={{ color: 'rgba(255,255,255,0.6)', fontSize: 12, flex: 1 }}>{t('editor.generating')}</span>}
                {pdfUrl && (
                  <button className="btn-download" type="button" onClick={() => setCopiesOpen(true)}
                    style={{ flex: 1, justifyContent: 'center', fontSize: 15, padding: '10px 16px' }}
                  >
                    🖨 {t('editor.print')}
                  </button>
                )}
                {!pdfUrl && <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 13, flex: 1, textAlign: 'center' }}>Generando PDF…</span>}
              </div>
            </div>
            <div className="resize-handle" onMouseDown={onDragStart} title="Drag to resize" />
          </>
        )}
        {/* Mobile: the form lives in a dialog over the sheet */}
        <button type="button" className="edit-fab" onClick={openFormDialog}>
          ✎ {t('editor.editFields')}
        </button>
        <CopiesDialog
          open={copiesOpen}
          data={renderData}
          onClose={() => setCopiesOpen(false)}
          authorize={authorizeCopies}
          fileName={`${isHawb ? 'HAWB' : 'AWB'}_${awbFull}`}
        />
        <FwbPreviewDialog
          open={fwbOpen}
          data={data}
          onClose={() => setFwbOpen(false)}
          onGenerated={(next) => applyData(next)}
          saveFirst={handleSave}
          documentId={currentId}
        />
        <FormDialog
          open={formDialogOpen}
          title={`${isHawb ? 'HAWB' : 'AWB'}${awbFull ? ` · ${awbFull}` : ''}`}
          onCancel={cancelFormDialog}
          onSave={applyFormDialog}
          cancelLabel={t('common.cancel')}
          saveLabel={t('editor.applyChanges')}
        >
          <StructuredFormPanel data={draft ?? data} onChange={applyDraft} documentKey={currentId} />
        </FormDialog>

        <div className={`preview-panel ${overlayMode ? 'preview-panel-full' : ''}`}>
          {/* Zoom + PDF text size controls */}
          <div style={{ position: 'sticky', top: 0, zIndex: 10, background: '#2a2a2a', padding: '6px 12px', display: 'flex', alignItems: 'center', gap: 8, borderBottom: '1px solid #444' }}>
            {/* View zoom */}
            <button onClick={() => setZoom(z => Math.max(z - 0.1, 0.4))} style={{ background: '#444', border: 'none', color: '#fff', width: 26, height: 26, borderRadius: 4, cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>−</button>
            <span style={{ color: '#ccc', fontSize: 12, minWidth: 40, textAlign: 'center' }}>{Math.round(zoom * 100)}%</span>
            <button onClick={() => setZoom(z => Math.min(z + 0.1, 2.5))} style={{ background: '#444', border: 'none', color: '#fff', width: 26, height: 26, borderRadius: 4, cursor: 'pointer', fontSize: 16, lineHeight: 1 }}>+</button>
            <button onClick={() => setZoom(initialZoom())} style={{ background: '#333', border: 'none', color: '#aaa', padding: '0 8px', height: 26, borderRadius: 4, cursor: 'pointer', fontSize: 11 }}>{t('editor.zoomReset')}</button>
            <DraftToggle checked={data.isDraft} onChange={v => setData(prev => ({ ...prev, isDraft: v }))} locked={atLimit} />
            {isWideViewport && (
              <button
                type="button"
                onClick={() => setOverlayMode(m => !m)}
                style={{ background: overlayMode ? 'var(--red)' : '#333', border: 'none', color: '#fff', padding: '0 10px', height: 26, borderRadius: 4, cursor: 'pointer', fontSize: 11, fontWeight: 700 }}
              >
                {overlayMode ? `☰ ${t('editor.openForm')}` : `✎ ${t('editor.editOnPdf')}`}
              </button>
            )}
            {generating && <span style={{ color: '#888', fontSize: 11, marginLeft: 8 }}>{t('editor.updating')}</span>}
          </div>
          {pdfBlob ? (
            <div ref={previewScrollRef} style={{ overflow: 'auto', flex: 1, padding: '16px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <Document
                file={pdfBlob}
                onLoadSuccess={({ numPages }) => setNumPages(numPages)}
                loading={null}
              >
                {Array.from({ length: numPages }, (_, i) => (
                  i === 0 && overlayMode ? (
                    <div key={i + 1} ref={setPageWrap} style={{ position: 'relative' }}>
                      <Page
                        pageNumber={1}
                        scale={zoom * PDF_PAGE_SCALE}
                        renderTextLayer={false}
                        renderAnnotationLayer={false}
                        loading={null}
                        onRenderSuccess={() => { updatePageWidth(); restoreScroll(0) }}
                      />
                      {pageWidthPx > 0 && <AWBOverlay data={data} onChange={applyData} pageWidthPx={pageWidthPx} />}
                    </div>
                  ) : (
                    <Page
                      key={i + 1}
                      pageNumber={i + 1}
                      scale={zoom * 1.5}
                      renderTextLayer={false}
                      renderAnnotationLayer={false}
                      onRenderSuccess={() => restoreScroll(i)}
                    />
                  )
                ))}
              </Document>
            </div>
          ) : (
            <div className="preview-loading">{t('editor.previewLoading')}</div>
          )}
        </div>
      </div>
    </div>
  )
}
