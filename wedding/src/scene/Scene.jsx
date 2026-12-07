import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import { useVelocity } from 'motion/react'
import {
  ACESFilmicToneMapping,
  MathUtils,
  Matrix4,
  Quaternion,
  SRGBColorSpace,
  Vector3,
} from 'three'
import { Entrance, Interior } from './Models.jsx'
import { cameraState } from './path.js'

const UP = new Vector3(0, 1, 0)

function CameraRig({ progress, doors, light }) {
  const velocity = useVelocity(progress)
  const v = useMemo(() => ({
    pos: new Vector3(), target: new Vector3(), q: new Quaternion(), m: new Matrix4(), sway: 0, first: true,
  }), [])

  useFrame(({ camera, size }, delta) => {
    const p = progress.get()
    const s = cameraState(p, v.pos, v.target)
    const dt = Math.min(delta, 0.05)

    // Bounded lateral sway from scroll speed; never rolls the camera.
    v.sway = MathUtils.damp(v.sway, MathUtils.clamp(velocity.get() * 0.45, -0.09, 0.09), 4, dt)
    v.pos.x += v.sway * (1 - s.final)
    v.pos.y += Math.abs(v.sway) * 0.2
    camera.position.copy(v.pos)

    v.q.setFromRotationMatrix(v.m.lookAt(v.pos, v.target, UP))
    if (v.first) camera.quaternion.copy(v.q)
    else camera.quaternion.slerp(v.q, 1 - Math.exp(-12 * dt))
    v.first = false

    // Framing: wider lens on tall screens; shift the mandap clear of the final panel.
    const aspect = size.width / size.height
    const tall = aspect < 1
    const base = tall ? MathUtils.mapLinear(MathUtils.clamp(aspect, 0.45, 1), 0.45, 1, 66, 50) : 46
    camera.fov = MathUtils.lerp(base, tall ? 86 : 56, s.final)
    if (s.final > 0.001) {
      const dx = tall ? 0 : -size.width * 0.19 * s.final
      const dy = tall ? size.height * 0.18 * s.final : 0
      camera.setViewOffset(size.width, size.height, dx, dy, size.width, size.height)
    } else camera.clearViewOffset()
    camera.updateProjectionMatrix()

    const [left, right] = doors.current ?? []
    if (left) left.rotation.y = s.door
    if (right) right.rotation.y = -s.door

    const sun = light.current
    if (sun) {
      const z = MathUtils.clamp(v.pos.z - 12, -48, 2)
      sun.position.set(20, 13, z + 22)
      sun.target.position.set(0, 2.5, z)
      sun.target.updateMatrixWorld()
    }
  })
  return null
}

function TempleEnvironment() {
  return (
    <Suspense fallback={null}>
      <Environment files={`${import.meta.env.BASE_URL}env/golden_hour_1k.hdr`} environmentIntensity={0.55} />
    </Suspense>
  )
}

function Lights({ light, shadows }) {
  const lampRefs = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    lampRefs.current.forEach((l, i) => {
      if (!l) return
      l.intensity = 22 + Math.sin(t * 5.2 + i * 1.9) * 1.2 + Math.sin(t * 11.7 + i) * 0.5
    })
  })
  return (
    <>
      {/* Warm golden-hour sky + sandstone ground fill so no shadowed face or floor is pure black. */}
      <ambientLight color="#ffebd2" intensity={0.36} />
      <hemisphereLight args={['#ffe8c6', '#a87854', 1.08]} />
      <directionalLight
        ref={light} color="#ffd9a6" intensity={2.3} castShadow={shadows}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
        shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={22} shadow-camera-bottom={-18} shadow-camera-far={75}
      />
      {/* Warm entrance fill so the carved teak doors and threshold are clearly visible. */}
      <pointLight position={[0, 4.0, 2.8]} color="#ffd7a3" intensity={18} distance={16} decay={2} />
      {/* Flickering oil-lamp glow along the pillared hall and around the homam fire. */}
      {[-9, -18, -27].map((z, i) => (
        <pointLight key={z} ref={(el) => (lampRefs.current[i] = el)} position={[0, 4.2, z]} color="#ffb661" intensity={22} distance={22} decay={2} />
      ))}
      <pointLight ref={(el) => (lampRefs.current[3] = el)} position={[0, 2.1, -50.6]} color="#ffaa48" intensity={24} distance={16} decay={2} />
    </>
  )
}

function FrameBudget({ gl }) {
  const stats = useMemo(() => ({ frames: 0, slow: 0, capped: false }), [])
  useFrame((_, delta) => {
    if (stats.capped || stats.frames > 120) return
    stats.frames++
    if (delta > 0.04) stats.slow++
    if (stats.frames === 90 && stats.slow > 35 && gl.getPixelRatio() > 1) {
      gl.setPixelRatio(1)
      stats.capped = true
    }
  })
  return null
}

function AdaptiveDpr() {
  const gl = useThree((s) => s.gl)
  return <FrameBudget gl={gl} />
}

function ContextGuard({ onLost }) {
  const gl = useThree((s) => s.gl)
  useEffect(() => {
    const el = gl.domElement
    el.addEventListener('webglcontextlost', onLost)
    return () => el.removeEventListener('webglcontextlost', onLost)
  }, [gl, onLost])
  return null
}

function Debug() {
  const state = useThree()
  useEffect(() => { window.__three = state }, [state])
  return null
}

export default function Scene({ progress, small, lowPower = small, onReady, onLost }) {
  const doors = useRef(null)
  const light = useRef(null)
  const [entrance, setEntrance] = useState(false)
  const [hidden, setHidden] = useState(() => (typeof document !== 'undefined' ? document.hidden : false))
  const shadows = !lowPower
  const ready = useCallback(() => { setEntrance(true); onReady?.() }, [onReady])
  const debug = new URLSearchParams(location.search).has('debug')

  useEffect(() => {
    const onVis = () => setHidden(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  return (
    <Canvas
      aria-hidden="true"
      frameloop={hidden ? 'never' : 'always'}
      dpr={[1, lowPower ? 1.25 : 1.5]}
      shadows={shadows}
      camera={{ fov: 46, near: 0.1, far: 220, position: [0, 4.2, 38] }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
        outputColorSpace: SRGBColorSpace,
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.12,
      }}
      resize={{ scroll: false, offsetSize: true }}
      style={{ pointerEvents: 'none' }}
    >
      <fog attach="fog" args={['#f0d5b8', 38, 122]} />
      <TempleEnvironment />
      <Lights light={light} shadows={shadows} />
      <CameraRig progress={progress} doors={doors} light={light} />
      <Entrance doors={doors} shadows={shadows} onReady={ready} />
      {/* The second model is requested only after the entrance is on screen. */}
      {entrance && <Interior shadows={shadows} />}
      <AdaptiveDpr />
      <ContextGuard onLost={onLost} />
      {debug && <Debug />}
    </Canvas>
  )
}
