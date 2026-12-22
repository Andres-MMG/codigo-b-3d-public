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

// Descriptive counts from the documented run, never a substitute for a new search.
function research(category: string, pattern: string, term: string, maxSkip: number,
  sheets: number, presence: number, sheet: number, crossings: number[], note: string) {
  return { category, pattern, association: { term }, maxSkip, sheets, presence, sheet, crossings, note }
}

export const researchExamples = [
  research('Archivo', 'ALIEN', 'MARTE', 25, 30, 3, 1, [1], 'Génesis 3:24 · letra 4.155'),
  research('Archivo', 'ALIEN', 'MARTA', 25, 30, 3, 1, [1], 'Control: MARTE y MARTA producen el mismo patrón'),
  research('Archivo', 'VATICANO', 'PAPA', 10000, 2, 1, 2, [], 'En la misma hoja, sin compartir letras'),
  research('Archivo', 'FUTURO', 'HUMANO', 2000, 60, 1, 35, [], 'Una aparición en la hoja 35'),
  research('Egipto', 'EGIPTO', 'NILO', 500, 2, 2, 1, [], 'Las dos hojas contienen NILO'),
  research('Egipto', 'FARAON', 'MAR', 500, 15, 15, 5, [5], 'Contraste con el relato de Éxodo 14'),
  research('Egipto', 'PIRAMIDE', 'NILO', 10000, 1, 1, 1, [], 'Asociación geográfica'),
  research('Cosmos', 'ALIEN', 'NAVE', 25, 30, 29, 7, [7, 14, 18, 28], 'Cuatro hojas con cruce'),
  research('Cosmos', 'ESFERA', 'ORBE', 1000, 3, 3, 2, [2], 'La forma plural ESFERAS no dio hojas hasta 10.000'),
  research('Cosmos', 'GALAXIA', 'SOL', 10000, 1, 1, 1, [1], 'LUNA aparece sin cruzar'),
  research('Cosmos', 'COSMOS', 'SOL', 1000, 1, 1, 1, [1], 'ORION no apareció'),
  research('Guerras', 'GUERRA', 'PAZ', 1000, 12, 12, 9, [9], 'Comparar con la pareja en hebreo'),
  research('Guerras', 'GUERRA', 'ARMA', 1000, 12, 12, 1, [1, 7, 8], 'ESPADA no apareció'),
  research('Guerras', 'מלחמה', 'שלום', 1, 36, 36, 24, [24], 'Hebreo · guerra y paz'),
  research('Tiempo', 'TIEMPO', 'VIAJE', 1000, 44, 8, 4, [4, 7], 'Dos cruces; VIAJES con TIEMPO no dio coincidencias'),
  research('Tiempo', 'FUTURO', 'VIAJE', 2000, 60, 9, 5, [], 'Nueve hojas, ningún cruce'),
  research('Portales', 'PORTAL', 'LUZ', 1000, 15, 15, 6, [6], 'PUERTA aparece en otra hoja, sin cruce'),
  research('Portales', 'שערהשמים', 'סלם', 1, 1, 1, 1, [], 'Hebreo · puerta del cielo y escalera, Génesis 28'),
  research('Metafísica', 'MENTE', 'ALMA', 25, 11, 11, 1, [], 'METAFISICA no dio hojas hasta 10.000'),
  research('Metafísica', 'נפשחיה', 'חיים', 1, 8, 6, 1, [1], 'Hebreo · ser viviente y vida'),
  research('Metafísica', 'רוחאלהים', 'מים', 1, 5, 5, 5, [5], 'Hebreo · espíritu de Dios y aguas'),
]

export type SearchShortcut = string | HistoricalExample | typeof videoExample | typeof researchExamples[number]
export type PrimarySearch = (shortcut: SearchShortcut) => void

export function resolveShortcut(shortcut: SearchShortcut): { form: SearchFormData; associatedTerm: string } {
  const example = typeof shortcut === 'string' ? null : shortcut
  const skip = example && 'skip' in example ? example.skip : undefined
  const pattern = typeof shortcut === 'string' ? shortcut.trim() : shortcut.pattern
  return {
    form: {
      ...INITIAL_FORM, pattern, language: /[א-ת]/u.test(pattern) ? 'hebrew' : 'latin',
      minSkip: skip ?? INITIAL_FORM.minSkip,
      maxSkip: example && 'maxSkip' in example ? example.maxSkip : skip ?? INITIAL_FORM.maxSkip,
    },
    associatedTerm: example?.association?.term ?? '',
  }
}
