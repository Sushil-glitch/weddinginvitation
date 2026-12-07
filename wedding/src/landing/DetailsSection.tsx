import { CONTENT } from './content'

interface DetailsSectionProps {
  onOpenRsvp: () => void
  onBackToTop: () => void
}

function downloadIcs() {
  const title = `${CONTENT.names} — Wedding`
  const desc = `${CONTENT.time} at ${CONTENT.venue}`
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wedding Invitation//EN',
    'BEGIN:VEVENT',
    `UID:wedding-${Date.now()}@invitation`,
    'DTSTAMP:20261207T000000Z',
    'DTSTART:20270220T050000Z',
    'DTEND:20270220T090000Z',
    `SUMMARY:${title}`,
    `DESCRIPTION:${desc}`,
    `LOCATION:${CONTENT.venue}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n')

  const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = 'wedding-invitation.ics'
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export default function DetailsSection({ onOpenRsvp, onBackToTop }: DetailsSectionProps) {
  return (
    <section className="landing-closing" aria-label="Wedding details">
      <div className="landing-closing-backdrop" aria-hidden="true" />
      <div className="landing-details-card">
        <p className="landing-eyebrow">THE CELEBRATION</p>
        <h2 className="landing-details-heading">
          Join us as we begin
          <br />
          <em>our forever.</em>
        </h2>

        <dl className="landing-details-list">
          <div>
            <dt>DATE</dt>
            <dd>{CONTENT.date}</dd>
          </div>
          <div>
            <dt>TIME</dt>
            <dd>{CONTENT.time}</dd>
          </div>
          <div>
            <dt>VENUE</dt>
            <dd>{CONTENT.venue}</dd>
          </div>
        </dl>

        <div className="landing-details-actions">
          <button type="button" className="landing-btn-sand" onClick={onOpenRsvp}>
            RSVP ↗
          </button>
          <button type="button" className="landing-btn-glass" onClick={downloadIcs}>
            Add to calendar
          </button>
          {CONTENT.mapUrl ? (
            <a
              className="landing-btn-glass"
              href={CONTENT.mapUrl}
              target="_blank"
              rel="noreferrer"
            >
              View on map
            </a>
          ) : (
            <span className="landing-btn-glass is-disabled" aria-disabled="true" title="Map link coming soon">
              View on map
            </span>
          )}
        </div>
      </div>

      <footer className="landing-closing-footer">
        <p className="landing-footer-love">
          With love, <em>{CONTENT.names}</em>
        </p>
        <button type="button" className="landing-chrome-link" onClick={onBackToTop}>
          BACK TO THE BEGINNING ↑
        </button>
      </footer>
    </section>
  )
}
