import type { Schema } from '../api/types'

export const initialDefaultModel = 'litellm/tencent-kimi-k3.1-pro'

export function modelCatalogFixture(): Schema<'ModelCatalog'> {
  return {
    items: [
      { model: initialDefaultModel, name: 'Kimi K3.1 Pro', available: true, reason: null },
      { model: 'litellm/gpt-6.1-sol', name: 'GPT 6.1 Sol', available: true, reason: null },
      { model: 'litellm/tencent-minimax-m3.1-flash', name: 'MiniMax M3.1 Flash', available: true, reason: null },
    ],
    revision: 1, availability: 'available', observed_at: '2026-12-07T00:00:00Z', refresh_error: null,
  }
}
