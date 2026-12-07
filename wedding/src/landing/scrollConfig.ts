export const TOTAL_FRAMES = 300
export const INITIAL_PRELOAD_COUNT = 30

// [progress 0–1, 1-based frame index]
export const FRAME_KEYFRAMES: ReadonlyArray<readonly [number, number]> = [
  [0.000, 1],
  [0.192, 40],
  [0.250, 62],
  [0.383, 100],
  [0.433, 128],
  [0.583, 172],
  [0.638, 198],
  [0.792, 236],
  [0.850, 258],
  [1.000, 300],
]

// Progress ranges [start, end] where each chapter is visible
export const CHAPTER_WINDOWS: ReadonlyArray<readonly [number, number]> = [
  [0.025, 0.192],
  [0.217, 0.392],
  [0.417, 0.592],
  [0.621, 0.800],
  [0.829, 1.000],
]

export const TRACK_HEIGHT_DESKTOP = '500vh'
export const TRACK_HEIGHT_MOBILE = '600vh'

function smoothstep(x: number): number {
  const t = Math.max(0, Math.min(1, x))
  return t * t * (3 - 2 * t)
}

/** Map scroll progress [0, 1] to a 1-based fractional frame index [1, 300]. */
export function progressToFrame(progress: number): number {
  const p = Math.max(0, Math.min(1, progress))
  const keys = FRAME_KEYFRAMES
  if (p <= keys[0][0]) return keys[0][1]
  if (p >= keys[keys.length - 1][0]) return keys[keys.length - 1][1]

  for (let i = 0; i < keys.length - 1; i++) {
    const [p0, f0] = keys[i]
    const [p1, f1] = keys[i + 1]
    if (p >= p0 && p <= p1) {
      const span = p1 - p0
      const u = span > 0 ? (p - p0) / span : 0
      return f0 + (f1 - f0) * smoothstep(u)
    }
  }
  return keys[keys.length - 1][1]
}
