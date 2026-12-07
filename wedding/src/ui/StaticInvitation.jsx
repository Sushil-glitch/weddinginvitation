import { wedding as w } from '../wedding.config.js'
import { Invitation, Rsvp, Schedule, Venue } from './Details.jsx'

const Section = ({ title, children }) => (
  <section className="card p-6">
    <h2 className="mb-4 text-center text-3xl text-maroon">{title}</h2>
    {children}
  </section>
)

export default function StaticInvitation({ reason, onPlay }) {
  return (
    <main className="mx-auto max-w-xl space-y-6 px-4 py-8">
      {reason && <p role="status" className="text-center text-sm">{reason}</p>}
      <img src={`${import.meta.env.BASE_URL}poster.jpg`} alt="A tiered South Indian temple gopuram with garlanded doors"
        width="1200" height="1200" className="mx-auto aspect-square w-full border border-gold object-cover" />
      <h1 className="sr-only">{w.groom} weds {w.bride}</h1>
      <div className="card p-6"><Invitation /></div>
      <Section title="Schedule"><Schedule /></Section>
      <Section title="RSVP"><Rsvp id="static-rsvp" /></Section>
      <Section title="Venue"><Venue /></Section>
      {onPlay && <div className="text-center"><button className="btn" onClick={onPlay}>View the 3D walkthrough</button></div>}
    </main>
  )
}
