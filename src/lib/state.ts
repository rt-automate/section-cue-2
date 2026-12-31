import { EMPTY_SONG, type CueId, type SectionId, type ServerMessage, type Song } from '../../shared/protocol'

export interface RoomView {
  seq: number
  section: SectionId | null
  song: Song
  members: number
  cue: CueId | null
  /** Goes up each time the band should be alerted. */
  alert: number
}

export const EMPTY_VIEW: RoomView = { seq: -1, section: null, song: EMPTY_SONG, members: 0, cue: null, alert: 0 }

export function applyMessage(view: RoomView, message: ServerMessage): RoomView {
  switch (message.type) {
    case 'snapshot': {
      const { seq, section, song, members } = message
      // Alert if the section moved while this phone was away, not on first load.
      const missed = view.seq >= 0 && section !== view.section
      return { seq, section, song, members, cue: null, alert: view.alert + (missed ? 1 : 0) }
    }
    case 'members':
      return { ...view, members: message.members }
    case 'error':
      return view
  }
  if (message.seq <= view.seq) return view
  switch (message.type) {
    case 'section':
      return { ...view, seq: message.seq, section: message.section, cue: null, alert: view.alert + 1 }
    case 'cue':
      return { ...view, seq: message.seq, cue: message.cue, alert: view.alert + 1 }
    case 'song':
      return { ...view, seq: message.seq, song: message.song }
  }
}
