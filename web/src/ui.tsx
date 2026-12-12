import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { ArrowUpRight, RotateCw, X } from 'lucide-react'
import { api, message, type Show } from './api'

export function Brand() {
  return (
    <span className="brand">
      <span className="brand-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      encore<span className="brand-dot">.</span>
    </span>
  )
}
export function Modal({
  title,
  onClose,
  children,
  wide = false,
  busy = false,
}: {
  title: string
  onClose: () => void
  children: ReactNode
  wide?: boolean
  busy?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const label = useId()
  useEffect(() => {
    const el = ref.current!
    const previous = document.activeElement as HTMLElement | null
    el.showModal()
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      el.close()
      document.body.style.overflow = overflow
      previous?.focus()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      className={'modal ' + (wide ? 'wide' : '')}
      aria-labelledby={label}
      onCancel={(e) => {
        e.preventDefault()
        if (!busy) onClose()
      }}
      onClick={(e) => {
        if (e.target === ref.current && !busy) onClose()
      }}
    >
      <section>
        <div className="modal-heading">
          <h2 id={label}>{title}</h2>
          <button
            className="icon-button"
            aria-label="Close dialog"
            onClick={onClose}
            disabled={busy}
          >
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  )
}
export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="error-note">
      {children}
    </p>
  )
}
export function Empty({
  title,
  children,
  action,
  onAction,
}: {
  title: string
  children?: ReactNode
  action?: string
  onAction?: () => void
}) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      {children && <p>{children}</p>}
      {action && (
        <button className="btn outline" onClick={onAction}>
          {action}
          <ArrowUpRight size={16} />
        </button>
      )}
    </div>
  )
}
export function Retry({ error, retry }: { error: string; retry: () => void }) {
  return (
    <div className="retry">
      <ErrorNote>{error}</ErrorNote>
      <button className="btn outline" onClick={retry}>
        <RotateCw size={15} />
        Try again
      </button>
    </div>
  )
}
export function useRemote<T>(path: string, revision: number) {
  const [state, setState] = useState<{ data: T | null; error: string; loading: boolean }>({
    data: null,
    error: '',
    loading: true,
  })
  useEffect(() => {
    const controller = new AbortController()
    setState((prev) => ({ ...prev, error: '', loading: true }))
    api<T>(path, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setState({ data, error: '', loading: false })
      })
      .catch((err) => {
        if (!controller.signal.aborted)
          setState({ data: null, error: message(err), loading: false })
      })
    return () => controller.abort()
  }, [path, revision])
  return state
}
const artDesigns: Record<string, { type: string; lines: string[] }> = {
  'JAZZ-01': { type: 'jazz', lines: ['JAZZ', 'ASSEMBLY'] },
  'FORM-02': { type: 'form', lines: ['FORM', '& FUTURE'] },
  'OFF-03': { type: 'off', lines: ['OFF', 'SCRIPT'] },
  'RUN-05': { type: 'stride', lines: ['CITY', 'STRIDE'] },
  'PRINT-06': { type: 'print', lines: ['PRINT', 'CLUB'] },
}
export function Poster({ show }: { show: Show }) {
  const styles: Record<string, string> = {
    Comedy: 'off',
    Concert: 'jazz',
    Workshop: 'print',
    Sports: 'stride',
    Family: 'form',
    Theatre: 'custom',
  }
  const art = artDesigns[show.code] || {
    type: styles[show.category] || 'custom',
    lines: [show.name.split(' · ')[0]],
  }
  if (show.code === 'GLOW-04')
    return (
      <div className="poster photo-poster" aria-hidden="true">
        <span>
          AFTERGLOW
          <br />
          SESSIONS
        </span>
      </div>
    )
  return (
    <div className={'poster poster-' + art.type} aria-hidden="true">
      <div className="poster-shape" />
      <div className="poster-title">
        {art.lines.map((line, i) => (
          <span key={i}>{line}</span>
        ))}
      </div>
      <div className="poster-code">{show.code}</div>
    </div>
  )
}
