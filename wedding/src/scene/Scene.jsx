import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { Environment, Lightformer } from '@react-three/drei'
import { useVelocity } from 'motion/react'
import { ACESFilmicToneMapping, DoubleSide, MathUtils, Matrix4, Object3D, Quaternion, Vector3 } from 'three'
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
      sun.position.set(14, 28, z + 22)
      sun.target.position.set(0, 3, z)
      sun.target.updateMatrixWorld()
    }
  })
  return null
}

function TempleEnvironment() {
  return (
    <Environment resolution={256} frames={1} environmentIntensity={0.65}>
      {/* Warm late-afternoon South Indian sky dome */}
      <Lightformer form="rect" intensity={1.5} color="#fff2da" scale={[40, 40, 1]} position={[0, 18, 0]} rotation={[Math.PI / 2, 0, 0]} />
      {/* Golden sun key disc for brass, gold and bevel highlights */}
      <Lightformer form="circle" intensity={3.8} color="#ffdfad" scale={10} position={[14, 20, 18]} target={[0, 2, 0]} />
      {/* Warm horizon bounce */}
      <Lightformer form="rect" intensity={0.9} color="#ebd0ab" scale={[50, 12, 1]} position={[0, 4, -30]} />
      {/* Sandstone / terracotta ground bounce */}
      <Lightformer form="rect" intensity={0.85} color="#8a5a3a" scale={[50, 50, 1]} position={[0, -6, 0]} rotation={[-Math.PI / 2, 0, 0]} />
    </Environment>
  )
}

function Lights({ light, shadows }) {
  const lampRefs = useRef([])
  useFrame(({ clock }) => {
    const t = clock.elapsedTime
    lampRefs.current.forEach((l, i) => {
      if (!l) return
      const base = i === 2 ? 18 : 16
      l.intensity = base + Math.sin(t * 5.2 + i * 1.9) * 1.1 + Math.sin(t * 11.3 + i) * 0.45
    })
  })
  return (
    <>
      <hemisphereLight args={['#fff2dc', '#8a5f42', 0.72]} />
      <directionalLight
        ref={light} color="#ffe0b2" intensity={2.35} castShadow={shadows}
        shadow-mapSize={[2048, 2048]} shadow-bias={-0.0003} shadow-normalBias={0.03}
        shadow-camera-left={-26} shadow-camera-right={26} shadow-camera-top={28} shadow-camera-bottom={-22} shadow-camera-far={90}
      />
      {/* Warm oil-lamp glow inside the corridor and around the mandap / homa kundam. */}
      {[-9, -23].map((z, i) => (
        <pointLight key={z} ref={(el) => (lampRefs.current[i] = el)} position={[0, 4.4, z]} color="#ffb866" intensity={16} distance={18} decay={2} />
      ))}
      <pointLight ref={(el) => (lampRefs.current[2] = el)} position={[0, 2.2, -50.6]} color="#ffab4e" intensity={18} distance={15} decay={2} />
    </>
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
      <circleGeometry args={[0.06, 6]} />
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

export default function Scene({ progress, small, onReady, onLost }) {
  const doors = useRef(null)
  const light = useRef(null)
  const [entrance, setEntrance] = useState(false)
  const shadows = !small
  const ready = useCallback(() => { setEntrance(true); onReady?.() }, [onReady])
  const debug = new URLSearchParams(location.search).has('debug')

  return (
    <Canvas
      aria-hidden="true"
      dpr={[1, small ? 1.4 : 1.75]}
      shadows={shadows}
      camera={{ fov: 46, near: 0.1, far: 220, position: [0, 4.2, 38] }}
      gl={{
        alpha: true,
        antialias: true,
        powerPreference: 'high-performance',
        toneMapping: ACESFilmicToneMapping,
        toneMappingExposure: 1.02,
      }}
      resize={{ scroll: false, offsetSize: true }}
      style={{ pointerEvents: 'none' }}
    >
      <fog attach="fog" args={['#ead2b0', 42, 120]} />
      <TempleEnvironment />
      <Lights light={light} shadows={shadows} />
      <CameraRig progress={progress} doors={doors} light={light} />
      <Entrance doors={doors} shadows={shadows} onReady={ready} />
      {/* The second model is requested only after the entrance is on screen. */}
      {entrance && <Interior shadows={shadows} />}
      <Petals count={small ? 45 : 130} />
      <ContextGuard onLost={onLost} />
      {debug && <Debug />}
    </Canvas>
  )
}
