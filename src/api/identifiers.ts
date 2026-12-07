import { ApiError } from './errors'

export function parseId(value: string | undefined | null): number | null {
  if (!value || !/^\d+$/.test(value)) return null
  const id = Number(value)
  return Number.isSafeInteger(id) && id > 0 ? id : null
}

export function idPath(value: number): string {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new ApiError(0, 'invalid_identifier', 'Identifiers must be positive JavaScript-safe integers. No request was sent.')
  }
  return String(value)
}

export function isOpaqueId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
}

export function opaquePath(value: string): string {
  if (!isOpaqueId(value)) {
    throw new ApiError(0, 'invalid_identifier', 'Use a registered opaque UUID, never a filename or filesystem path. No request was sent.')
  }
  return encodeURIComponent(value)
}
export function isModelReference(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 512 && /^litellm\/[A-Za-z0-9][A-Za-z0-9._:/-]*$/.test(value)
}
