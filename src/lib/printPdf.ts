import { withActualSizePrinting } from './pdfPrintScaling'

/**
 * Sends a PDF to the system print dialog. Resolves as soon as it has been asked
 * to open (false when the browser blocked it); the frame is released later,
 * because Chrome's PDF viewer does not always report `afterprint`.
 */
export async function printPdfBlob(blob: Blob): Promise<boolean> {
  const url = URL.createObjectURL(await withActualSizePrinting(blob))

  return new Promise(resolve => {
    // A new tab never reaches print(): Chrome's PDF viewer doesn't fire `load`
    // and ignores print() from the opener, so the user is left on the file.
    // An iframe in this page loads as a document we can print.
    const iframe = document.createElement('iframe')
    iframe.setAttribute('aria-hidden', 'true')
    iframe.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0;opacity:0;pointer-events:none'
    iframe.src = url
    document.body.appendChild(iframe)

    const release = () => {
      iframe.remove()
      URL.revokeObjectURL(url)
    }

    const printFrame = () => {
      const win = iframe.contentWindow
      if (!win) { release(); resolve(false); return }
      try {
        win.focus()
        win.print()
      } catch {
        iframe.remove()
        const w = window.open(url, '_blank')
        if (!w) { release(); resolve(false); return }
        const kick = () => { try { w.focus(); w.print() } catch { /* the tab stays so they can print from the viewer */ } }
        w.addEventListener('load', kick)
        setTimeout(kick, 500)
        setTimeout(release, 60_000)
        resolve(true)
        return
      }
      win.addEventListener('afterprint', () => setTimeout(release, 200), { once: true })
      setTimeout(release, 120_000)
      resolve(true)
    }

    let started = false
    const start = () => {
      if (started) return
      started = true
      // The PDF plugin ignores print() in the same turn as load.
      setTimeout(printFrame, 200)
    }
    iframe.addEventListener('load', start)
    setTimeout(start, 3000)
  })
}
