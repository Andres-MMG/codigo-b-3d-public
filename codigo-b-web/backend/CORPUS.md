# Reading the corpus during a desktop search

The desktop program can open `install/DATOS/BIBLIA/PENTA.H` exclusively.
Python's standard file API may expose the sharing violation as a generic
permission error. On Windows only, the reader repeats the read-only open
with full sharing flags to obtain the actual Windows error.

Only error 32 (sharing violation) selects `Instalación/Penta._`. Its 164099
compressed bytes must have SHA-256
`9b755229fc0e4694b7b71a9ca7671becf0c0646dfe82698518292493ccb77f54`
before the dedicated SZDD decoder runs. In either path the application requires
304858 bytes and SHA-256
`5841a81f12f5ec17bcd84a3d1858241cd298ddc78a2ac2386bdcb58e2e5da0ae`
before decoding Windows-1255. A missing primary file, ordinary access denial,
unexpected content or an unusable backup while locked fails closed. Nothing
is written to either directory. Both source directories are excluded from Git.

Check `meta.corpus.sourceFile` for the physical source used at first load.
The verified corpus stays in memory until the service restarts. If installation
media are absent and the original has the file open, finish the desktop search
and retry. No unlocking utility, elevation, ACL change or process termination
is necessary. Run `python -B -m unittest discover -s tests -p test_corpus_sharing.py -v`
with the original installation media available. Roll back the reader, packed
adapter and regression tests as one unit; exclusive access then yields HTTP 503.
