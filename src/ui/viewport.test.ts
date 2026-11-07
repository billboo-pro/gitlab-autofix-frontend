import { act, renderHook } from '@testing-library/react'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { stubViewport } from '../test/viewport'
import { useMediaQuery } from './viewport'

describe('viewport media-query seam', () => {
  it('uses the wide fallback when matchMedia is unavailable', () => {
    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'))
    expect(result.current).toBe(true)
  })

  it('reads the current narrow viewport instead of the fallback', () => {
    stubViewport(false)
    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'))
    expect(result.current).toBe(false)
  })

  it('updates in both directions when the browser crosses the breakpoint', () => {
    const viewport = stubViewport(false)
    const { result } = renderHook(() => useMediaQuery('(min-width: 768px)'))
    act(() => { viewport.setWide(true) })
    expect(result.current).toBe(true)
    act(() => { viewport.setWide(false) })
    expect(result.current).toBe(false)
  })

  it('unsubscribes on unmount without accumulating listeners on rerender', () => {
    const viewport = stubViewport(true)
    const view = renderHook(() => useMediaQuery('(min-width: 768px)'))
    expect(viewport.subscriptionCount()).toBe(1)
    view.rerender()
    expect(viewport.subscriptionCount()).toBe(1)
    view.unmount()
    expect(viewport.subscriptionCount()).toBe(0)
  })

  it('uses the same wide snapshot for server rendering even with a narrow browser', () => {
    stubViewport(false)
    function Viewport() { return useMediaQuery('(min-width: 768px)') ? 'wide' : 'narrow' }
    expect(renderToString(createElement(Viewport))).toBe('wide')
  })
})
