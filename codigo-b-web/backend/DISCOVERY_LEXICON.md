# Discovery lexicon

`app.services.discovery_lexicon.load_translations(root)` produces an in-memory
`dict[str, str]` for offline discovery. Keys are Hebrew words normalized with
`normalize_hebrew`, so final forms use the reader-compatible medial form.

## Sources and limits

The loader reads only the allowlisted `LEXICO_A`–`LEXICO_Z` documents through
`resources.load_document`. Legacy Wehad glyph carriers preserve CP1252 bytes;
the loader decodes those bytes as CP1255 and reverses visual right-to-left
order before normalization. The source documents are verified by hash and are
never copied to code, tests, or generated files.

The local lexicon is a translation aid, not a complete dictionary or a claim
about word sense. Its Spanish labels can be broad and multiple labels can map
to the same Hebrew form. `discovery_glossary.py` adds a small reviewed set of
common biblical names and discovery terms when the legacy source has no entry.
Missing keys must remain visibly untranslated; callers must not infer that a
search term is invalid from this dictionary alone.

## Additional Spanish readings

The public source edition includes the built-in glossary only. The optional
supplements and original data are not distributed. Translation counts below
are reference results for the full local installation.

The four UTF-8 `gloss_*.tsv` supplements add 3,495 original Spanish reading
aids keyed by normalized Hebrew, regardless of the query. They do not change
the set of paths. They are not a scholarly edition: unpointed consonants can
represent several senses. Names, inflections and contextual interpretations
should be checked against the verse before drawing conclusions.

Deuteronomy's visual reader sometimes uses a grave accent where the canonical
text has aleph. The historical tokenizer split those tokens. Preserve the old
path and mark it as a fragment if it never occurs independently in the five
readers. Show the possible full source form and its reading, not a standalone
translation of the matching substring. This changes no primary positions.

Adjacent BITCOIN (four or more letters, 11 matrices): 9,973 paths (3,903
forms), of which 9,714 have standalone readings and 259 have only fragment
context. For the 273 crossing paths (252 forms), these numbers are 263 and 10.
Other queries, three-letter scans and variable steps can still contain
untranslated words. A nonempty field is not proof of translation accuracy.
