import { ApiError } from './errors'

export function assertSafeNumbers(value: unknown): void {
  if (typeof value === 'number' && (!Number.isFinite(value) || (Number.isInteger(value) && !Number.isSafeInteger(value)))) {
    throw new ApiError(0, 'unsafe_numeric_value', 'The backend returned an unsafe numeric value. It cannot be used as an identifier or control target.')
  }
  if (Array.isArray(value)) value.forEach(assertSafeNumbers)
  else if (typeof value === 'object' && value !== null) Object.values(value).forEach(assertSafeNumbers)
}
