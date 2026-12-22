export interface ScoreNote {
  mark?: string
  hz: number
  seconds: number
  waveform: OscillatorType
}

export const GENESIS_3_24_SOURCE = 'https://gloss.ibc.oarc.science/en/80.html'

// Westminster Leningrad Codex text as displayed by the linked IBC gloss.
export const GENESIS_3_24_HEBREW = 'וַיְגָ֖רֶשׁ אֶת־הָֽאָדָ֑ם וַיַּשְׁכֵּן֩ מִקֶּ֨דֶם לְגַן־עֵ֜דֶן אֶת־הַכְּרֻבִ֗ים וְאֵ֨ת לַ֤הַט הַחֶ֙רֶב֙ הַמִּתְהַפֶּ֔כֶת לִשְׁמֹ֕ר אֶת־דֶּ֖רֶךְ עֵ֥ץ הַֽחַיִּֽים׃'

// Include the end-of-verse punctuation as a closing note, not as an accent.
const SCORE_SIGNS = /[\u0591-\u05af\u05c3]/gu
const MOTIF: Readonly<Record<string, readonly [number, number]>> = {
  '֖': [0, 0.2], '֑': [-3, 0.42], '֩': [5, 0.19], '֨': [3, 0.16],
  '֜': [7, 0.24], '֗': [4, 0.2], '֤': [1, 0.17], '֙': [2, 0.14],
  '֔': [-1, 0.25], '֕': [-2, 0.22], '֥': [-5, 0.2], '׃': [-7, 0.55],
}

function semitone(base: number, degree: number): number {
  return Number((base * 2 ** (degree / 12)).toFixed(3))
}

export function extractScoreSigns(text: string): string[] {
  return text.match(SCORE_SIGNS) ?? []
}

/**
 * An original short motif system keyed to the mark order in Genesis 3:24.
 * It is an interpretation for study, not a reconstruction of an ancient score.
 */
export function createGenesis324Score(): ScoreNote[] {
  return extractScoreSigns(GENESIS_3_24_HEBREW).map((mark, index) => {
    const [degree, seconds] = MOTIF[mark] ?? [0, 0.15]
    return {
      mark,
      hz: semitone(196, degree + (index === 0 ? 0 : 12)),
      seconds,
      waveform: index % 3 === 0 ? 'triangle' : 'sine',
    }
  })
}

/** A compact cue for a visible word; letters drive pitch without language assumptions. */
export function makeWordScore(letters: string): ScoreNote[] {
  return Array.from(letters).filter(letter => /\S/u.test(letter)).map((letter, index) => ({
    hz: semitone(220, (letter.codePointAt(0) ?? 0) % 9 + (index % 6) * 2),
    seconds: 0.13 + (index % 2) * 0.02,
    waveform: 'sine',
  }))
}

/** Verse playback is lower and slower than the word cue, so the controls are audibly distinct. */
export function makeVerseScore(letters: string): ScoreNote[] {
  return Array.from(letters).filter(letter => /\S/u.test(letter)).map((letter, index) => ({
    hz: semitone(146.832, (letter.codePointAt(0) ?? 0) % 12 + (index % 4) * 2),
    seconds: 0.1 + (index % 3) * 0.025,
    waveform: 'triangle',
  }))
}
