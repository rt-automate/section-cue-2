import { useState } from 'preact/hooks'
import { CODE_LENGTH, isRoomCode, LIMITS, normalizeCode } from '../../shared/protocol'

interface Props {
  code: string
  name: string
  problem: string
  onEnter(code: string, name: string): void
}

export function Home(props: Props) {
  const [name, setName] = useState(props.name)
  const [code, setCode] = useState(props.code)
  const [problem, setProblem] = useState(props.problem)
  const [busy, setBusy] = useState(false)

  const hasName = () => {
    if (name.trim()) return true
    setProblem('Enter your name first.')
    document.getElementById('name')?.focus()
    return false
  }

  const join = (event: Event) => {
    event.preventDefault()
    if (!hasName()) return
    if (!isRoomCode(code)) return setProblem(`Enter the ${CODE_LENGTH}-character room code.`)
    props.onEnter(code, name)
  }

  const create = async () => {
    if (!hasName()) return
    setBusy(true)
    setProblem('')
    try {
      const response = await fetch('/api/rooms', { method: 'POST' })
      if (!response.ok) throw new Error(String(response.status))
      const room = (await response.json()) as { code: string }
      props.onEnter(room.code, name)
    } catch {
      setProblem('Could not create a room. Check your connection and try again.')
      setBusy(false)
    }
  }

  return (
    <main class="home">
      <h1>Section Cue</h1>
      <p>One tap shows the next section on every phone in the band.</p>
      <form onSubmit={join} noValidate>
        <label for="name">Your name</label>
        <input
          id="name"
          value={name}
          maxLength={LIMITS.name}
          autocomplete="given-name"
          onInput={(e) => setName(e.currentTarget.value)}
        />
        <label for="code">Room code</label>
        <input
          id="code"
          class="code"
          value={code}
          autocomplete="off"
          autocapitalize="characters"
          spellcheck={false}
          onInput={(e) => {
            const next = normalizeCode(e.currentTarget.value)
            e.currentTarget.value = next
            setCode(next)
          }}
        />
        <p class="problem" role="alert">{problem}</p>
        <button class="primary">Join room</button>
        <button type="button" class="secondary" disabled={busy} onClick={create}>
          {busy ? 'Creating…' : 'Create a new room'}
        </button>
      </form>
    </main>
  )
}
