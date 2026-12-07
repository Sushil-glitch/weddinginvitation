import { useCallback, useEffect, useRef, useState } from 'react'
import { INITIAL_PRELOAD_COUNT, TOTAL_FRAMES } from './scrollConfig'

const frameUrl = (index: number) =>
  `${import.meta.env.BASE_URL}frames/frame-${String(index).padStart(3, '0')}.webp`

const MAX_MEMORY_BYTES = 300 * 1024 * 1024

export interface FrameSequenceState {
  ready: boolean
  preloadPercent: number
  loadedVersion: number
  getNearestFrame: (index: number) => ImageBitmap | HTMLImageElement | null
  getExactFrame: (index: number) => ImageBitmap | HTMLImageElement | null
  setPriorityFrame: (index: number) => void
}

async function decodeFrame(url: string): Promise<ImageBitmap | HTMLImageElement> {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`Failed to fetch ${url}: ${res.status}`)
  const blob = await res.blob()
  if (typeof createImageBitmap === 'function') {
    return createImageBitmap(blob)
  }
  const objUrl = URL.createObjectURL(blob)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(objUrl)
      resolve(img)
    }
    img.onerror = (err) => {
      URL.revokeObjectURL(objUrl)
      reject(err)
    }
    img.src = objUrl
  })
}

export function useFrameSequence(): FrameSequenceState {
  const framesRef = useRef<Array<ImageBitmap | HTMLImageElement | null>>(
    new Array(TOTAL_FRAMES + 1).fill(null),
  )
  const priorityRef = useRef(1)
  const [ready, setReady] = useState(false)
  const [preloadPercent, setPreloadPercent] = useState(0)
  const [loadedVersion, setLoadedVersion] = useState(0)

  useEffect(() => {
    let cancelled = false
    const lowMem =
      typeof navigator !== 'undefined' &&
      'deviceMemory' in navigator &&
      typeof (navigator as { deviceMemory?: number }).deviceMemory === 'number' &&
      (navigator as { deviceMemory?: number }).deviceMemory! <= 4

    const indices: number[] = []
    for (let i = 1; i <= TOTAL_FRAMES; i++) {
      if (!lowMem || i % 2 === 1 || i === TOTAL_FRAMES) indices.push(i)
    }

    const initialBatch = indices.slice(0, Math.min(INITIAL_PRELOAD_COUNT, indices.length))
    const pendingSet = new Set(indices.slice(initialBatch.length))
    let totalBytes = 0
    let warnedMemory = false

    const recordFrame = (idx: number, bmp: ImageBitmap | HTMLImageElement) => {
      framesRef.current[idx] = bmp
      const w = 'width' in bmp ? bmp.width : 1280
      const h = 'height' in bmp ? bmp.height : 720
      totalBytes += w * h * 4
      if (!warnedMemory && totalBytes > MAX_MEMORY_BYTES) {
        warnedMemory = true
        console.warn(
          `[useFrameSequence] Decoded frame cache exceeded 300MB (~${Math.round(totalBytes / 1048576)}MB).`,
        )
      }
    }

    const loadQueue = async (queue: number[], concurrency: number, onEach?: (done: number) => void) => {
      let cursor = 0
      let completed = 0
      const worker = async () => {
        while (!cancelled && cursor < queue.length) {
          const idx = queue[cursor++]
          if (framesRef.current[idx]) {
            completed++
            onEach?.(completed)
            continue
          }
          try {
            const bmp = await decodeFrame(frameUrl(idx))
            if (cancelled) {
              if ('close' in bmp) bmp.close()
              return
            }
            recordFrame(idx, bmp)
          } catch (err) {
            console.warn(`Frame ${idx} failed to load:`, err)
          }
          completed++
          onEach?.(completed)
        }
      }
      await Promise.all(Array.from({ length: concurrency }, worker))
    }

    const loadRemainingByProximity = async () => {
      const concurrency = lowMem ? 2 : 4
      const worker = async () => {
        while (!cancelled && pendingSet.size > 0) {
          const target = priorityRef.current
          let bestIdx = -1
          let bestDist = Infinity
          for (const candidate of pendingSet) {
            const d = Math.abs(candidate - target)
            if (d < bestDist) {
              bestDist = d
              bestIdx = candidate
            }
          }
          if (bestIdx === -1) break
          pendingSet.delete(bestIdx)
          try {
            const bmp = await decodeFrame(frameUrl(bestIdx))
            if (cancelled) {
              if ('close' in bmp) bmp.close()
              return
            }
            recordFrame(bestIdx, bmp)
            setLoadedVersion((v) => v + 1)
          } catch (err) {
            console.warn(`Frame ${bestIdx} failed to load:`, err)
          }
        }
      }
      await Promise.all(Array.from({ length: concurrency }, worker))
    }

    ;(async () => {
      await loadQueue(initialBatch, 4, (done) => {
        if (!cancelled) {
          setPreloadPercent(Math.round((done / initialBatch.length) * 100))
        }
      })
      if (cancelled) return
      setPreloadPercent(100)
      setLoadedVersion((v) => v + 1)
      setReady(true)
      await loadRemainingByProximity()
    })()

    return () => {
      cancelled = true
      for (const bmp of framesRef.current) {
        if (bmp && 'close' in bmp) bmp.close()
      }
      framesRef.current.fill(null)
    }
  }, [])

  const getExactFrame = useCallback((index: number) => {
    const clamped = Math.max(1, Math.min(TOTAL_FRAMES, index))
    return framesRef.current[clamped] ?? null
  }, [])

  const getNearestFrame = useCallback((index: number) => {
    const clamped = Math.max(1, Math.min(TOTAL_FRAMES, Math.round(index)))
    const frames = framesRef.current
    if (frames[clamped]) return frames[clamped]
    for (let offset = 1; offset < TOTAL_FRAMES; offset++) {
      if (clamped - offset >= 1 && frames[clamped - offset]) return frames[clamped - offset]
      if (clamped + offset <= TOTAL_FRAMES && frames[clamped + offset]) return frames[clamped + offset]
    }
    return null
  }, [])

  const setPriorityFrame = useCallback((index: number) => {
    priorityRef.current = Math.max(1, Math.min(TOTAL_FRAMES, Math.round(index)))
  }, [])

  return {
    ready,
    preloadPercent,
    loadedVersion,
    getNearestFrame,
    getExactFrame,
    setPriorityFrame,
  }
}
