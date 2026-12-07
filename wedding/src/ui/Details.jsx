import { useState } from 'react'
import { wedding as w } from '../wedding.config.js'
import Text from './Text.jsx'

export function Invitation() {
  return (
    <div className="text-center">
      <p className="text-xs"><Text>{w.hosts}</Text></p>
      <p className="mt-3 font-serif text-lg leading-snug italic">{w.invitationLine}</p>
      <h2 className="mt-3 text-4xl leading-tight text-maroon">{w.groom} <span className="text-2xl text-gold-ink italic">weds</span> {w.bride}</h2>
      <div className="rule my-3" aria-hidden="true">✦</div>
      <p className="text-sm leading-7"><Text>{w.date}</Text> · <Text>{w.muhurtham}</Text><br /><Text>{w.venue.name}</Text></p>
    </div>
  )
}

export function Schedule() {
  return (
    <ol className="divide-y divide-gold/40">
      {w.ceremonies.map((c) => (
        <li key={c.name} className="py-3 first:pt-0">
          <h3 className="text-2xl text-maroon">{c.name}</h3>
          <p className="text-sm">{c.note}</p>
          <p className="mt-1 text-sm font-semibold"><Text>{c.date}</Text> · <Text>{c.time}</Text></p>
        </li>
      ))}
    </ol>
  )
}

export function Rsvp({ id = 'rsvp' }) {
  const [sent, setSent] = useState(null)
  const submit = (e) => {
    e.preventDefault()
    setSent(new FormData(e.currentTarget).get('name'))
  }
  return (
    <form onSubmit={submit} className="space-y-3 text-sm">
      <p className="border-l-2 border-gold pl-3">Preview only: replies are <strong>not sent or saved</strong> until a backend is connected.</p>
      <label className="block">Your name<input name="name" required autoComplete="name" className="field mt-1" /></label>
      <div className="grid grid-cols-2 gap-3">
        <label className="block">Will you attend?
          <select name="attending" className="field mt-1"><option>Joyfully yes</option><option>Sorry, no</option></select>
        </label>
        <label className="block">Guests<input name="guests" type="number" min="1" max="20" defaultValue="1" className="field mt-1" /></label>
      </div>
      <label className="block" htmlFor={`${id}-msg`}>Blessings (optional)</label>
      <textarea id={`${id}-msg`} name="message" rows="2" className="field" />
      <button className="btn btn-solid w-full">Check my reply</button>
      <p role="status" className="font-semibold text-maroon">
        {sent && `Thank you, ${sent}. Your reply has NOT been sent. Please confirm directly with the family.`}
      </p>
    </form>
  )
}

export function Venue() {
  return (
    <div className="space-y-2 text-sm">
      <h3 className="text-2xl text-maroon"><Text>{w.venue.name}</Text></h3>
      <p><Text>{w.venue.address}</Text></p>
      <p>Enquiries: <Text>{w.contact}</Text></p>
      {w.venue.mapsUrl
        ? <a className="btn btn-solid" href={w.venue.mapsUrl} target="_blank" rel="noreferrer">Get directions</a>
        : <p className="text-gold-ink">Directions will appear here once a map link is added.</p>}
    </div>
  )
}
