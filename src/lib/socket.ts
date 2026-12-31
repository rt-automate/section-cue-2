import { CLOSE, type ClientMessage, type ServerMessage } from '../../shared/protocol'

export type Status = 'connecting' | 'online' | 'offline'
export type Fatal = 'not-found' | 'expired' | 'full'

const FATAL: Record<number, Fatal> = {
  [CLOSE.notFound]: 'not-found',
  [CLOSE.expired]: 'expired',
  [CLOSE.full]: 'full',
}

const PING_EVERY = 5_000
const PONG_WITHIN = 3_000
const JOIN_WITHIN = 8_000
const MAX_BACKOFF = 8_000

interface Handlers {
  onMessage(message: ServerMessage): void
  onStatus(status: Status): void
  onFatal(reason: Fatal): void
}

/**
 * Keeps one room connection alive across dropped signal, WiFi/data switches
 * and locked screens. Taps made while offline are refused, never queued: a
 * late cue is worse than none.
 */
export class RoomSocket {
  private ws: WebSocket | null = null
  private joined = false
  private stopped = false
  private attempts = 0
  private id = crypto.randomUUID()
  private retry?: ReturnType<typeof setTimeout>
  private deadline?: ReturnType<typeof setTimeout>
  private heartbeat: ReturnType<typeof setInterval>

  constructor(private code: string, private name: string, private on: Handlers) {
    this.heartbeat = setInterval(() => this.ping(), PING_EVERY)
    addEventListener('online', this.wake)
    addEventListener('offline', this.lost)
    document.addEventListener('visibilitychange', this.wake)
    on.onStatus('connecting')
    this.connect()
  }

  send(message: ClientMessage): boolean {
    if (!this.joined || this.ws?.readyState !== WebSocket.OPEN) return false
    this.ws.send(JSON.stringify(message))
    return true
  }

  close() {
    this.stopped = true
    clearInterval(this.heartbeat)
    clearTimeout(this.retry)
    removeEventListener('online', this.wake)
    removeEventListener('offline', this.lost)
    document.removeEventListener('visibilitychange', this.wake)
    this.drop()
  }

  private connect() {
    clearTimeout(this.retry)
    this.drop()
    const protocol = location.protocol === 'https:' ? 'wss' : 'ws'
    const ws = new WebSocket(`${protocol}://${location.host}/api/rooms/${this.code}/ws`)
    this.ws = ws
    this.expectReply(JOIN_WITHIN)
    ws.onopen = () => ws.send(JSON.stringify({ type: 'join', id: this.id, name: this.name } satisfies ClientMessage))
    ws.onmessage = ({ data }) => {
      // Only the snapshot proves we are in; other traffic must not cancel that wait.
      if (this.joined) clearTimeout(this.deadline)
      if (data === 'pong') return
      const message = JSON.parse(data) as ServerMessage
      if (message.type === 'snapshot') {
        clearTimeout(this.deadline)
        this.joined = true
        this.attempts = 0
        this.on.onStatus('online')
      }
      this.on.onMessage(message)
    }
    ws.onclose = ({ code }) => {
      const reason = FATAL[code]
      if (!reason) return this.lost()
      this.close()
      this.on.onFatal(reason)
    }
  }

  /** Detaches the current socket so its late events are ignored. */
  private drop() {
    clearTimeout(this.deadline)
    this.joined = false
    if (!this.ws) return
    this.ws.onopen = this.ws.onmessage = this.ws.onclose = null
    this.ws.close()
    this.ws = null
  }

  private lost = () => {
    if (this.stopped) return
    this.drop()
    this.on.onStatus('offline')
    clearTimeout(this.retry)
    const backoff = Math.min(MAX_BACKOFF, 500 * 2 ** this.attempts++)
    this.retry = setTimeout(() => this.connect(), backoff * (0.5 + Math.random() / 2))
  }

  /** Signal is back or the screen was unlocked: check right away. */
  private wake = () => {
    if (this.stopped || document.visibilityState !== 'visible') return
    if (this.joined) return this.ping()
    this.attempts = 0
    this.connect()
  }

  private ping() {
    if (!this.joined || this.ws?.readyState !== WebSocket.OPEN) return
    this.ws.send('ping')
    this.expectReply(PONG_WITHIN)
  }

  private expectReply(ms: number) {
    clearTimeout(this.deadline)
    this.deadline = setTimeout(this.lost, ms)
  }
}
