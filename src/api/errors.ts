import type { Schema } from './types'

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fields: Schema<'FieldIssue'>[]
  readonly relatedJobIds: number[]
  readonly actionId: string | null
  readonly requestId: string | null
  readonly retryAfter: number | null

  constructor(status: number, code: string, message: string, details: {
    fields?: Schema<'FieldIssue'>[]; relatedJobIds?: number[]; actionId?: string | null
    requestId?: string | null; retryAfter?: number | null
  } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
    this.fields = details.fields ?? []
    this.relatedJobIds = details.relatedJobIds ?? []
    this.actionId = details.actionId ?? null
    this.requestId = details.requestId ?? null
    this.retryAfter = details.retryAfter ?? null
  }

  get retryable() {
    return this.code === 'connection_failed' || this.code === 'request_timeout'
      || this.status === 429 || this.status >= 500
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export async function responseError(response: Response): Promise<ApiError> {
  const payload: unknown = await response.json().catch(() => null)
  const retryHeader = response.headers.get('Retry-After')
  const retrySeconds = retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) : null
  const retryAfter = retrySeconds !== null && Number.isSafeInteger(retrySeconds) && retrySeconds > 0 ? retrySeconds : null
  if (isRecord(payload) && isRecord(payload.error)
      && typeof payload.error.code === 'string' && /^[a-z][a-z0-9_]{0,63}$/.test(payload.error.code)
      && typeof payload.error.message === 'string') {
    const error = payload.error
    return new ApiError(response.status, error.code as string, (error.message as string).slice(0, 8192), {
      fields: Array.isArray(error.fields) ? error.fields.filter((field): field is Schema<'FieldIssue'> =>
        isRecord(field) && typeof field.field === 'string' && typeof field.message === 'string') : [],
      relatedJobIds: Array.isArray(error.related_job_ids) ? error.related_job_ids.filter((id): id is number =>
        typeof id === 'number' && Number.isSafeInteger(id) && id > 0) : [],
      actionId: typeof payload.action_id === 'string' ? payload.action_id : null,
      requestId: typeof payload.request_id === 'string' ? payload.request_id : null,
      retryAfter,
    })
  }
  // Never echo a proxy HTML page, raw exception or submitted credentials.
  return new ApiError(response.status, 'http_error', `The monitoring request failed (HTTP ${response.status}).`, { retryAfter })
}

export function asApiError(error: unknown): ApiError {
  return error instanceof ApiError ? error : new ApiError(0, 'connection_failed',
    'Cannot reach the monitoring backend. Monitoring may be disabled or disconnected.')
}
