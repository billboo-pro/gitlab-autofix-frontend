import { useState } from 'react'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it } from 'vitest'
import ModelSelect from './ModelSelect'
import { initialDefaultModel, modelCatalogFixture } from '../fixtures/models'

function Picker() {
  const [model, setModel] = useState(initialDefaultModel)
  const items = modelCatalogFixture().items.map((item) => item.model.includes('minimax')
    ? { ...item, available: false, reason: 'Unavailable test route' } : item)
  return <><ModelSelect items={items} value={model} onChange={setModel} /><output data-testid="selected-model">{model}</output></>
}

it('searches names/IDs and selects by keyboard without applying an unavailable option', async () => {
  const user = userEvent.setup()
  render(<Picker />)
  const input = screen.getByRole('combobox', { name: 'Fixing model' })
  await user.click(input)
  await user.type(input, 'sol')
  expect(screen.getByRole('option', { name: /GPT 6.1 Sol/ })).toBeInTheDocument()
  await user.keyboard('{ArrowDown}{Enter}')
  expect(screen.getByTestId('selected-model')).toHaveTextContent('litellm/gpt-6.1-sol')
  expect(input).toHaveAttribute('aria-expanded', 'false')
  await user.click(input)
  await user.type(input, 'minimax')
  expect(screen.getByRole('option', { name: /MiniMax/ })).toHaveAttribute('aria-disabled', 'true')
  await user.keyboard('{Enter}{Escape}')
  expect(screen.getByTestId('selected-model')).toHaveTextContent('litellm/gpt-6.1-sol')
})
