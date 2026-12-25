export interface SearchAccessInput {
  pattern: string
  language: 'latin' | 'hebrew'
  minSkip: number
  maxSkip: number
  maxResults: number
}

export interface SearchAccessIssue {
  kind: 'alphabet' | 'bounds'
  message: string
  switchTo?: 'latin' | 'hebrew'
}

const HEBREW_LETTER = /\p{Script=Hebrew}/u
const LATIN_LETTER = /[A-Za-zÀ-ÖØ-öø-ÿ]/u

export function searchAccessIssue(form: SearchAccessInput): SearchAccessIssue | null {
  if (HEBREW_LETTER.test(form.pattern) && LATIN_LETTER.test(form.pattern)) {
    return { kind: 'alphabet', message: 'El término mezcla letras hebreas y latinas. Usa un solo alfabeto.' }
  }
  if (form.language === 'hebrew' && LATIN_LETTER.test(form.pattern)) {
    return {
      kind: 'alphabet', switchTo: 'latin',
      message: 'El término usa letras latinas. Cambia el idioma de entrada a Latino o escribe el término en hebreo.',
    }
  }
  if (form.language === 'latin' && HEBREW_LETTER.test(form.pattern)) {
    return {
      kind: 'alphabet', switchTo: 'hebrew',
      message: 'El término usa letras hebreas. Cambia el idioma de entrada a Hebreo o escribe una transcripción latina.',
    }
  }
  if (!Number.isInteger(form.minSkip) || !Number.isInteger(form.maxSkip) || !Number.isInteger(form.maxResults)
    || form.minSkip < 1 || form.maxSkip < 1 || form.maxResults < 1
    || form.minSkip > 10000 || form.maxSkip > 10000 || form.maxResults > 10000) {
    return { kind: 'bounds', message: 'Los saltos y el máximo de registros deben ser números enteros entre 1 y 10.000.' }
  }
  if (form.maxSkip < form.minSkip) {
    return { kind: 'bounds', message: 'El salto máximo debe ser mayor o igual al salto mínimo.' }
  }
  return null
}

export function describeCell(row: number, column: number, character: string, names: string[], primary: boolean, secondary: boolean) {
  const marks = names.length ? 'marcas: ' + names.join(', ') : secondary ? 'secundaria' : 'sin marcas'
  const crossing = names.length > 1 || (primary && secondary)
  return `Coordenada ${row}, ${column}; letra ${character}; ${marks}${crossing ? '; cruce' : ''}`
}
