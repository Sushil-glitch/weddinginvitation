import { useRef, useState } from 'react'
import { motion, useTransform } from 'motion/react'
import { wedding as w } from '../wedding.config.js'
import { Invitation, Rsvp, Schedule, Venue } from './Details.jsx'
import Text from './Text.jsx'

// Fades a block in and out by scroll progress; hidden blocks leave the tab order.
function Reveal({ progress, range, children, className = '', lift = 18 }) {
  const [a, b, c, d] = range
  const opacity = useTransform(progress, [a, b, c, d], [a === b ? 1 : 0, 1, 1, c === d ? 1 : 0])
  const y = useTransform(progress, [a, b === a ? a + 0.001 : b], [a === b ? 0 : lift, 0])
  const visibility = useTransform(opacity, (o) => (o < 0.02 ? 'hidden' : 'visible'))
  return <motion.div className={className} style={{ opacity, y, visibility }}>{children}</motion.div>
}

export function Hero({ progress }) {
  return (
    <Reveal progress={progress} range={[0, 0, 0.19, 0.31]} className="layer hero flex flex-col items-center justify-center px-8 text-center">
      <div className="frame" aria-hidden="true" />
      <p className="kicker font-serif text-lg text-gold-ink italic">Together with our families</p>
      <h1 className="mt-4 text-[clamp(2.2rem,min(13vw,13svh),8.5rem)] leading-[.92] text-maroon">
        {w.groom}
        <span className="my-1 block text-[.36em] text-gold-ink italic">weds</span>
        {w.bride}
      </h1>
      <div className="rule my-[2svh]" aria-hidden="true">✦</div>
      <p className="text-sm leading-7"><Text>{w.date}</Text><br /><Text>{w.venue.name}</Text></p>
      <p className="mt-[3svh] text-sm font-semibold text-maroon">
        Scroll to enter the temple<span className="cue block text-xl" aria-hidden="true">↓</span>
      </p>
    </Reveal>
  )
}

function Caption({ progress, range, title, children }) {
  return (
    <Reveal progress={progress} range={range} className="absolute inset-x-3 bottom-5 sm:right-auto sm:bottom-10 sm:left-10 sm:w-80">
      <div className="card px-5 py-4">
        <h2 className="text-3xl leading-tight text-maroon">{title}</h2>
        {children}
      </div>
    </Reveal>
  )
}

const TABS = { Invitation, Schedule, RSVP: Rsvp, Venue }

function FinalPanel({ progress }) {
  const [tab, setTab] = useState('Invitation')
  const refs = useRef({})
  const names = Object.keys(TABS)
  const Body = TABS[tab]
  const onKey = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (!step) return
    e.preventDefault()
    const next = names[(names.indexOf(tab) + step + names.length) % names.length]
    setTab(next)
    refs.current[next].focus()
  }
  return (
    <Reveal progress={progress} range={[0.83, 0.9, 1, 1]} className="final pointer-events-auto flex flex-col">
      <section aria-label="Wedding invitation details" className="card final-card flex min-h-0 flex-col">
        <div className="sheet-handle sm:hidden" aria-hidden="true" />
        <div role="tablist" aria-label="Details" className="grid grid-cols-4 border-b border-gold/50" onKeyDown={onKey}>
          {names.map((n) => (
            <button key={n} ref={(el) => (refs.current[n] = el)} role="tab" id={`tab-${n}`} aria-controls="tabpanel"
              aria-selected={tab === n} tabIndex={tab === n ? 0 : -1} onClick={() => setTab(n)}
              className={`min-h-11 cursor-pointer text-xs font-semibold ${tab === n ? 'bg-maroon text-ivory' : 'text-maroon'}`}>
              {n}
            </button>
          ))}
        </div>
        <div role="tabpanel" id="tabpanel" aria-labelledby={`tab-${tab}`} tabIndex={0} className="min-h-0 overflow-y-auto p-6">
          <Body />
        </div>
      </section>
    </Reveal>
  )
}

export function Journey({ progress }) {
  const ranges = [[0.54, 0.565, 0.6, 0.625], [0.63, 0.655, 0.69, 0.715], [0.72, 0.745, 0.775, 0.8]]
  return (
    <>
      <Caption progress={progress} range={[0.355, 0.385, 0.45, 0.485]} title="You are invited">
        <p className="mt-1 text-sm">The temple doors open for {w.groom} and {w.bride}.</p>
      </Caption>
      {w.ceremonies.slice(0, 3).map((c, i) => (
        <Caption key={c.name} progress={progress} range={ranges[i]} title={c.name}>
          <p className="mt-1 text-sm">{c.note}</p>
          <p className="mt-2 text-sm font-semibold"><Text>{c.date}</Text> · <Text>{c.time}</Text></p>
        </Caption>
      ))}
      <FinalPanel progress={progress} />
    </>
  )
}
