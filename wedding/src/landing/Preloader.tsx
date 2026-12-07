import { CONTENT } from './content'

interface PreloaderProps {
  percent: number
  ready: boolean
}

export default function Preloader({ percent, ready }: PreloaderProps) {
  return (
    <div
      className={`landing-preloader ${ready ? 'is-ready' : ''}`}
      role="status"
      aria-live="polite"
      aria-hidden={ready}
    >
      <div className="landing-preloader-inner">
        <p className="landing-preloader-names">{CONTENT.names}</p>
        <div className="landing-preloader-track" aria-hidden="true">
          <div className="landing-preloader-bar" style={{ transform: `scaleX(${percent / 100})` }} />
        </div>
        <p className="landing-preloader-pct">{percent}%</p>
      </div>
    </div>
  )
}
