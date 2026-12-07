import { useId } from 'react'
import type { Schema } from '../api/types'

export type TargetBranch = Schema<'TargetBranch'>

const TARGET_BRANCHES: readonly TargetBranch[] = ['main', 'staging']

export default function TargetBranchSelect({
  value,
  onChange,
  disabled = false,
  label = 'Target branch',
  context,
}: {
  value: TargetBranch
  onChange: (value: TargetBranch) => void
  disabled?: boolean
  label?: string
  context?: string
}) {
  const id = useId()
  return (
    <div className="target-branch-select">
      <label htmlFor={id}>{label}</label>
      <select
        id={id}
        name="target_branch"
        value={value}
        disabled={disabled}
        aria-label={context ? `${label} for ${context}` : label}
        onChange={(event) => onChange(event.target.value as TargetBranch)}
      >
        {TARGET_BRANCHES.map((branch) => (
          <option key={branch} value={branch}>
            {branch}
          </option>
        ))}
      </select>
    </div>
  )
}
