// Single source of truth for what the phones and the server say to each other.

export const SECTIONS = [
  { id: 'intro', label: 'Intro', tone: 'intro' },
  { id: 'verse', label: 'Verse', tone: 'verse' },
  { id: 'verse1', label: 'Verse 1', tone: 'verse' },
  { id: 'verse2', label: 'Verse 2', tone: 'verse' },
  { id: 'verse3', label: 'Verse 3', tone: 'verse' },
  { id: 'verse4', label: 'Verse 4', tone: 'verse' },
  { id: 'pre-chorus', label: 'Pre-Chorus', tone: 'pre' },
  { id: 'chorus', label: 'Chorus', tone: 'chorus' },
  { id: 'chorus2', label: 'Chorus 2', tone: 'chorus' },
  { id: 'instrumental', label: 'Instrumental', tone: 'inst' },
  { id: 'bridge1', label: 'Bridge 1', tone: 'bridge' },
  { id: 'bridge2', label: 'Bridge 2', tone: 'bridge' },
  { id: 'coda', label: 'Coda', tone: 'end' },
  { id: 'outro', label: 'Outro', tone: 'end' },
] as const

export const CUES = [
  { id: 'repeat', label: 'Repeat' },
  { id: 'stop', label: 'Stop' },
  { id: 'build', label: 'Build' },
  { id: 'key-up', label: 'Key Up' },
] as const

export type SectionId = (typeof SECTIONS)[number]['id']
export type CueId = (typeof CUES)[number]['id']

export interface Song {
  title: string
  key: string
  bpm: number | null
}

export type ClientMessage =
  | { type: 'join'; id: string; name: string }
  | { type: 'section'; section: SectionId }
  | { type: 'cue'; cue: CueId }
  | { type: 'song'; song: Song }

export type ServerMessage =
  | { type: 'snapshot'; seq: number; section: SectionId | null; song: Song; members: number }
  | { type: 'section'; seq: number; section: SectionId }
  | { type: 'cue'; seq: number; cue: CueId }
  | { type: 'song'; seq: number; song: Song }
  | { type: 'members'; members: number }
  | { type: 'error'; error: 'rate-limited' | 'bad-message' }

export const CLOSE = { notFound: 4404, expired: 4410, full: 4429, replaced: 4409 } as const

export const MAX_MEMBERS = 50
export const MAX_MESSAGE_CHARS = 1000
export const LIMITS = { name: 24, title: 60, key: 8, bpmMin: 20, bpmMax: 300 } as const
export const EMPTY_SONG: Song = { title: '', key: '', bpm: null }

// No 0/O, 1/I/L: codes get read aloud and typed in a hurry.
export const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'
export const CODE_LENGTH = 6
const CODE_PATTERN = new RegExp(`^[${CODE_ALPHABET}]{${CODE_LENGTH}}$`)

export const isRoomCode = (code: string) => CODE_PATTERN.test(code)
export const normalizeCode = (input: string) =>
  input.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, CODE_LENGTH)

export function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  const clean = value.replace(/\p{C}/gu, ' ').replace(/\s+/g, ' ').trim()
  return Array.from(clean).slice(0, max).join('').trim()
}

function parseSong(value: unknown): Song | null {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  const title = cleanText(raw.title, LIMITS.title)
  const key = cleanText(raw.key, LIMITS.key)
  if (title === null || key === null) return null
  const bpm = raw.bpm
  if (bpm === null) return { title, key, bpm }
  if (typeof bpm !== 'number' || !Number.isInteger(bpm)) return null
  if (bpm < LIMITS.bpmMin || bpm > LIMITS.bpmMax) return null
  return { title, key, bpm }
}

/** Returns null for anything that is not a well-formed message. */
export function parseClientMessage(data: unknown): ClientMessage | null {
  if (typeof data !== 'string' || data.length > MAX_MESSAGE_CHARS) return null
  let raw: any
  try {
    raw = JSON.parse(data)
  } catch {
    return null
  }
  switch (raw?.type) {
    case 'join': {
      const name = cleanText(raw.name, LIMITS.name)
      const idOk = typeof raw.id === 'string' && /^[\w-]{8,64}$/.test(raw.id)
      return name && idOk ? { type: 'join', id: raw.id, name } : null
    }
    case 'section':
      return SECTIONS.some((s) => s.id === raw.section) ? { type: 'section', section: raw.section } : null
    case 'cue':
      return CUES.some((c) => c.id === raw.cue) ? { type: 'cue', cue: raw.cue } : null
    case 'song': {
      const song = parseSong(raw.song)
      return song && { type: 'song', song }
    }
    default:
      return null
  }
}
