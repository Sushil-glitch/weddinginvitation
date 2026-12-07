import { useEffect, useRef, useState } from 'react'
import { CONTENT } from './content'

interface RsvpModalProps {
  open: boolean
  onClose: () => void
}

interface RsvpFormState {
  name: string
  attending: 'Joyfully accept' | 'Regretfully decline'
  guests: string
  note: string
}

const STORAGE_KEY = 'wedding_rsvp_v1'

export default function RsvpModal({ open, onClose }: RsvpModalProps) {
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const nameInputRef = useRef<HTMLInputElement | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)

  const [form, setForm] = useState<RsvpFormState>({
    name: '',
    attending: 'Joyfully accept',
    guests: '1',
    note: '',
  })
  const [error, setError] = useState<string>('')
  const [submitted, setSubmitted] = useState<RsvpFormState | null>(null)

  useEffect(() => {
    if (!open) return
    previousFocusRef.current = document.activeElement as HTMLElement | null
    const timer = window.setTimeout(() => nameInputRef.current?.focus(), 20)

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll<HTMLElement>(
          'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
        )
        if (!focusables.length) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault()
          last.focus()
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault()
          first.focus()
        }
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('keydown', onKeyDown)
      previousFocusRef.current?.focus?.()
    }
  }, [open, onClose])

  if (!open) return null

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = form.name.trim()
    if (!trimmed) {
      setError('Please enter your name so we know who is replying.')
      nameInputRef.current?.focus()
      return
    }
    setError('')
    const payload = { ...form, name: trimmed, savedAt: new Date().toISOString() }

    // TODO: Connect your backend RSVP endpoint here (e.g. fetch('/api/rsvp', { method: 'POST', body: JSON.stringify(payload) })).
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
    } catch {
      // Ignore storage quota errors in private mode
    }
    setSubmitted(payload)
  }

  return (
    <div
      className="landing-modal-overlay"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="rsvp-modal-title"
        className="landing-modal-panel"
      >
        <button
          type="button"
          className="landing-modal-close"
          aria-label="Close RSVP dialog"
          onClick={onClose}
        >
          ×
        </button>

        <p className="landing-modal-eyebrow">RSVP</p>
        <h2 id="rsvp-modal-title" className="landing-modal-title">
          A place <em>for you.</em>
        </h2>

        {submitted ? (
          <div className="landing-modal-thanks" role="status">
            <p>
              Thank you, <strong>{submitted.name}</strong>.
            </p>
            <p className="landing-modal-thanks-sub">
              Your reply ({submitted.attending}
              {submitted.attending === 'Joyfully accept'
                ? `, ${submitted.guests} ${submitted.guests === '1' ? 'guest' : 'guests'}`
                : ''}
              ) has been saved on this device.
            </p>
            <p className="landing-modal-thanks-note">
              We look forward to celebrating with you — {CONTENT.names}.
            </p>
            <button
              type="button"
              className="landing-btn-sand landing-modal-submit"
              onClick={() => {
                setSubmitted(null)
                onClose()
              }}
            >
              Return to invitation
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} noValidate className="landing-modal-form">
            <div className="landing-field-group">
              <label htmlFor="rsvp-name">Your name</label>
              <input
                ref={nameInputRef}
                id="rsvp-name"
                name="name"
                type="text"
                autoComplete="name"
                required
                aria-invalid={Boolean(error)}
                aria-describedby={error ? 'rsvp-name-error' : undefined}
                value={form.name}
                onChange={(e) => {
                  setForm((f) => ({ ...f, name: e.target.value }))
                  if (error) setError('')
                }}
              />
              {error && (
                <p id="rsvp-name-error" role="alert" className="landing-field-error">
                  {error}
                </p>
              )}
            </div>

            <div className="landing-field-row">
              <div className="landing-field-group">
                <label htmlFor="rsvp-attending">Will you join us?</label>
                <select
                  id="rsvp-attending"
                  name="attending"
                  value={form.attending}
                  onChange={(e) =>
                    setForm((f) => ({
                      ...f,
                      attending: e.target.value as RsvpFormState['attending'],
                    }))
                  }
                >
                  <option value="Joyfully accept">Joyfully accept</option>
                  <option value="Regretfully decline">Regretfully decline</option>
                </select>
              </div>

              <div className="landing-field-group">
                <label htmlFor="rsvp-guests">Number of guests</label>
                <select
                  id="rsvp-guests"
                  name="guests"
                  value={form.guests}
                  onChange={(e) => setForm((f) => ({ ...f, guests: e.target.value }))}
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={String(n)}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="landing-field-group">
              <label htmlFor="rsvp-note">A little note</label>
              <textarea
                id="rsvp-note"
                name="note"
                rows={3}
                placeholder="A blessing, dietary needs, or anything you'd like us to know"
                value={form.note}
                onChange={(e) => setForm((f) => ({ ...f, note: e.target.value }))}
              />
            </div>

            <button type="submit" className="landing-btn-sand landing-modal-submit">
              Save my reply ↗
            </button>
          </form>
        )}
      </div>
    </div>
  )
}
