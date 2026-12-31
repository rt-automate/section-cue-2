import { DurableObject } from 'cloudflare:workers'
import {
  CLOSE,
  EMPTY_SONG,
  MAX_MEMBERS,
  parseClientMessage,
  type SectionId,
  type ServerMessage,
  type Song,
} from '../shared/protocol'
import type { Env } from './index'
import { Limiter } from './limiter'

interface RoomState {
  seq: number
  section: SectionId | null
  song: Song
  lastActivity: number
}

interface Member {
  id: string
  name: string
}

/**
 * One instance per room. It is the only writer, so the order in which taps
 * arrive here is the order everyone sees.
 */
export class Room extends DurableObject<Env> {
  private state: RoomState | null = null
  private limiters = new WeakMap<WebSocket, Limiter>()

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env)
    ctx.blockConcurrencyWhile(async () => {
      this.state = (await ctx.storage.get<RoomState>('state')) ?? null
    })
    // Heartbeats are answered without waking a hibernating room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  private get ttl() {
    return Number(this.env.ROOM_TTL_MS)
  }

  /** Returns false if the code is already in use. */
  async create(): Promise<boolean> {
    if (this.state) return false
    this.save({ seq: 0, section: null, song: EMPTY_SONG, lastActivity: Date.now() })
    await this.ctx.storage.setAlarm(Date.now() + this.ttl)
    return true
  }

  async fetch(): Promise<Response> {
    const { 0: client, 1: server } = new WebSocketPair()
    if (!this.state) {
      // Browsers hide HTTP errors on WebSockets, so report through a close code.
      server.accept()
      server.close(CLOSE.notFound, 'Room not found')
    } else {
      this.ctx.acceptWebSocket(server)
    }
    return new Response(null, { status: 101, webSocket: client })
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    const state = this.state
    if (!state) return ws.close(CLOSE.expired, 'Room expired')

    const now = Date.now()
    let limiter = this.limiters.get(ws)
    if (!limiter) this.limiters.set(ws, (limiter = new Limiter(12, 6, now)))
    if (!limiter.take(now)) return this.send(ws, { type: 'error', error: 'rate-limited' })

    const message = parseClientMessage(data)
    if (!message) return this.send(ws, { type: 'error', error: 'bad-message' })

    if (message.type === 'join') return this.join(ws, message)
    if (!ws.deserializeAttachment()) return this.send(ws, { type: 'error', error: 'bad-message' })

    const next = { ...state, seq: state.seq + 1, lastActivity: now }
    if (message.type === 'section') next.section = message.section
    if (message.type === 'song') next.song = message.song
    this.save(next)
    this.broadcast({ ...message, seq: next.seq })
  }

  async webSocketClose(ws: WebSocket) {
    this.broadcast({ type: 'members', members: this.members(ws).length }, ws)
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws)
  }

  async alarm() {
    if (!this.state) return
    const expiresAt = this.state.lastActivity + this.ttl
    if (Date.now() < expiresAt) return this.ctx.storage.setAlarm(expiresAt)

    for (const ws of this.ctx.getWebSockets()) ws.close(CLOSE.expired, 'Room expired')
    this.state = null
    await this.ctx.storage.deleteAll()
  }

  private join(ws: WebSocket, { id, name }: Member) {
    // A phone that reconnects may still have a dead socket here; drop it.
    const others = this.members(ws)
    for (const old of others) {
      if ((old.deserializeAttachment() as Member).id === id) {
        old.serializeAttachment(null)
        old.close(CLOSE.replaced, 'Reconnected')
      }
    }
    const members = this.members(ws).length + 1
    if (members > MAX_MEMBERS) return ws.close(CLOSE.full, 'Room is full')

    ws.serializeAttachment({ id, name } satisfies Member)
    const state = { ...this.state!, lastActivity: Date.now() }
    this.save(state)
    const { seq, section, song } = state
    this.send(ws, { type: 'snapshot', seq, section, song, members })
    this.broadcast({ type: 'members', members }, ws)
  }

  private save(state: RoomState) {
    this.state = state
    // Not awaited: outgoing messages are held until the write is durable.
    void this.ctx.storage.put('state', state)
  }

  /** Joined sockets, leaving out `except`. */
  private members(except?: WebSocket) {
    return this.ctx
      .getWebSockets()
      .filter((ws) => ws !== except && ws.readyState === WebSocket.OPEN && ws.deserializeAttachment())
  }

  private broadcast(message: ServerMessage, except?: WebSocket) {
    for (const ws of this.members(except)) this.send(ws, message)
  }

  private send(ws: WebSocket, message: ServerMessage) {
    try {
      ws.send(JSON.stringify(message))
    } catch {
      // Already closing; webSocketClose updates the count.
    }
  }
}
