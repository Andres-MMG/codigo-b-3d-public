# Sheet audio

`SheetAudio` is a compact, local-only React control. Its complete contract is:

```ts
{ words: { term: string; letters: string }[], verse: { label: string; letters: string } | null }
```

The parent provides only letters visible in the current sheet and the selected verse slice, in display order. Word and verse controls build short cues with the browser Web Audio API after a user click; they do not fetch media, use AI, or save a recording. Playback stops when the inputs change, the component unmounts, the document hides, or any ancestor becomes hidden.

The dedicated **Escuchar Génesis 3:24** control uses the source text from [Biblical Hebrew for linguists / IBC](https://gloss.ibc.oarc.science/en/80.html). It plays one note for each written accent in U+0591–U+05AF (including a repeated sign), then a closing note for U+05C3, the end-of-verse punctuation. This is a 15-note interpretation, not a claim to preserve an ancient score. The consonantal matrix alone contains no such accent marks. **Oír letras** instead maps each visible letter in canonical order to a tone, including all 67 when this verse is complete.
