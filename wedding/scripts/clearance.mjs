// Measures the distance from the camera path to the nearest triangle of the shipped GLBs.
import { readFile } from 'node:fs/promises'
import { Box3, Triangle, Vector3 } from 'three'
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { cameraState } from '../src/scene/path.js'

globalThis.self = globalThis
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
const load = async (name) => {
  const b = await readFile(new URL(`../public/models/${name}.glb`, import.meta.url))
  return (await loader.parseAsync(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength), '')).scene
}
const scenes = [await load('entrance'), await load('interior')]
const doors = ['DoorL', 'DoorR'].map((n) => scenes[0].getObjectByName(n))
if (doors.some((d) => !d)) throw new Error('Door nodes missing from entrance.glb')

function triangles(root) {
  const out = []
  root.traverse((o) => {
    if (!o.isMesh) return
    const pos = o.geometry.attributes.position, idx = o.geometry.index
    const count = idx ? idx.count : pos.count
    for (let i = 0; i < count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => new Vector3().fromBufferAttribute(pos, idx ? idx.getX(i + k) : i + k).applyMatrix4(o.matrixWorld))
      out.push({ t: new Triangle(a, b, c), box: new Box3().setFromPoints([a, b, c]), name: o.name || o.parent.name })
    }
  })
  return out
}
scenes.forEach((s) => s.updateMatrixWorld(true))
doors.forEach((d) => d.removeFromParent())
const fixed = scenes.flatMap(triangles)

let worst = { d: Infinity }
const q = new Vector3()
const STEPS = 700
for (let i = 0; i <= STEPS; i++) {
  const p = 0.35 + (0.65 * i) / STEPS
  const s = cameraState(p)
  doors[0].rotation.set(0, s.door, 0)
  doors[1].rotation.set(0, -s.door, 0)
  doors.forEach((d) => d.updateMatrixWorld(true))
  const moving = doors.flatMap(triangles)
  for (const dx of [-0.09, 0, 0.09]) { // full sway range
    const cam = s.position.clone().add(new Vector3(dx, 0, 0))
    for (const list of [fixed, moving]) for (const { t, box, name } of list) {
      if (box.distanceToPoint(cam) >= worst.d) continue
      const d = t.closestPointToPoint(cam, q).distanceTo(cam)
      if (d < worst.d) worst = { d, p, name, z: cam.z }
    }
  }
}
console.log(`triangles checked: ${fixed.length} static, plus both door leaves`)
console.log(`closest approach: ${worst.d.toFixed(2)} units at progress ${worst.p.toFixed(3)} (z=${worst.z.toFixed(1)}, ${worst.name})`)
if (worst.d < 0.5) { console.error('FAIL: camera comes closer than 0.5 units to geometry'); process.exit(1) }
console.log('PASS')
