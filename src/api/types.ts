import type { components, operations } from './schema'

export type Schema<Name extends keyof components['schemas']> = components['schemas'][Name]
export type JobFilters = NonNullable<operations['list_jobs']['parameters']['query']>
export type ReceiptFilters = NonNullable<operations['list_webhook_receipts']['parameters']['query']>
export type ActionFilters = NonNullable<operations['list_actions']['parameters']['query']>
export type LogQuery = NonNullable<operations['get_job_logs']['parameters']['query']>
export type PageQuery = { limit?: number; cursor?: string }
export type HttpTransport = typeof fetch
export type ArtifactContent =
  | { mediaType: 'text/plain' | 'application/json'; text: string; blob: Blob }
  | { mediaType: 'image/png'; blob: Blob }
