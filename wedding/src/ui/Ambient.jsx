import { useEffect, useRef, useState } from 'react'

// Opt-in instrumental drone synthesised in the browser (no audio file needed).
function createDrone() {
  const ctx = new AudioContext()
  const out = ctx.createGain()
  out.gain.value = 0.16
  out.connect(ctx.destination)
  const strings = [196, 261.63, 261.63, 130.81] // Pa, Sa, Sa, low Sa
  let step = 0
  const pluck = () => {
    const f = strings[step++ % strings.length], t = ctx.currentTime
    const g = ctx.createGain(), lp = ctx.createBiquadFilter()
    lp.type = 'lowpass'
    lp.frequency.setValueAtTime(f * 9, t)
    lp.frequency.exponentialRampToValueAtTime(f * 2, t + 3)
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.35, t + 0.08)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 3.8)
    lp.connect(g).connect(out)
    for (const detune of [-3, 4]) {
      const o = ctx.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = f
      o.detune.value = detune
      o.connect(lp)
      o.start(t)
      o.stop(t + 4)
    }
  }
  pluck()
  const timer = setInterval(pluck, 950)
  return () => { clearInterval(timer); ctx.close() }
}

export default function Ambient() {
  const [on, setOn] = useState(false)
  const stop = useRef(null)
  useEffect(() => () => stop.current?.(), [])
  const toggle = () => {
    if (on) { stop.current?.(); stop.current = null }
    else stop.current = createDrone()
    setOn(!on)
  }
  return <button className="chip" aria-pressed={on} onClick={toggle}>{on ? 'Sound on' : 'Sound off'}</button>
}
