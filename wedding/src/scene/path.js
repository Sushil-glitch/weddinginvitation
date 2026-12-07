// Pure scroll-progress -> camera/door state. Shared by the app and the clearance test.
import { CatmullRomCurve3, MathUtils, Vector3 } from 'three'

export const DOOR_HINGE_Z = 1.4

const curve = new CatmullRomCurve3(
  [[0, 4.2, 38], [0, 3.4, 24], [0, 2.6, 11], [0, 2.5, 3], [0, 2.5, -6], [0, 2.5, -19],
   [0, 2.5, -30], [0, 2.65, -35], [0, 3.4, -37.8], [0, 3.7, -39.6]].map((p) => new Vector3(...p)),
  false, 'centripetal',
)

// Depth table so progress can be keyed by "where the camera should be".
const SAMPLES = 600
const table = Array.from({ length: SAMPLES + 1 }, (_, i) => ({ u: i / SAMPLES, z: curve.getPointAt(i / SAMPLES).z }))
function uAtDepth(z) {
  if (z >= table[0].z) return 0
  const i = table.findIndex((s) => s.z <= z)
  if (i < 0) return 1
  const a = table[i - 1], b = table[i]
  return MathUtils.lerp(a.u, b.u, (a.z - z) / (a.z - b.z))
}

// Monotone cubic interpolation: continuous speed, never overshoots or reverses.
function monotone(keys) {
  const n = keys.length
  const d = keys.slice(1).map(([x, y], i) => (y - keys[i][1]) / (x - keys[i][0]))
  const m = keys.map((_, i) => {
    if (i === 0 || i === n - 1) return 0
    if (d[i - 1] * d[i] <= 0) return 0
    return 2 / (1 / d[i - 1] + 1 / d[i])
  })
  return (x) => {
    if (x <= keys[0][0]) return keys[0][1]
    if (x >= keys[n - 1][0]) return keys[n - 1][1]
    let i = 0
    while (x > keys[i + 1][0]) i++
    const h = keys[i + 1][0] - keys[i][0]
    const t = (x - keys[i][0]) / h, t2 = t * t, t3 = t2 * t
    return (2 * t3 - 3 * t2 + 1) * keys[i][1] + (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * keys[i + 1][1] + (t3 - t2) * h * m[i + 1]
  }
}

const progressToU = monotone(
  [[0.35, 38], [0.43, 21], [0.5, 9.5], [0.56, 1], [0.66, -12], [0.76, -26], [0.82, -33.5], [0.92, -39.6]]
    .map(([p, z]) => [p, uAtDepth(z)]),
)

const smooth = (p, a, b) => MathUtils.smootherstep(p, a, b)

export function cameraState(p, position = new Vector3(), target = new Vector3()) {
  curve.getPointAt(MathUtils.clamp(progressToU(p), 0, 1), position)
  const enter = smooth(p, 0.38, 0.55) // tilt down from the gopuram to the doorway
  const exit = smooth(p, 0.78, 0.92) // lift gently to take in the mandap
  target.set(
    0,
    MathUtils.lerp(MathUtils.lerp(10.2, 2.8, enter), 4.5, exit),
    MathUtils.lerp(MathUtils.lerp(0, position.z - 12, enter), -52, exit),
  )
  return { position, target, door: smooth(p, 0.39, 0.515) * Math.PI * 0.5, final: smooth(p, 0.79, 0.9) }
}
