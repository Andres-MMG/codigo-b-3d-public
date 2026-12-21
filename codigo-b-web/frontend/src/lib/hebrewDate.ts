const numerals: [number, string][] = [
  [400, 'ת'], [300, 'ש'], [200, 'ר'], [100, 'ק'], [90, 'צ'], [80, 'פ'], [70, 'ע'],
  [60, 'ס'], [50, 'נ'], [40, 'מ'], [30, 'ל'], [20, 'כ'], [16, 'טז'], [15, 'טו'],
  [10, 'י'], [9, 'ט'], [8, 'ח'], [7, 'ז'], [6, 'ו'], [5, 'ה'], [4, 'ד'], [3, 'ג'], [2, 'ב'], [1, 'א'],
]

// The matrix contains letters only. Omit the millennium and punctuation in the search term.
export function yearLetters(year: number) {
  let remainder = year % 1000
  let letters = ''
  for (const [value, letter] of numerals) {
    while (remainder >= value) {
      letters += letter
      remainder -= value
    }
  }
  return letters
}

export function convertDate(input: string, afterSunset = false) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input) || input.startsWith('0000')) return null
  const date = new Date(input + 'T12:00:00Z')
  if (Number.isNaN(date.valueOf()) || date.toISOString().slice(0, 10) !== input) return null
  if (afterSunset) date.setUTCDate(date.getUTCDate() + 1)
  const calendar = new Intl.DateTimeFormat('es', {
    calendar: 'hebrew', timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric',
  })
  if (calendar.resolvedOptions().calendar !== 'hebrew') return null
  const parts = calendar.formatToParts(date)
  const part = (type: string) => parts.find(p => p.type === type)?.value
  const day = Number(part('day'))
  const month = part('month')
  const year = Number(part('year'))
  if (!day || !month || !year) return null
  return { day, month, year, letters: yearLetters(year) }
}
