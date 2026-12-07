import { useEffect, useRef } from 'react'
import { TOTAL_FRAMES, progressToFrame } from './scrollConfig'
import type { FrameSequenceState } from './useFrameSequence'

interface FrameCanvasProps {
  progressRef: React.MutableRefObject<number>
  sequence: FrameSequenceState
  reducedMotion: boolean
  active: boolean
}

function drawCoverFrame(
  ctx: CanvasRenderingContext2D,
  img: ImageBitmap | HTMLImageElement,
  cw: number,
  ch: number,
  panPx: number,
  zoom: number,
  alpha: number,
) {
  const sw0 = 'width' in img ? img.width : 1280
  const sh0 = 'height' in img ? img.height : 720
  const canvasAspect = cw / ch
  const srcAspect = sw0 / sh0

  let sx = 0
  let sy = 0
  let sw = sw0
  let sh = sh0

  if (canvasAspect < srcAspect) {
    // Portrait / narrower viewport: center-crop horizontally
    sw = sh0 * canvasAspect
    sx = (sw0 - sw) * 0.5
  } else {
    // Wider viewport: center-crop vertically
    sh = sw0 / canvasAspect
    sy = (sh0 - sh) * 0.5
  }

  // Apply slow zoom (1.0 -> 1.04) and horizontal parallax pan
  const dw = cw * zoom
  const dh = ch * zoom
  const dx = (cw - dw) * 0.5 + panPx
  const dy = (ch - dh) * 0.5

  ctx.globalAlpha = alpha
  ctx.drawImage(img, sx, sy, sw, sh, dx, dy, dw, dh)
}

export default function FrameCanvas({
  progressRef,
  sequence,
  reducedMotion,
  active,
}: FrameCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1, dirty: true })
  const animRef = useRef({
    displayedFrame: 1,
    lastDrawnFrame: -1,
    lastDrawnProgress: -1,
    lastVersion: -1,
  })
  const seqRef = useRef(sequence)
  seqRef.current = sequence

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    const updateSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const w = Math.max(1, Math.round(window.innerWidth * dpr))
      const h = Math.max(1, Math.round(window.innerHeight * dpr))
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w
        canvas.height = h
      }
      sizeRef.current = { w, h, dpr, dirty: true }
    }

    updateSize()
    let timer: number | undefined
    const onResize = () => {
      window.clearTimeout(timer)
      timer = window.setTimeout(updateSize, 120)
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])

  useEffect(() => {
    if (!active) return
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d', { alpha: false })
    if (!ctx) return

    let rafId = 0
    let hidden = document.hidden

    const render = () => {
      if (hidden) {
        rafId = 0
        return
      }
      const p = progressRef.current
      const targetFrame = progressToFrame(p)
      seqRef.current.setPriorityFrame(targetFrame)

      const state = animRef.current
      if (reducedMotion) {
        state.displayedFrame = targetFrame
      } else {
        const diff = targetFrame - state.displayedFrame
        state.displayedFrame =
          Math.abs(diff) < 0.01 ? targetFrame : state.displayedFrame + diff * 0.12
      }

      const ver = seqRef.current.loadedVersion
      const needsDraw =
        sizeRef.current.dirty ||
        Math.abs(state.displayedFrame - state.lastDrawnFrame) > 0.002 ||
        Math.abs(p - state.lastDrawnProgress) > 0.0002 ||
        ver !== state.lastVersion

      if (needsDraw) {
        const { w, h, dpr } = sizeRef.current
        const f = Math.max(1, Math.min(TOTAL_FRAMES, state.displayedFrame))
        const f0 = Math.floor(f)
        const f1 = Math.min(TOTAL_FRAMES, f0 + 1)
        const frac = f - f0

        const img0 = seqRef.current.getExactFrame(f0) ?? seqRef.current.getNearestFrame(f0)
        const img1 = seqRef.current.getExactFrame(f1)

        if (img0) {
          ctx.imageSmoothingEnabled = true
          ctx.imageSmoothingQuality = 'high'
          ctx.globalAlpha = 1
          ctx.fillStyle = '#080A12'
          ctx.fillRect(0, 0, w, h)

          const panPx = reducedMotion ? 0 : (0.5 - p) * 60 * dpr // ±30px pan across full scroll
          const zoom = reducedMotion ? 1 : 1 + p * 0.04 // 1.0 to 1.04

          drawCoverFrame(ctx, img0, w, h, panPx, zoom, 1)
          if (img1 && frac > 0.005 && f1 !== f0) {
            drawCoverFrame(ctx, img1, w, h, panPx, zoom, frac)
          }
          ctx.globalAlpha = 1

          state.lastDrawnFrame = state.displayedFrame
          state.lastDrawnProgress = p
          state.lastVersion = ver
          sizeRef.current.dirty = false
        }
      }

      rafId = window.requestAnimationFrame(render)
    }

    const onVisibility = () => {
      hidden = document.hidden
      if (!hidden && !rafId) {
        sizeRef.current.dirty = true
        rafId = window.requestAnimationFrame(render)
      }
    }

    document.addEventListener('visibilitychange', onVisibility)
    rafId = window.requestAnimationFrame(render)

    return () => {
      document.removeEventListener('visibilitychange', onVisibility)
      if (rafId) window.cancelAnimationFrame(rafId)
    }
  }, [active, progressRef, reducedMotion])

  return (
    <>
      <canvas ref={canvasRef} className="landing-canvas" aria-hidden="true" />
      <p className="sr-only">
        A scroll-driven temple journey moving from the gopuram entrance through the pillared hall and courtyard to the sea arch.
      </p>
    </>
  )
}
