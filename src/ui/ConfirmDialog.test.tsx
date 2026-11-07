import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import ConfirmDialog from './ConfirmDialog'

describe('confirmation-dialog public seam', () => {
  it('keeps the named confirmation and Back action reachable', () => {
    const onConfirm = vi.fn()
    const onDismiss = vi.fn()
    render(<ConfirmDialog open title="Confirm job cancellation" confirmLabel="Request cancellation" onConfirm={onConfirm} onDismiss={onDismiss}>
      <p>Cancellation does not undo publication.</p>
    </ConfirmDialog>)
    const dialog = within(screen.getByRole('dialog', { name: 'Confirm job cancellation' }))
    expect(dialog.getByText('Cancellation does not undo publication.')).toBeInTheDocument()
    fireEvent.click(dialog.getByRole('button', { name: 'Request cancellation' }))
    expect(onConfirm).toHaveBeenCalledOnce()
    fireEvent.click(dialog.getByRole('button', { name: 'Back' }))
    expect(onDismiss).toHaveBeenCalledOnce()
  })

  it('blocks Escape and both actions while busy, then permits deliberate dismissal', () => {
    const onConfirm = vi.fn()
    const onDismiss = vi.fn()
    const view = render(<ConfirmDialog open busy title="Confirm Automation Hold" confirmLabel="Establish hold" onConfirm={onConfirm} onDismiss={onDismiss}>Hold new work.</ConfirmDialog>)
    const dialog = screen.getByRole('dialog', { name: 'Confirm Automation Hold' })
    expect(within(dialog).getByRole('button', { name: 'Sending…' })).toBeDisabled()
    expect(within(dialog).getByRole('button', { name: 'Back' })).toBeDisabled()
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(false)
    expect(onDismiss).not.toHaveBeenCalled()
    expect(onConfirm).not.toHaveBeenCalled()
    view.rerender(<ConfirmDialog open title="Confirm Automation Hold" confirmLabel="Establish hold" onConfirm={onConfirm} onDismiss={onDismiss}>Hold new work.</ConfirmDialog>)
    expect(within(dialog).getByRole('button', { name: 'Establish hold' })).toBeEnabled()
    expect(fireEvent(dialog, new Event('cancel', { cancelable: true }))).toBe(true)
    expect(onDismiss).toHaveBeenCalledOnce()
  })
})
