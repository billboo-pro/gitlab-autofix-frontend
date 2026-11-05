import type { MonitoringClient } from '../api/client'
import { ApiError } from '../api/errors'
import type { Schema } from '../api/types'

export interface LogView {
  chunk: Schema<'LogChunk'>
  displayText: string
  displayCapped: boolean
  generationChanged: boolean
  atEnd: boolean
}

const DISPLAY_BYTES = 256 * 1024

// Incremental cursors stay inside one reader, scoped to job + initial position.
export class LogFollower {
  private client: MonitoringClient
  private id: number
  private position: 'tail' | 'beginning'
  private cursor: string | undefined
  private previous: LogView | null = null
  private changed = false
  private text = ''
  private displayCapped = false
  private readGeneration = 0

  constructor(client: MonitoringClient, id: number, position: 'tail' | 'beginning') {
    this.client = client
    this.id = id
    this.position = position
  }

  clear = () => {
    this.readGeneration++
    this.cursor = undefined
    this.previous = null
    this.changed = false
    this.text = ''
    this.displayCapped = false
  }

  async read(signal: AbortSignal): Promise<LogView> {
    signal.throwIfAborted()
    const generation = this.readGeneration
    const identity = this.client.getSessionSnapshot()
    const principalId = identity.session?.operator?.id ?? null
    if (this.previous?.atEnd) return this.previous
    try {
      const chunk = await this.client.logs(this.id,
        this.cursor ? { cursor: this.cursor, limit_bytes: 65536 } : { position: this.position, limit_bytes: 65536 }, signal)
      if (signal.aborted || generation !== this.readGeneration
          || !this.client.isCurrentIdentity(principalId, identity.identityGeneration)) throw new DOMException('Aborted', 'AbortError')
      if (this.previous && this.previous.chunk.generation !== chunk.generation) {
        this.text = ''
        this.displayCapped = false
        this.changed = true
      }
      if (!this.cursor || chunk.availability !== 'available') this.text = ''
      if (chunk.availability === 'available') this.text += chunk.text
      const bytes = new TextEncoder().encode(this.text)
      if (bytes.byteLength > DISPLAY_BYTES) {
        let start = bytes.byteLength - DISPLAY_BYTES
        while ((bytes[start] & 0xc0) === 0x80) start++
        this.text = new TextDecoder().decode(bytes.slice(start))
        this.displayCapped = true
      }
      this.cursor = chunk.next_cursor ?? undefined
      this.previous = { chunk, displayText: this.text, displayCapped: this.displayCapped, generationChanged: this.changed,
        atEnd: chunk.next_cursor === null && (chunk.capture_state === 'finished' || chunk.capture_state === 'capped') }
      return this.previous
    } catch (error) {
      if (generation === this.readGeneration && error instanceof ApiError && error.code === 'log_generation_changed') {
        this.cursor = undefined
        this.previous = null
        this.text = ''
        this.displayCapped = false
        this.changed = true
      }
      throw error
    }
  }
}
