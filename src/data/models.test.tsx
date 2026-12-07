import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import AuthProvider from '../auth/AuthProvider'
import { MonitoringClient } from '../api/client'
import { createFixtureBackend } from '../fixtures/backend'
import ModelsProvider from './ModelsProvider'
import { useModels } from './useModels'

function Consumer() {
  const models = useModels()
  return <p>{models.settings.data?.default_model ?? 'Loading models'}</p>
}

it('shares one catalog/settings read across multiple model consumers', async () => {
  const backend = createFixtureBackend({ authenticated: true })
  const reads: string[] = []
  const client = new MonitoringClient((input, init) => {
    if (['/api/v1/models', '/api/v1/settings'].includes(String(input))) reads.push(String(input))
    return backend.fetch(input, init)
  })
  render(<AuthProvider client={client}><ModelsProvider><Consumer /><Consumer /><Consumer /></ModelsProvider></AuthProvider>)
  expect(await screen.findAllByText('litellm/tencent-kimi-k3.1-pro')).toHaveLength(3)
  expect(reads.filter((path) => path === '/api/v1/models')).toHaveLength(1)
  expect(reads.filter((path) => path === '/api/v1/settings')).toHaveLength(1)
})
