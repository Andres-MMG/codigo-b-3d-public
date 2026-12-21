import type { SearchFormData } from '../store'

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

export const videoExample = {
  pattern: 'COVID19', association: { term: 'CRIMEN' },
  url: 'https://www.youtube.com/watch?v=hmOXbWIXh0M&t=403s',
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
