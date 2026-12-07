import { Component, Suspense, useEffect, useMemo } from 'react'
import { useGLTF } from '@react-three/drei'
import { InstancedMesh } from 'three'
import { FallbackEntrance, FallbackInterior } from './Fallback.jsx'

const url = (name) => `${import.meta.env.BASE_URL}models/${name}.glb`

// Collapse repeated pillars, lamps and garlands into one draw call each.
function instance(source, shadows) {
  const root = source.clone(true)
  root.updateMatrixWorld(true)
  const groups = new Map()
  root.traverse((o) => {
    if (!o.isMesh) return
    o.castShadow = o.receiveShadow = shadows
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
  const root = useMemo(() => instance(scene, shadows), [scene, shadows])
  useEffect(() => {
    if (doors) doors.current = [root.getObjectByName('DoorL'), root.getObjectByName('DoorR')]
    onReady?.()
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
