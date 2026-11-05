import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, beforeEach, vi } from 'vitest'

configure({ getElementError: (message) => new Error(message ?? 'Expected accessible element not found.') })

beforeEach(() => {
  vi.stubEnv('DEBUG_PRINT_LIMIT', '1500')
  // Tests must opt into a fixture transport. An accidental real fetch is a failure.
  vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('Unmocked HTTP is forbidden in tests.'))))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

if (typeof HTMLDialogElement !== 'undefined') {
  HTMLDialogElement.prototype.showModal = function () { this.setAttribute('open', '') }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
    this.dispatchEvent(new Event('close'))
  }
}
