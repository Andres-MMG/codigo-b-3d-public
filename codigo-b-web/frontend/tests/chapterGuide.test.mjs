import assert from 'node:assert/strict'
import test from 'node:test'
import { chapterStory } from '../src/lib/chapterGuide.ts'

const chapterTotals = {
  genesis: 50,
  exodus: 40,
  leviticus: 27,
  numbers: 36,
  deuteronomy: 34,
}

test('provides one concise Spanish editorial summary for every Torah chapter', () => {
  for (const [book, total] of Object.entries(chapterTotals)) {
    for (let chapter = 1; chapter <= total; chapter += 1) {
      const story = chapterStory(book, chapter)
      assert.equal(typeof story, 'string', `${book} ${chapter} should have a summary`)
      assert.ok(story.length > 24, `${book} ${chapter} should be meaningful`)
      assert.match(story, /[.!?]$/u, `${book} ${chapter} should be one sentence`)
    }
  }
})

test('keeps the Genesis 3:24 context explicit and rejects invalid reader references', () => {
  assert.doesNotMatch(chapterStory('genesis', 1), /s[eé]ptimo/ui)
  assert.match(chapterStory('genesis', 3), /expulsi[oó]n.*Ed[eé]n|Ed[eé]n.*expulsi[oó]n/ui)
  assert.match(chapterStory('leviticus', 5), /restituci[oó]n/ui)
  assert.match(chapterStory('numbers', 16), /Cor[eé]/ui)
  assert.match(chapterStory('numbers', 17), /varas/ui)
  assert.match(chapterStory('deuteronomy', 28), /bendiciones.*maldiciones/ui)
  assert.match(chapterStory('deuteronomy', 29), /pacto en Moab/ui)
  assert.equal(chapterStory('Genesis', 3), null)
  assert.equal(chapterStory('genesis', 0), null)
  assert.equal(chapterStory('genesis', 51), null)
  assert.equal(chapterStory('exodus', 41), null)
  assert.equal(chapterStory('leviticus', 28), null)
  assert.equal(chapterStory('numbers', 37), null)
  assert.equal(chapterStory('deuteronomy', 35), null)
  assert.equal(chapterStory('joshua', 1), null)
})

test('pins chapter-boundary corrections across narrative and legal sequences', () => {
  const cases = [
    ['genesis', 11, /personas.*dispers/i],
    ['genesis', 44, /Judá.*ofrece/i],
    ['genesis', 46, /José.*Jacob|Jacob.*José/i],
    ['genesis', 47, /Faraón/i],
    ['genesis', 49, /muere/i],
    ['genesis', 50, /sepultar/i],
    ['exodus', 4, /señales.*Egipto|Egipto.*señales/i],
    ['exodus', 5, /ladrillos/i],
    ['exodus', 6, /promesa|liberación/i],
    ['exodus', 9, /ganado/i],
    ['exodus', 14, /persigue|persecución/i],
    ['exodus', 22, /vulnerables/i],
    ['exodus', 23, /justicia.*fiestas|fiestas.*justicia/i],
    ['exodus', 24, /alianza/i],
    ['exodus', 25, /arca/i],
    ['exodus', 26, /cortinas/i],
    ['exodus', 27, /altar.*atrio|atrio.*altar/i],
    ['exodus', 28, /vestiduras/i],
    ['exodus', 29, /consagra/i],
    ['exodus', 30, /incienso.*censo|censo.*incienso/i],
    ['exodus', 31, /artesanos.*sábado|sábado.*artesanos/i],
    ['exodus', 32, /becerro/i],
    ['exodus', 37, /incienso/i],
    ['exodus', 38, /atrio/i],
    ['leviticus', 7, /culpa.*bienestar|bienestar.*culpa/i],
    ['leviticus', 8, /consagra/i],
    ['leviticus', 9, /inaugura/i],
    ['leviticus', 10, /Nadab.*Abiú/i],
    ['leviticus', 11, /animales/i],
    ['leviticus', 12, /parto/i],
    ['leviticus', 13, /piel.*vestimenta|vestimenta.*piel/i],
    ['leviticus', 14, /limpieza.*casas|casas.*limpieza/i],
    ['leviticus', 15, /emisiones/i],
    ['leviticus', 16, /expiación/i],
    ['leviticus', 17, /sangre/i],
    ['leviticus', 18, /sexuales/i],
    ['leviticus', 19, /prójimo/i],
    ['leviticus', 20, /penas/i],
    ['leviticus', 21, /sacerdotes/i],
    ['leviticus', 22, /ofrendas/i],
    ['leviticus', 23, /fiestas/i],
    ['leviticus', 24, /panes.*blasfemia|blasfemia.*panes/i],
    ['leviticus', 25, /jubileo/i],
    ['leviticus', 26, /bendiciones.*maldiciones|maldiciones.*bendiciones/i],
    ['leviticus', 27, /votos.*diezmos|diezmos.*votos/i],
    ['numbers', 15, /ofrendas.*sábado|sábado.*ofrendas/i],
    ['deuteronomy', 2, /Sijón/i],
    ['deuteronomy', 3, /Og.*Moisés|Moisés.*Og/i],
    ['deuteronomy', 4, /Horeb/i],
    ['deuteronomy', 5, /Decálogo/i],
    ['deuteronomy', 6, /amar/i],
    ['deuteronomy', 7, /siete naciones/i],
    ['deuteronomy', 8, /maná/i],
    ['deuteronomy', 9, /becerro/i],
    ['deuteronomy', 10, /tablas.*extranjero|extranjero.*tablas/i],
    ['deuteronomy', 11, /lluvia.*elección|elección.*lluvia/i],
    ['deuteronomy', 12, /culto/i],
    ['deuteronomy', 13, /falsos profetas/i],
    ['deuteronomy', 14, /animales.*diezmos|diezmos.*animales/i],
    ['deuteronomy', 15, /deudas/i],
    ['deuteronomy', 16, /fiestas.*jueces|jueces.*fiestas/i],
    ['deuteronomy', 17, /monarquía/i],
    ['deuteronomy', 18, /profetas/i],
    ['deuteronomy', 19, /refugio.*testigos|testigos.*refugio/i],
    ['deuteronomy', 20, /guerra/i],
    ['deuteronomy', 21, /homicidio/i],
    ['deuteronomy', 22, /techo/i],
    ['deuteronomy', 23, /asamblea.*campamento|campamento.*asamblea/i],
    ['deuteronomy', 24, /divorcio.*préstamos|préstamos.*divorcio/i],
  ]

  for (const [book, chapter, expected] of cases) {
    assert.match(chapterStory(book, chapter), expected, `${book} ${chapter}`)
  }
})
