import assert from 'node:assert/strict'
import test from 'node:test'
import { historicalExamples, resolveShortcut, videoExample } from '../src/lib/searchExamples.ts'

test('video uses the full advanced Latin search, not just the first matching skip', () => {
  assert.deepEqual(resolveShortcut(videoExample), {
    form: {
      pattern: 'COVID19', language: 'latin', patternMode: 'standard', minSkip: 1, maxSkip: 10000,
      maxResults: 10000, direction: 'both', searchIn: 'pentateuch',
    },
    associatedTerm: 'CRIMEN',
  })
})

test('historical shortcuts search the exact skip in both directions and suggest the supplied term', () => {
  const expected = [
    ['Asesinato de Isaac Rabin', 'יצחקרבין', 4772, 'רוצחאשרירצח', 'asesino que asesinará'],
    ['Asesinato de Kennedy', 'הנשיאקנדי', 3824, 'דאלאס', 'Dallas'],
    ['Ataque a Pearl Harbor', 'פרלהרבור', 6158, 'הוואי', 'Hawái'],
    ['Adolf Hitler', 'היטלר', 3, 'נאצי', 'Nazi'],
    ['Abraham Lincoln', 'לינקולן', 131, '', undefined],
  ]
  assert.equal(historicalExamples.length, expected.length)
  for (const [index, example] of historicalExamples.entries()) {
    const [title, pattern, skip, term, meaning] = expected[index]
    assert.equal(example.title, title)
    assert.equal(example.association?.meaning, meaning)
    assert.deepEqual(resolveShortcut(example), {
      form: {
        pattern, language: 'hebrew', patternMode: 'standard', minSkip: skip, maxSkip: skip,
        maxResults: 10000, direction: 'both', searchIn: 'pentateuch',
      },
      associatedTerm: term,
    })
  }
})

test('free text shortcuts keep the original range, infer language and have no associated term', () => {
  for (const [pattern, language] of [['BITCOIN', 'latin'], ['בראשית', 'hebrew']]) {
    assert.deepEqual(resolveShortcut(' ' + pattern + ' '), {
      form: {
        pattern, language, patternMode: 'standard', minSkip: 1, maxSkip: 10000,
        maxResults: 10000, direction: 'both', searchIn: 'pentateuch',
      },
      associatedTerm: '',
    })
  }
})
