import type { Schema } from '../api/types'
import { Badge } from '../ui/common'

const descriptions: Record<Schema<'Availability'>, string> = {
  available: 'Recorded evidence available.',
  pending: 'Pending — evidence has not yet become available.',
  not_recorded: 'Not recorded — legacy evidence unavailable.',
  expired: 'Expired — content unavailable; retained metadata does not change recorded outcomes.',
  withheld: 'Withheld — content is not available for display.',
  unknown: 'Unknown availability — do not infer a pass or a failure.',
}

export default function AvailabilityNotice({ value }: { value: Schema<'Availability'> }) {
  return <p className="small muted flex flex-wrap items-center gap-2"><Badge value={value} />{descriptions[value]}</p>
}
