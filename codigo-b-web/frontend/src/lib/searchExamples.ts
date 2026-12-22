import type { SearchFormData } from '../store'
import { yearLetters } from './hebrewDate.ts'

export const INITIAL_FORM: SearchFormData = {
  pattern: '',
  language: 'hebrew',
  patternMode: 'standard',
  minSkip: 1,
  maxSkip: 10000,
  maxResults: 10000,
  direction: 'both',
  searchIn: 'pentateuch',
}

interface HistoricalExample {
  title: string
  pattern: string
  skip: number
  association?: { term: string; meaning: string }
}

export const historicalExamples: HistoricalExample[] = [
  {
    title: 'Asesinato de Isaac Rabin', pattern: 'יצחקרבין', skip: 4772,
    association: { term: 'רוצחאשרירצח', meaning: 'asesino que asesinará' },
  },
  {
    title: 'Asesinato de Kennedy', pattern: 'הנשיאקנדי', skip: 3824,
    association: { term: 'דאלאס', meaning: 'Dallas' },
  },
  {
    title: 'Ataque a Pearl Harbor', pattern: 'פרלהרבור', skip: 6158,
    association: { term: 'הוואי', meaning: 'Hawái' },
  },
  {
    title: 'Adolf Hitler', pattern: 'היטלר', skip: 3,
    association: { term: 'נאצי', meaning: 'Nazi' },
  },
  { title: 'Abraham Lincoln', pattern: 'לינקולן', skip: 131 },
]

export const videoGroups = [
  { label: 'Inicial', terms: ['CRIMEN', '5780'] },
  { label: 'Países', terms: ['EEUU', 'IRAN', 'CHINA', 'ESPAÑA', 'ITALIA', 'RUSIA'] },
  { label: 'Personajes y organismos', terms: ['OMS', 'PUTIN'] },
  { label: 'Economía', terms: ['YUAN', 'EURO', 'DOLAR'] },
  { label: 'Otras asociaciones', terms: ['ELITE', 'PLAN', 'HAMBRE', 'ARMA', 'NUEVO'] },
  { label: 'Inglés y español', terms: ['WAR', 'DIE', 'GUERRA', 'MUERTE'] },
  { label: 'Final', terms: ['CURA', 'ALIEN', 'ALIENIGENA'] },
]

export const videoTerms = videoGroups.flatMap(group => group.terms)
export const videoExample = {
  pattern: 'COVID19', association: { term: videoTerms[0] },
  url: 'https://www.youtube.com/watch?v=hmOXbWIXh0M&t=403s',
}

export function probeFor(term: string) {
  return term === '5780' ? { pattern: yearLetters(5780), language: 'hebrew' } : { pattern: term, language: 'latin' }
}

export function isVideoExample(primary: string) {
  return primary.trim().toUpperCase() === videoExample.pattern
}

export type SearchShortcut = string | HistoricalExample | typeof videoExample
export type PrimarySearch = (shortcut: SearchShortcut) => void

export function resolveShortcut(shortcut: SearchShortcut): { form: SearchFormData; associatedTerm: string } {
  const example = typeof shortcut === 'string' ? null : shortcut
  const skip = example && 'skip' in example ? example.skip : undefined
  const pattern = typeof shortcut === 'string' ? shortcut.trim() : shortcut.pattern
  return {
    form: {
      ...INITIAL_FORM, pattern, language: /[א-ת]/u.test(pattern) ? 'hebrew' : 'latin',
      minSkip: skip ?? INITIAL_FORM.minSkip,
      maxSkip: skip ?? INITIAL_FORM.maxSkip,
    },
    associatedTerm: example?.association?.term ?? '',
  }
}
