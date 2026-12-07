import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment } from '@react-three/drei'
import { useVelocity } from 'motion/react'
import {
  ACESFilmicToneMapping,
  AdditiveBlending,
  CanvasTexture,
  DoubleSide,
  MathUtils,
  Matrix4,
  Object3D,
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
      <Environment files={`${import.meta.env.BASE_URL}env/golden_hour_1k.hdr`} environmentIntensity={0.62} />
    </Suspense>
  )
}

function Lights({ light, shadows }) {
  const lampRefs = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    lampRefs.current.forEach((l, i) => {
      if (!l) return
      l.intensity = 24 + Math.sin(t * 5.2 + i * 1.9) * 1.3 + Math.sin(t * 11.7 + i) * 0.55
    })
  })
  return (
    <>
      {/* Warm golden-hour sky + sandstone ground fill so no shadowed face or floor is pure black. */}
      <ambientLight color="#ffebd2" intensity={0.35} />
      <hemisphereLight args={['#ffe8c6', '#a87854', 1.1]} />
      <directionalLight
        ref={light} color="#ffd9a6" intensity={2.35} castShadow={shadows}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004} shadow-normalBias={0.04}
        shadow-camera-left={-20} shadow-camera-right={20} shadow-camera-top={22} shadow-camera-bottom={-18} shadow-camera-near={1} shadow-camera-far={75}
      />
      {/* Warm entrance fill so the carved teak doors and threshold are clearly visible. */}
      <pointLight position={[0, 4.0, 2.8]} color="#ffd7a3" intensity={18} distance={16} decay={2} />
      {/* Flickering oil-lamp glow along the pillared hall and around the homam fire. */}
      {[-9, -18, -27].map((z, i) => (
        <pointLight key={z} ref={(el) => (lampRefs.current[i] = el)} position={[0, 4.2, z]} color="#ffb661" intensity={24} distance={22} decay={2} />
      ))}
      <pointLight ref={(el) => (lampRefs.current[3] = el)} position={[0, 2.1, -50.6]} color="#ffaa48" intensity={24} distance={16} decay={2} />
    </>
  )
}

const FLAME_SPOTS = [
  [-2.75, 1.62, 4.9], [2.75, 1.62, 4.9],
  [-4.6, 1.62, 8.5], [4.6, 1.62, 8.5],
  [-3.75, 1.62, -9.575], [3.75, 1.62, -9.575],
  [-3.75, 1.62, -16.475], [3.75, 1.62, -16.475],
  [-3.75, 1.62, -23.375], [3.75, 1.62, -23.375],
  [-3.75, 1.62, -30.275], [3.75, 1.62, -30.275],
  [-2.6, 1.62, -41], [2.6, 1.62, -41],
  [-4.9, 1.62, -46.5], [4.9, 1.62, -46.5],
  [-4.9, 1.62, -56], [4.9, 1.62, -56],
  [0, 1.55, -51.2], // homam fire
]

function FlameHalos({ enabled }) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas')
    c.width = c.height = 64
    const ctx = c.getContext('2d')
    const g = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
    g.addColorStop(0, 'rgba(255, 224, 150, 0.85)')
    g.addColorStop(0.35, 'rgba(255, 168, 76, 0.32)')
    g.addColorStop(1, 'rgba(255, 140, 40, 0)')
    ctx.fillStyle = g
    ctx.fillRect(0, 0, 64, 64)
    return new CanvasTexture(c)
  }, [])

  useEffect(() => () => tex.dispose(), [tex])
  if (!enabled) return null

  return (
    <group>
      {FLAME_SPOTS.map((p, i) => {
        const homam = i === FLAME_SPOTS.length - 1
        return (
          <sprite key={i} position={p} scale={homam ? [1.7, 1.7, 1] : [0.95, 0.95, 1]}>
            <spriteMaterial map={tex} blending={AdditiveBlending} depthWrite={false} transparent opacity={homam ? 0.85 : 0.65} toneMapped={false} />
          </sprite>
        )
      })}
    </group>
  )
}

function Petals({ count }) {
  const ref = useRef()
  const dummy = useMemo(() => new Object3D(), [])
  const seeds = useMemo(() => Array.from({ length: count }, (_, i) => {
    const r = (n) => Math.abs(Math.sin((i + 1) * n) * 43758.5453) % 1
    const court = i % 3 !== 0
    return { x: (r(12.9) - 0.5) * (court ? 13 : 16), y: r(78.2) * 8, z: court ? -39 - r(37.7) * 18 : 4 + r(37.7) * 18, s: 0.6 + r(4.1) * 0.7, k: r(9.3) * 6.28 }
  }), [count])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    seeds.forEach((p, i) => {
      dummy.position.set(p.x + Math.sin(t * 0.5 + p.k) * 0.35, MathUtils.euclideanModulo(p.y - t * 0.22 * p.s, 8), p.z)
      dummy.rotation.set(t * 0.6 * p.s + p.k, p.k, t * 0.4 + p.k)
      dummy.scale.setScalar(p.s)
      dummy.updateMatrix()
      ref.current.setMatrixAt(i, dummy.matrix)
    })
    ref.current.instanceMatrix.needsUpdate = true
  })
  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <circleGeometry args={[0.042, 6]} />
      <meshStandardMaterial color="#e8a43e" side={DoubleSide} roughness={0.75} />
    </instancedMesh>
  )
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
  const shadows = !lowPower
  const ready = useCallback(() => { setEntrance(true); onReady?.() }, [onReady])
  const debug = new URLSearchParams(location.search).has('debug')

  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, lowPower ? 1.25 : 1.75]}
      shadows={shadows}
      camera={{ fov: 46, near: 0.1, far: 220, position: [0, 4.2, 38] }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
        outputColorSpace: SRGBColorSpace,
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.15,
      }}
      resize={{ scroll: false, offsetSize: true }}
      style={{ pointerEvents: 'none' }}
    >
      <fog attach="fog" args={['#f0d5b8', 36, 118]} />
      <TempleEnvironment />
      <Lights light={light} shadows={shadows} />
      <FlameHalos enabled={!lowPower} />
      <CameraRig progress={progress} doors={doors} light={light} />
      <Entrance doors={doors} shadows={shadows} onReady={ready} />
      {/* The second model is requested only after the entrance is on screen. */}
      {entrance && <Interior shadows={shadows} />}
      <Petals count={lowPower ? 22 : 55} />
      <ContextGuard onLost={onLost} />
      {debug && <Debug />}
    </Canvas>
  )
}
