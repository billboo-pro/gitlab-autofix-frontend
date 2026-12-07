import { useEffect, useId, useRef, useState } from 'react'
import type { Schema } from '../api/types'

export default function ModelSelect({ items, value, onChange, disabled = false, label = 'Fixing model', context }: {
  items: Schema<'ModelCatalogItem'>[]; value: string; onChange: (value: string) => void
  disabled?: boolean; label?: string; context?: string
}) {
  const id = useId()
  const [open, setOpen] = useState(false)
  const [search, setSearch] = useState('')
  const [active, setActive] = useState(0)
  const selected = items.find((item) => item.model === value)
  const query = search.trim().toLowerCase()
  const matches = items.filter((item) => `${item.name} ${item.model}`.toLowerCase().includes(query))
  const available = matches.filter((item) => item.available)
  const current = available[Math.min(active, Math.max(0, available.length - 1))]
  const activeIndex = current ? matches.findIndex((item) => item.model === current.model) : -1
  const activeOption = useRef<HTMLLIElement>(null)
  const activeModel = current?.model
  useEffect(() => {
    if (open) activeOption.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [open, activeModel])
  const close = () => { setOpen(false); setSearch(''); setActive(0) }
  const choose = (item: Schema<'ModelCatalogItem'>) => {
    if (!disabled && item.available) { onChange(item.model); close() }
  }
  const show = () => { if (!disabled) { setSearch(''); setActive(0); setOpen(true) } }

  return <div className="model-select">
    <label htmlFor={id}>{label}</label>
    <input id={id} type="text" role="combobox" autoComplete="off" disabled={disabled}
      aria-label={context ? `${label} for ${context}` : label}
      aria-autocomplete="list" aria-controls={`${id}-options`} aria-expanded={open && !disabled}
      aria-activedescendant={open && activeIndex >= 0 ? `${id}-option-${activeIndex}` : undefined}
      placeholder={items.length ? 'Search models by name or ID' : 'Model catalog unavailable'}
      value={open ? search : selected ? `${selected.name} — ${selected.model}` : value}
      onFocus={show} onClick={() => { if (!open) show() }} onBlur={close}
      onChange={(event) => { setSearch(event.target.value); setActive(0); setOpen(true) }}
      onKeyDown={(event) => {
        if (event.key === 'Escape') { event.preventDefault(); close() }
        else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
          event.preventDefault()
          if (!open) show()
          else setActive((index) => Math.max(0, Math.min(available.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))))
        } else if (event.key === 'Enter') {
          event.preventDefault()
          if (!open) show()
          else if (current) choose(current)
        }
      }} />
    {open && !disabled && <ul id={`${id}-options`} role="listbox" aria-label={`${label} options`} className="model-options">
      {matches.length === 0 && <li className="model-option muted" role="presentation">No matching models.</li>}
      {matches.map((item, index) => <li id={`${id}-option-${index}`} key={item.model} role="option"
        ref={current?.model === item.model ? activeOption : undefined}
        aria-selected={current?.model === item.model} aria-disabled={!item.available}
        className={`model-option ${current?.model === item.model ? 'active' : ''}`}
        onMouseDown={(event) => event.preventDefault()} onClick={() => choose(item)}>
        <strong>{item.name}</strong><code>{item.model}</code>
        {!item.available && <span className="small muted">{item.reason ?? 'Unavailable'}</span>}
      </li>)}
    </ul>}
    {!!value && (!selected || !selected.available) && <p className="small notice warn mt-2 mb-0" role="status">
      Selected model unavailable. Choose another model before queueing new work.
    </p>}
  </div>
}
