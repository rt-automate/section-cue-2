import { useState } from 'preact/hooks'
import { LIMITS, type Song } from '../../shared/protocol'
import { Dialog } from './Dialog'

interface Props {
  song: Song
  disabled: boolean
  onSave(song: Song): void
}

export function SongBar({ song, disabled, onSave }: Props) {
  const [editing, setEditing] = useState(false)
  const empty = !song.title && !song.key && song.bpm === null

  const save = (event: SubmitEvent) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget as HTMLFormElement)
    const bpm = String(data.get('bpm')).trim()
    onSave({ title: String(data.get('title')), key: String(data.get('key')), bpm: bpm ? Number(bpm) : null })
    setEditing(false)
  }

  return (
    <>
      <button class="song" disabled={disabled} onClick={() => setEditing(true)}>
        {empty ? (
          <span class="title">Add song, key and BPM</span>
        ) : (
          <>
            <span class="title">{song.title || 'Untitled song'}</span>
            {song.key && <span class="fact">Key {song.key}</span>}
            {song.bpm !== null && <span class="fact">{song.bpm} BPM</span>}
          </>
        )}
      </button>
      {editing && (
        <Dialog title="Song" onClose={() => setEditing(false)}>
          <form onSubmit={save}>
            <label for="title">Title</label>
            <input id="title" name="title" defaultValue={song.title} maxLength={LIMITS.title} autocomplete="off" />
            <div class="pair">
              <div>
                <label for="key">Key</label>
                <input id="key" name="key" defaultValue={song.key} maxLength={LIMITS.key} autocomplete="off" />
              </div>
              <div>
                <label for="bpm">BPM</label>
                <input
                  id="bpm"
                  name="bpm"
                  type="number"
                  inputMode="numeric"
                  min={LIMITS.bpmMin}
                  max={LIMITS.bpmMax}
                  defaultValue={song.bpm === null ? '' : String(song.bpm)}
                />
              </div>
            </div>
            <button class="primary" disabled={disabled}>Save for everyone</button>
          </form>
        </Dialog>
      )}
    </>
  )
}
