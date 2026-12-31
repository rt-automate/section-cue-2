import { CODE_ALPHABET, CODE_LENGTH, isRoomCode } from '../shared/protocol'
import type { Room } from './room'

export { Room } from './room'

export interface Env {
  ROOMS: DurableObjectNamespace<Room>
  ROOM_TTL_MS: string
}

function randomCode(): string {
  // Rejection sampling keeps every letter equally likely.
  const usable = 256 - (256 % CODE_ALPHABET.length)
  let code = ''
  while (code.length < CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1))
    if (byte < usable) code += CODE_ALPHABET[byte % CODE_ALPHABET.length]
  }
  return code
}

export default {
  async fetch(request, env): Promise<Response> {
    const { pathname } = new URL(request.url)

    if (pathname === '/api/rooms' && request.method === 'POST') {
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = randomCode()
        if (await env.ROOMS.getByName(code).create()) return Response.json({ code }, { status: 201 })
      }
      return Response.json({ error: 'try-again' }, { status: 503 })
    }

    const socket = pathname.match(/^\/api\/rooms\/([^/]+)\/ws$/)
    if (socket && isRoomCode(socket[1])) {
      if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket') {
        return new Response('Expected a WebSocket', { status: 426 })
      }
      return env.ROOMS.getByName(socket[1]).fetch(request)
    }

    return Response.json({ error: 'not-found' }, { status: 404 })
  },
} satisfies ExportedHandler<Env>
