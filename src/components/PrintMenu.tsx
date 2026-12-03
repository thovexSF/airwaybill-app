import React, { useState } from 'react'

export interface PrintOption {
  label: string
  hint?: string
  onSelect: () => void
}

/** "Print ▾" button for the editor bar: every way of printing a document, in one place. */
export function PrintMenu({ label, options, disabled }: { label: string; options: PrintOption[]; disabled?: boolean }) {
  const [open, setOpen] = useState(false)

  return (
    <div style={{ position: 'relative' }} onKeyDown={e => { if (e.key === 'Escape') setOpen(false) }}>
      <button
        className="btn-example"
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen(o => !o)}
      >
        {label} ▾
      </button>
      {open && (
        <>
          <div className="doc-hub-menu-backdrop" onClick={() => setOpen(false)} />
          <div className="doc-hub-menu" role="menu">
            {options.map(o => (
              <button
                key={o.label}
                type="button"
                role="menuitem"
                className="doc-hub-menu-item"
                onClick={() => { setOpen(false); o.onSelect() }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{o.label}</div>
                  {o.hint && <div style={{ fontSize: 11, color: '#777', marginTop: 2 }}>{o.hint}</div>}
                </div>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
