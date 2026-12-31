import { useEffect, useReducer, useRef, useState } from 'preact/hooks'
import { CUES, type ClientMessage } from '../../shared/protocol'
import { Display } from '../components/Display'
import { SectionGrid } from '../components/SectionGrid'
import { ShareDialog } from '../components/ShareDialog'
import { SongBar } from '../components/SongBar'
import { keepAwake, store, vibrate } from '../lib/device'
import { RoomSocket, type Fatal, type Status } from '../lib/socket'
import { applyMessage, EMPTY_VIEW } from '../lib/state'

const CUE_SHOWN_MS = 4000

interface Props {
  code: string
  name: string
  onLeave(reason?: Fatal): void
}

export function Room({ code, name, onLeave }: Props) {
  const [view, dispatch] = useReducer(applyMessage, EMPTY_VIEW)
  const [status, setStatus] = useState<Status>('connecting')
  const [alerts, setAlerts] = useState(() => store.get('alerts') !== 'off')
  const [sharing, setSharing] = useState(false)
  const [expiredCue, setExpiredCue] = useState(-1)
  const socket = useRef<RoomSocket | null>(null)

  useEffect(() => {
    const connection = new RoomSocket(code, name, { onMessage: dispatch, onStatus: setStatus, onFatal: onLeave })
    socket.current = connection
    return () => connection.close()
  }, [code, name])

  useEffect(keepAwake, [])

  useEffect(() => {
    if (view.alert && alerts) vibrate()
  }, [view.alert])

  // view.alert identifies the cue, so repeating the same one restarts the clock.
  useEffect(() => {
    if (!view.cue) return
    const timer = setTimeout(() => setExpiredCue(view.alert), CUE_SHOWN_MS)
    return () => clearTimeout(timer)
  }, [view.cue, view.alert])

  const send = (message: ClientMessage) => {
    if (!socket.current?.send(message)) setStatus('offline')
  }
  const toggleAlerts = () => {
    store.set('alerts', alerts ? 'off' : 'on')
    setAlerts(!alerts)
  }

  const online = status === 'online'
  const cue = view.cue && expiredCue !== view.alert ? view.cue : null

  return (
    <main class="room">
      <header>
        <button class="share" onClick={() => setSharing(true)} aria-label={`Room ${code}, invite people`}>
          <span class="roomcode">{code}</span> Invite
        </button>
        <span class={`status ${status}`} role="status">
          {online ? `${view.members} online` : status === 'connecting' ? 'Connecting…' : 'Reconnecting…'}
        </span>
        <button class="alerts" aria-pressed={alerts} onClick={toggleAlerts}>
          Flash {alerts ? 'on' : 'off'}
        </button>
      </header>
      <SongBar song={view.song} disabled={!online} onSave={(song) => send({ type: 'song', song })} />
      <Display section={view.section} cue={cue} stale={!online} />
      <div class="controls">
        <div class="cues">
          {CUES.map((c) => (
            <button key={c.id} disabled={!online} onClick={() => send({ type: 'cue', cue: c.id })}>
              {c.label}
            </button>
          ))}
        </div>
        <SectionGrid current={view.section} disabled={!online} onPick={(section) => send({ type: 'section', section })} />
      </div>
      {alerts && view.alert > 0 && <div key={view.alert} class="flash" aria-hidden="true" />}
      {sharing && <ShareDialog code={code} onClose={() => setSharing(false)} onLeave={() => onLeave()} />}
    </main>
  )
}
