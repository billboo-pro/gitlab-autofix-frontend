import { useEffect, useId, useRef } from 'react'
import type { ReactNode } from 'react'

export default function ConfirmDialog({ open, title, children, confirmLabel, busy = false, onConfirm, onDismiss }: {
  open: boolean; title: string; children: ReactNode; confirmLabel: string; busy?: boolean
  onConfirm: () => void; onDismiss: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const heading = useId()
  useEffect(() => {
    const dialog = ref.current
    if (open && !dialog?.open) dialog?.showModal()
    if (!open && dialog?.open) dialog.close()
    return () => { if (dialog?.open) dialog.close() }
  }, [open])
  return <dialog ref={ref} aria-labelledby={heading}
    className="m-auto w-[min(92vw,36rem)] rounded-xl border border-line bg-panel p-6 text-ink shadow-xl backdrop:bg-black/60"
    onCancel={(event) => { if (busy) event.preventDefault(); else onDismiss() }}
    onClose={() => { if (open && !busy) onDismiss() }}>
    <h2 id={heading} className="mb-4">{title}</h2>
    {children}
    <div className="toolbar mt-5 justify-end"><button type="button" disabled={busy} onClick={onDismiss}>Back</button>
      <button type="button" className="primary" disabled={busy} onClick={onConfirm}>{busy ? 'Sending…' : confirmLabel}</button></div>
  </dialog>
}
