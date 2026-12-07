import { Component, Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react'
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from 'motion/react'
import Ambient from './ui/Ambient.jsx'
import { Hero, Journey } from './ui/Overlays.jsx'
import StaticInvitation from './ui/StaticInvitation.jsx'

const Scene = lazy(() => import('./scene/Scene.jsx'))
const params = new URLSearchParams(location.search)

function hasWebGL() {
  if (params.has('nowebgl')) return false
  try {
    const gl = document.createElement('canvas').getContext('webgl2')
    gl?.getExtension('WEBGL_lose_context')?.loseContext()
    return !!gl
  } catch { return false }
}
const webgl = hasWebGL()

class SceneBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onFail() }
  render() { return this.state.failed ? null : this.props.children }
}

function Walkthrough({ onStatic, onFail }) {
  const track = useRef(null)
  const [ready, setReady] = useState(false)
  const [small] = useState(() => matchMedia('(max-width: 768px), (pointer: coarse)').matches)
  const [lowPower] = useState(() =>
    small ||
    (typeof navigator !== 'undefined' &&
      ((navigator.hardwareConcurrency && navigator.hardwareConcurrency <= 4) ||
        (navigator.deviceMemory && navigator.deviceMemory <= 4))),
  )
  const { scrollYProgress } = useScroll({ target: track, offset: ['start start', 'end end'] })
  const progress = useSpring(scrollYProgress, { stiffness: 90, damping: 24, mass: 0.6, restDelta: 0.0001 })

  const rise = useTransform(progress, [0.15, 0.35], ['92%', '0%'])
  const sky = useTransform(progress, [0.17, 0.35], [0, 1])
  const bar = useTransform(progress, [0, 1], [0, 1])
  const onReady = useCallback(() => setReady(true), [])
  const skip = () => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })

  // A reload part-way down should not replay the whole journey through the spring.
  useEffect(() => { progress.jump(scrollYProgress.get()) }, [progress, scrollYProgress])

  return (
    <main ref={track} className="journey">
      <div className="stage">
        <motion.div className="layer sky" style={{ opacity: sky }} />
        <Hero progress={progress} />
        <motion.div className="layer" style={{ y: rise }}>
          <SceneBoundary onFail={onFail}>
            <Suspense fallback={null}>
              <Scene progress={progress} small={small} lowPower={lowPower} onReady={onReady} onLost={onFail} />
            </Suspense>
          </SceneBoundary>
        </motion.div>
        <Journey progress={progress} />
        <nav aria-label="Viewing options" className="views">
          <button className="chip" onClick={skip}>Skip to invitation</button>
          <button className="chip" onClick={onStatic}>Static view</button>
          <Ambient />
        </nav>
        {!ready && <p role="status" className="chip absolute top-20 left-1/2 flex -translate-x-1/2 items-center whitespace-nowrap">Preparing the temple…</p>}
        <motion.div aria-hidden="true" className="absolute inset-x-0 top-0 h-[3px] origin-left bg-gold" style={{ scaleX: bar }} />
      </div>
    </main>
  )
}

export default function App() {
  const reduced = useReducedMotion()
  const [choice, setChoice] = useState(params.has('static') ? 'static' : null)
  const [failed, setFailed] = useState(false)
  const onFail = useCallback(() => setFailed(true), [])
  const go = (next) => { window.scrollTo(0, 0); setChoice(next) }

  if (!webgl || failed) return <StaticInvitation reason="The 3D view is not available on this device, so here is the full invitation." />
  if (choice === 'static' || (reduced && choice !== '3d')) {
    return <StaticInvitation reason={reduced && !choice ? 'Showing a still invitation because reduced motion is turned on.' : null} onPlay={() => go('3d')} />
  }
  return <Walkthrough onStatic={() => go('static')} onFail={onFail} />
}
