import LandingPage from './landing/LandingPage.tsx'
import StaticInvitation from './ui/StaticInvitation.jsx'

const params = new URLSearchParams(location.search)

export default function App() {
  if (params.has('static')) {
    return <StaticInvitation />
  }
  return <LandingPage />
}
