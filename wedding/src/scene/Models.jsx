import { Component, Suspense, useEffect, useMemo } from 'react'
import { useThree } from '@react-three/fiber'
import { useGLTF } from '@react-three/drei'
import { InstancedMesh } from 'three'
import { FallbackEntrance, FallbackInterior } from './Fallback.jsx'

const url = (name) => `${import.meta.env.BASE_URL}models/${name}.glb`

// Collapse repeated pillars, lamps and garlands into one draw call each.
function instance(source, shadows, maxAniso) {
  const root = source.clone(true)
  root.updateMatrixWorld(true)
  const groups = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = shadows
    const mat = o.material
    if (mat) {
      // Keep stone/plaster matte so it never reflects sky clouds like chrome; let brass/gold shine.
      const isMetal = mat.metalness > 0.5
      mat.envMapIntensity = isMetal ? 0.85 : 0.08
      if (!isMetal && mat.name !== 'wood' && mat.name !== 'leaf' && mat.roughness < 0.85) {
        mat.roughness = 0.9
      }
      for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.aoMap]) {
        if (tex && tex.anisotropy < maxAniso) {
          tex.anisotropy = maxAniso
          tex.needsUpdate = true
        }
      }
      if (mat.name === 'kolam') {
        o.castShadow = false
        mat.depthWrite = false
        mat.polygonOffset = true
        mat.polygonOffsetFactor = -2
      }
    }
    // Door leaves move, and compression can leave both sharing geometry: never batch them.
    for (let p = o; p; p = p.parent) if (p.name === 'DoorL' || p.name === 'DoorR') return
    const key = o.geometry.uuid + o.material.uuid
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(o)
  })
  for (const list of groups.values()) {
    if (list.length < 2) continue
    const mesh = new InstancedMesh(list[0].geometry, list[0].material, list.length)
    list.forEach((o, i) => { mesh.setMatrixAt(i, o.matrixWorld); o.removeFromParent() })
    mesh.castShadow = mesh.receiveShadow = shadows
    mesh.computeBoundingSphere()
    root.add(mesh)
  }
  return root
}

function Model({ name, shadows, doors, onReady }) {
  const { scene } = useGLTF(url(name), false, true)
  const gl = useThree((s) => s.gl)
  const maxAniso = useMemo(() => Math.min(8, gl.capabilities.getMaxAnisotropy()), [gl])
  const root = useMemo(() => instance(scene, shadows, maxAniso), [scene, shadows, maxAniso])
  useEffect(() => {
    if (doors) doors.current = [root.getObjectByName('DoorL'), root.getObjectByName('DoorR')]
    onReady?.()
    return () => {
      root.traverse((o) => {
        if (o.isInstancedMesh) o.dispose()
      })
    }
  }, [root, doors, onReady])
  return <primitive object={root} />
}

class AssetBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch(error) {
    console.warn('GLB failed to load; using the procedural temple.', error)
    this.props.onFail?.()
  }
  render() { return this.state.failed ? this.props.fallback : this.props.children }
}

export function Entrance({ doors, shadows, onReady }) {
  return (
    <AssetBoundary fallback={<FallbackEntrance doors={doors} onReady={onReady} />}>
      <Suspense fallback={null}>
        <Model name="entrance" doors={doors} shadows={shadows} onReady={onReady} />
      </Suspense>
    </AssetBoundary>
  )
}

export function Interior({ shadows, onReady }) {
  return (
    <AssetBoundary fallback={<FallbackInterior onReady={onReady} />}>
      <Suspense fallback={null}>
        <Model name="interior" shadows={shadows} onReady={onReady} />
      </Suspense>
    </AssetBoundary>
  )
}
