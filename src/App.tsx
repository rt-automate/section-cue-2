import { useEffect, useState } from 'preact/hooks'
import { cleanText, isRoomCode, LIMITS, normalizeCode } from '../shared/protocol'
import type { Fatal } from './lib/socket'
import { store } from './lib/device'
import { Home } from './screens/Home'
import { Room } from './screens/Room'

const PROBLEMS: Record<Fatal, string> = {
  'not-found': 'Room not found. Check the code, or ask for a new one.',
  expired: 'This room has expired. Create a new one.',
  full: 'This room is full.',
}

function codeFromUrl(): string {
  const code = normalizeCode(location.pathname.match(/^\/r\/([^/]+)/)?.[1] ?? '')
  return isRoomCode(code) ? code : ''
}

export function App() {
  const [code, setCode] = useState(codeFromUrl)
  const [name, setName] = useState(() => store.get('name'))
  const [problem, setProblem] = useState('')

  useEffect(() => {
    const sync = () => {
      setProblem('')
      setCode(codeFromUrl())
    }
    addEventListener('popstate', sync)
    return () => removeEventListener('popstate', sync)
  }, [])

  const enter = (nextCode: string, rawName: string) => {
    const nextName = cleanText(rawName, LIMITS.name) ?? ''
    store.set('name', nextName)
    store.set('room', nextCode)
    if (codeFromUrl() !== nextCode) history.pushState(null, '', `/r/${nextCode}`)
    setProblem('')
    setName(nextName)
    setCode(nextCode)
  }

  const leave = (reason?: Fatal) => {
    store.set('room', '')
    history.replaceState(null, '', '/')
    setProblem(reason ? PROBLEMS[reason] : '')
    setCode('')
  }

  if (code && name) return <Room key={code} code={code} name={name} onLeave={leave} />
  return <Home key={code} code={code || store.get('room')} name={name} problem={problem} onEnter={enter} />
}
