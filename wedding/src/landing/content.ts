export interface WeddingContent {
  names: string
  date: string
  time: string
  venue: string
  mapUrl: string
  rsvpBy: string
}

export const CONTENT: WeddingContent = {
  names: 'Abishek & Abinaya',
  date: 'Saturday, 20 February 2027',
  time: 'Muhurtham · 10:30 AM',
  venue: 'Your Venue, City',
  mapUrl: '',
  rsvpBy: '',
}

export interface ChapterCopy {
  id: number
  label: string
  eyebrow: string
  headlineLine1: string
  headlineItalic?: string
  subLines: string[]
  isDetails?: boolean
  hasRsvp?: boolean
}

export const CHAPTERS: ChapterCopy[] = [
  {
    id: 1,
    label: '01  THE INVITATION',
    eyebrow: 'TOGETHER WITH OUR FAMILIES',
    headlineLine1: CONTENT.names,
    subLines: ['invite you to celebrate their wedding'],
  },
  {
    id: 2,
    label: '02  THE BLESSING',
    eyebrow: 'WITH GRATEFUL HEARTS',
    headlineLine1: 'Some journeys',
    headlineItalic: 'feel like prayer.',
    subLines: [
      'With the blessings of our elders,',
      'we take our first steps towards forever.',
    ],
  },
  {
    id: 3,
    label: '03  THE LIGHT',
    eyebrow: 'A LITTLE LIGHT. A LIFETIME OF LOVE.',
    headlineLine1: 'Every ordinary day.',
    headlineItalic: 'With you.',
    subLines: [
      'The morning chai. The long way home.',
      'Small things that became our everything.',
    ],
  },
  {
    id: 4,
    label: '04  THE DETAILS',
    eyebrow: 'THE CELEBRATION',
    headlineLine1: 'A celebration',
    headlineItalic: 'to come home to.',
    subLines: [CONTENT.date, CONTENT.time, CONTENT.venue],
    isDetails: true,
  },
  {
    id: 5,
    label: '05  THE PROMISE',
    eyebrow: 'OUR FOREVER',
    headlineLine1: 'Our forever.',
    headlineItalic: 'Your presence.',
    subLines: [
      'Meet us where the waves arrive like blessings.',
      "It wouldn't be the same without you.",
    ],
    hasRsvp: true,
  },
]
