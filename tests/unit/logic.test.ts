import { describe, expect, it } from 'vitest'
import { isRoomCode, normalizeCode, parseClientMessage, SECTIONS } from '../../shared/protocol'
import { applyMessage, EMPTY_VIEW } from '../../src/lib/state'
import { Limiter } from '../../worker/limiter'

const parse = (value: unknown) => parseClientMessage(JSON.stringify(value))

describe('messages', () => {
  it('has the 14 requested sections', () => {
    expect(SECTIONS.map((s) => s.label)).toEqual([
      'Intro', 'Verse', 'Verse 1', 'Verse 2', 'Verse 3', 'Verse 4', 'Pre-Chorus',
      'Chorus', 'Chorus 2', 'Instrumental', 'Bridge 1', 'Bridge 2', 'Coda', 'Outro',
    ])
  })

  it('accepts valid messages and strips unknown fields', () => {
    expect(parse({ type: 'section', section: 'chorus', seq: 999 })).toEqual({ type: 'section', section: 'chorus' })
    expect(parse({ type: 'cue', cue: 'key-up' })).toEqual({ type: 'cue', cue: 'key-up' })
  })

  it('rejects malformed input', () => {
    for (const bad of [null, 5, [], {}, { type: 'section', section: 'solo' }, { type: 'cue' }, { type: 'song', song: null },
      { type: 'join', id: 'short', name: 'Ana' }, { type: 'join', id: '12345678', name: '   ' }])
      expect(parse(bad)).toBeNull()
    expect(parseClientMessage('{')).toBeNull()
    expect(parseClientMessage(new ArrayBuffer(4))).toBeNull()
    expect(parseClientMessage(JSON.stringify({ type: 'cue', cue: 'stop', pad: 'x'.repeat(1000) }))).toBeNull()
  })

  it('cleans and limits song details', () => {
    const song = { title: `  Way\n Maker ${'x'.repeat(80)}`, key: 'B♭', bpm: 68 }
    const result = parse({ type: 'song', song })
    expect(result).toMatchObject({ song: { key: 'B♭', bpm: 68 } })
    if (result?.type === 'song') {
      expect(result.song.title.startsWith('Way Maker x')).toBe(true)
      expect(result.song.title).toHaveLength(60)
    }
    for (const bpm of [19, 301, 70.5, '70', undefined]) expect(parse({ type: 'song', song: { ...song, bpm } })).toBeNull()
  })

  it('normalizes room codes', () => {
    expect(normalizeCode(' ab2-c3d ')).toBe('AB2C3D')
    expect(isRoomCode('AB2C3D')).toBe(true)
    expect(isRoomCode('AB0C3D')).toBe(false)
  })
})

describe('room view', () => {
  const start = applyMessage(EMPTY_VIEW, {
    type: 'snapshot', seq: 5, section: 'verse1', song: { title: '', key: '', bpm: null }, members: 2,
  })

  it('does not alert on first load', () => expect(start.alert).toBe(0))

  it('ignores updates that are not newer', () => {
    expect(applyMessage(start, { type: 'section', seq: 5, section: 'coda' })).toBe(start)
    expect(applyMessage(start, { type: 'section', seq: 6, section: 'coda' }).section).toBe('coda')
  })

  it('alerts again when the same section is repeated', () => {
    expect(applyMessage(start, { type: 'section', seq: 6, section: 'verse1' }).alert).toBe(1)
  })

  it('clears a cue when the section changes', () => {
    const cued = applyMessage(start, { type: 'cue', seq: 6, cue: 'stop' })
    expect(cued.cue).toBe('stop')
    expect(applyMessage(cued, { type: 'section', seq: 7, section: 'outro' }).cue).toBeNull()
  })

  it('alerts after reconnecting only if the section moved', () => {
    const again = { type: 'snapshot', seq: 8, song: start.song, members: 2 } as const
    expect(applyMessage(start, { ...again, section: 'verse1' }).alert).toBe(0)
    expect(applyMessage(start, { ...again, section: 'chorus' }).alert).toBe(1)
  })
})

it('rate limiter allows a burst, then refills', () => {
  const limiter = new Limiter(3, 2, 0)
  expect([1, 2, 3, 4].map(() => limiter.take(0))).toEqual([true, true, true, false])
  expect(limiter.take(500)).toBe(true)
  expect(limiter.take(500)).toBe(false)
})
