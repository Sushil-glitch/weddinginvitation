import { useCallback, useEffect, useRef, useState } from 'react'
import gsap from 'gsap'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import Lenis from 'lenis'
import Chapters from './Chapters'
import DetailsSection from './DetailsSection'
import FrameCanvas from './FrameCanvas'
import Preloader from './Preloader'
import RsvpModal from './RsvpModal'
import { CHAPTER_WINDOWS } from './scrollConfig'
import { useFrameSequence } from './useFrameSequence'
import './landing.css'

gsap.registerPlugin(ScrollTrigger)

export default function LandingPage() {
  const trackRef = useRef<HTMLDivElement | null>(null)
  const chapterRefs = useRef<Array<HTMLElement | null>>([])
  const progressRef = useRef(0)
  const lenisRef = useRef<Lenis | null>(null)

  const [progressState, setProgressState] = useState(0)
  const [activeChapter, setActiveChapter] = useState(0)
  const [rsvpOpen, setRsvpOpen] = useState(false)
  const [reducedMotion, setReducedMotion] = useState(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
      : false,
  )

  const sequence = useFrameSequence()

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = () => setReducedMotion(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  // Lenis smooth scroll synced with GSAP ScrollTrigger
  useEffect(() => {
    if (reducedMotion) {
      lenisRef.current = null
      return
    }
    const lenis = new Lenis({
      lerp: 0.08,
      smoothWheel: true,
    })
    lenisRef.current = lenis
    lenis.on('scroll', ScrollTrigger.update)

    const tick = (time: number) => {
      lenis.raf(time * 1000)
    }
    gsap.ticker.add(tick)
    gsap.ticker.lagSmoothing(0)

    return () => {
      gsap.ticker.remove(tick)
      lenis.destroy()
      lenisRef.current = null
    }
  }, [reducedMotion])

  // GSAP ScrollTrigger timeline for the pinned sequence + 5 chapters
  useEffect(() => {
    const track = trackRef.current
    if (!track) return

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({
        scrollTrigger: {
          trigger: track,
          start: 'top top',
          end: 'bottom bottom',
          scrub: true,
          onUpdate: (self) => {
            const p = self.progress
            progressRef.current = p
            setProgressState(p)

            let chIdx = 0
            for (let i = 0; i < CHAPTER_WINDOWS.length; i++) {
              if (p >= CHAPTER_WINDOWS[i][0] - 0.015) chIdx = i
            }
            setActiveChapter((prev) => (prev === chIdx ? prev : chIdx))
          },
        },
      })

      CHAPTER_WINDOWS.forEach(([start, end], idx) => {
        const el = chapterRefs.current[idx]
        if (!el) return
        const isLast = idx === CHAPTER_WINDOWS.length - 1
        const span = end - start
        const fadeInDur = Math.min(0.038, span * 0.28)
        const fadeOutDur = Math.min(0.024, span * 0.2)

        gsap.set(el, {
          autoAlpha: 0,
          y: reducedMotion ? 0 : 36,
        })

        tl.to(
          el,
          {
            autoAlpha: 1,
            y: 0,
            duration: fadeInDur,
            ease: 'power2.out',
          },
          start,
        )

        if (!isLast) {
          tl.to(
            el,
            {
              autoAlpha: 0,
              y: reducedMotion ? 0 : -24,
              duration: fadeOutDur,
              ease: 'power2.in',
            },
            end - fadeOutDur,
          )
        }
      })
    }, trackRef)

    return () => ctx.revert()
  }, [reducedMotion])

  const scrollToTop = useCallback(() => {
    if (lenisRef.current && !reducedMotion) {
      lenisRef.current.scrollTo(0, { duration: 1.4 })
    } else {
      window.scrollTo({ top: 0, behavior: reducedMotion ? 'auto' : 'smooth' })
    }
  }, [reducedMotion])

  return (
    <div className={`landing-root ${sequence.ready ? 'is-revealed' : ''}`}>
      <Preloader percent={sequence.preloadPercent} ready={sequence.ready} />

      {/* Fixed full-viewport canvas behind everything (remains visible behind closing section) */}
      <div className="landing-stage-bg">
        <FrameCanvas
          progressRef={progressRef}
          sequence={sequence}
          reducedMotion={reducedMotion}
          active={sequence.ready}
        />
      </div>

      {/* Intro fade-from-black veil */}
      <div className="landing-intro-veil" aria-hidden="true" />

      {/* Tall scroll track with sticky HUD */}
      <main ref={trackRef} className="landing-track">
        <div className="landing-stage">
          <Chapters
            activeChapter={activeChapter}
            progress={progressState}
            chapterRefs={chapterRefs}
            onOpenRsvp={() => setRsvpOpen(true)}
            onBackToTop={scrollToTop}
          />
        </div>
      </main>

      {/* Quiet closing section after unpin */}
      <DetailsSection
        onOpenRsvp={() => setRsvpOpen(true)}
        onBackToTop={scrollToTop}
      />

      <RsvpModal open={rsvpOpen} onClose={() => setRsvpOpen(false)} />
    </div>
  )
}
