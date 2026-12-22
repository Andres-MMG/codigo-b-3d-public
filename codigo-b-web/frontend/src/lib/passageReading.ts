import { chapterStory } from './chapterGuide.ts'
import type { StackLayer, StackTerm, StackFinding } from './matrixStack'
import type { PassageLetter, PassageMark } from './passageLetters'

const books = new Map([
  ['genesis', 'Génesis'], ['exodus', 'Éxodo'], ['leviticus', 'Levítico'],
  ['numbers', 'Números'], ['deuteronomy', 'Deuteronomio'],
])

export function reading({ verse, position, letter }: PassageLetter) {
  if (!verse) return null
  const { book, chapter, verse: number } = verse
  const name = books.get(book)
  const story = chapterStory(book, chapter)
  if (!name || !story || number < 1) return null
  const eden = book === 'genesis' && chapter === 3 && number === 24
  return {
    label: name + ' ' + chapter + ':' + number,
    url: 'https://www.sefaria.org/' + book[0].toUpperCase() + book.slice(1) + '.' + chapter + '.' + number,
    scope: eden ? 'Resumen del versículo' : 'Resumen del capítulo',
    summary: eden
      ? 'Dios expulsa al ser humano del jardín del Edén. Al este del jardín, los querubines y una espada de fuego guardan el camino al árbol de la vida.'
      : story,
    // Only this letter of the verified corpus begins אדם in האדם (Gen 3:24).
    adam: eden && position === 4155 && letter === 'א',
  }
}

export function focusLetter(letters: PassageLetter[]) {
  return letters.find(item => item.terms.length) ?? letters.find(item => item.verse) ?? letters[0]
}

// Both overlays and marked findings use displayed row coordinates, including flipped layers.
// Choose a single sheet for the reader instead of loading every verse of the stack.
export function stackReading(layers: StackLayer[], terms: StackTerm[], findings: StackFinding[], selected: number | null) {
  const bySheet: PassageMark[][] = layers.map(() => [])
  for (const { term, paths } of terms) {
    for (const { sheet, cells } of paths) bySheet[sheet].push({ term, cells })
  }
  for (const { word, cells } of findings) {
    for (const [sheet, row, col] of cells) bySheet[sheet].push({ term: word, cells: [row + ':' + col] })
  }
  const sheet = selected ?? Math.max(0, bySheet.findIndex((marks, index) =>
    marks.some(mark => mark.cells.some(cell => layers[index].highlightPrimaryCells.includes(cell)))))
  return { sheet, marks: bySheet[sheet] }
}
