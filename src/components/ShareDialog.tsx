import { useMemo, useState } from 'preact/hooks'
import qrcode from 'qrcode-generator'
import { Dialog } from './Dialog'

interface Props {
  code: string
  onClose(): void
  onLeave(): void
}

function QrCode({ text }: { text: string }) {
  const { size, path } = useMemo(() => {
    const qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
    const count = qr.getModuleCount()
    let path = ''
    for (let y = 0; y < count; y++)
      for (let x = 0; x < count; x++) if (qr.isDark(y, x)) path += `M${x + 4} ${y + 4}h1v1h-1z`
    return { size: count + 8, path }
  }, [text])
  return (
    <svg class="qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label="QR code for this room" shape-rendering="crispEdges">
      <path fill="#fff" d={`M0 0h${size}v${size}H0z`} />
      <path fill="#000" d={path} />
    </svg>
  )
}

export function ShareDialog({ code, onClose, onLeave }: Props) {
  const [note, setNote] = useState('')
  const link = `${location.origin}/r/${code}`

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Section Cue', text: `Room ${code}`, url: link })
      else {
        await navigator.clipboard.writeText(link)
        setNote('Link copied.')
      }
    } catch (error) {
      if ((error as Error).name !== 'AbortError') setNote(`Copy this link: ${link}`)
    }
  }

  return (
    <Dialog title="Invite the band" onClose={onClose}>
      <QrCode text={link} />
      <p class="bigcode">{code}</p>
      <button class="primary" onClick={share}>{'share' in navigator ? 'Share link' : 'Copy link'}</button>
      <p class="note" role="status">{note}</p>
      <button class="secondary" onClick={onLeave}>Leave room</button>
    </Dialog>
  )
}
