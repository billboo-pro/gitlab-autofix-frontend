import { useState } from 'react'

// Only a transient stack of opaque continuations, never cursor arithmetic/parsing.
export function useCursorPage() {
  const [cursors, setCursors] = useState<(string | undefined)[]>([undefined])
  const [index, setIndex] = useState(0)
  return {
    cursor: cursors[index], index,
    newest() { setCursors([undefined]); setIndex(0) },
    newer() { setIndex((value) => Math.max(0, value - 1)) },
    older(cursor: string) { setCursors((values) => [...values.slice(0, index + 1), cursor]); setIndex(index + 1) },
  }
}
