import { CHAPTERS, CONTENT } from './content'

interface ChaptersProps {
  activeChapter: number
  progress: number
  chapterRefs: React.MutableRefObject<Array<HTMLElement | null>>
  onOpenRsvp: () => void
  onBackToTop: () => void
}

export default function Chapters({
  activeChapter,
  progress,
  chapterRefs,
  onOpenRsvp,
  onBackToTop,
}: ChaptersProps) {
  const current = CHAPTERS[Math.max(0, Math.min(CHAPTERS.length - 1, activeChapter))]
  const isLast = activeChapter >= CHAPTERS.length - 1

  return (
    <div className="landing-hud">
      {/* Legibility gradients */}
      <div className="landing-grad-top" aria-hidden="true" />
      <div className="landing-grad-bottom" aria-hidden="true" />

      {/* Persistent Chrome */}
      <header className="landing-chrome-top">
        <button type="button" className="landing-chrome-link" onClick={onOpenRsvp}>
          THE CELEBRATIONS
        </button>
      </header>

      <div className="landing-chrome-bottom-left" aria-live="polite">
        <span key={current.id} className="landing-chapter-label">
          {current.label}
        </span>
      </div>

      <div className="landing-chrome-bottom-right">
        {isLast ? (
          <button type="button" className="landing-chrome-link" onClick={onBackToTop}>
            BACK TO THE BEGINNING ↑
          </button>
        ) : (
          <span className="landing-scroll-cue">
            SCROLL TO UNFOLD <span className="landing-cue-arrow" aria-hidden="true">↓</span>
          </span>
        )}
      </div>

      <div className="landing-progress-track" aria-hidden="true">
        <div className="landing-progress-fill" style={{ transform: `scaleY(${progress})` }} />
      </div>

      {/* 5 Editorial Chapters */}
      {CHAPTERS.map((ch, idx) => {
        const Heading = ch.id === 1 ? 'h1' : 'h2'
        return (
          <section
            key={ch.id}
            ref={(el) => {
              chapterRefs.current[idx] = el
            }}
            className="landing-chapter"
            aria-labelledby={`chapter-heading-${ch.id}`}
          >
            <p className="landing-eyebrow">{ch.eyebrow}</p>
            <Heading
              id={`chapter-heading-${ch.id}`}
              className={`landing-headline ${ch.id === 1 ? 'is-names' : ''}`}
            >
              {ch.headlineLine1}
              {ch.headlineItalic && (
                <>
                  <br />
                  <em>{ch.headlineItalic}</em>
                </>
              )}
            </Heading>

            <div className={`landing-sub ${ch.isDetails ? 'is-details' : ''}`}>
              {ch.subLines.map((line, i) => (
                <p key={i}>
                  {ch.id === 1 ? <em>{line}</em> : line}
                </p>
              ))}
            </div>

            {ch.hasRsvp && (
              <div className="landing-chapter-actions">
                <button type="button" className="landing-btn-sand" onClick={onOpenRsvp}>
                  RSVP{CONTENT.rsvpBy ? ` · BY ${CONTENT.rsvpBy}` : ''}
                </button>
              </div>
            )}
          </section>
        )
      })}
    </div>
  )
}
