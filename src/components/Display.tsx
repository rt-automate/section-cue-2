import { CUES, SECTIONS, type CueId, type SectionId } from '../../shared/protocol'

interface Props {
  section: SectionId | null
  cue: CueId | null
  stale: boolean
}

export function Display({ section, cue, stale }: Props) {
  const current = SECTIONS.find((s) => s.id === section)
  const cueLabel = CUES.find((c) => c.id === cue)?.label
  const text = cueLabel ?? current?.label ?? 'Ready'
  const tone = cueLabel ? 'cue' : (current?.tone ?? 'idle')
  return (
    <section
      class={`display tone-${tone}${stale ? ' stale' : ''}`}
      style={{ '--chars': Math.max(text.length, 5) }}
      aria-live="assertive"
    >
      <strong>{text}</strong>
      {cueLabel && current && <span>{current.label}</span>}
      {!cueLabel && !current && <span>Tap a section to start</span>}
    </section>
  )
}
