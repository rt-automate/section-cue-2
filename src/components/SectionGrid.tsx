import { SECTIONS, type SectionId } from '../../shared/protocol'

interface Props {
  current: SectionId | null
  disabled: boolean
  onPick(section: SectionId): void
}

export function SectionGrid({ current, disabled, onPick }: Props) {
  return (
    <div class="sections">
      {SECTIONS.map((s) => (
        <button
          key={s.id}
          class={`tone-${s.tone}`}
          aria-pressed={s.id === current}
          disabled={disabled}
          onClick={() => onPick(s.id)}
        >
          {s.label}
        </button>
      ))}
    </div>
  )
}
