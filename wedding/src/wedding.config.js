// All wedding details live here. Anything in [square brackets] is a placeholder
// and is shown highlighted on the page until you replace it.
export const wedding = {
  groom: 'Abishek',
  bride: 'Abinaya',
  date: '[Wedding date]',
  muhurtham: '[Muhurtham time]',
  venue: {
    name: '[Venue name]',
    address: '[Venue address]',
    mapsUrl: '', // e.g. a Google Maps share link. Leave empty until confirmed.
  },
  contact: '[Family contact for enquiries]',
  invitationLine:
    'With the blessings of our elders, we warmly invite you and your family to grace our wedding and bless the couple.',
  hosts: '[Names of the inviting families]',
  // Shown one at a time while walking the corridor, and listed in the schedule.
  // Ceremony names are common South Indian examples: edit to match your plans.
  ceremonies: [
    { name: 'Nichayathartham', note: 'The engagement, when the two families exchange their promise.', date: '[Date]', time: '[Time]' },
    { name: 'Reception', note: 'An evening of greetings, music and dinner.', date: '[Date]', time: '[Time]' },
    { name: 'Muhurtham', note: 'The sacred hour when the thaali is tied.', date: '[Date]', time: '[Time]' },
  ],
}
