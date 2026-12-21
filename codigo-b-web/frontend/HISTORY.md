# Local search archive

Completed primary searches are retained in the browser's IndexedDB archive on the current device. Every completed run receives its own identifier, including repeated queries, complete zero-result searches, and partial searches. A zero result means that the requested range produced no matches; it never labels a term as invalid or meaningless.

On first use, valid records from the previous `codigo-b.search-history.v1` local-storage key are copied into IndexedDB without removing or changing the originals. Existing selections and saved associations remain available. The archive never removes records automatically and it has no delete action.

Primary submissions are recorded before the server request. An interrupted browser session leaves a pending record. Cancelled and failed attempts are logged separately from completed searches so they cannot be mistaken for zero or partial results. The archive can be filtered, downloaded as a JSON backup, and restored additively: restoration retains the current archive and gives an imported ID a new suffix if it conflicts.

Restoring a completed search restores its form, selected primary result, and optional saved association without calling the primary or association APIs. Opening a matrix can still use the existing matrix endpoint when that matrix was not included in the response. History stays local to the browser and origin; it is not synchronized.

When IndexedDB cannot be opened or has no capacity, the visible result remains usable and the interface reports that it could not be archived. Association/page updates use an IndexedDB read-modify-write transaction to avoid overwriting newer archive fields.

## Discovery and links

**Palabras de la matriz** starts automatically, visible page first. For adjacent searches with up to 32 results all pages are analyzed. With more results or variable strides it follows navigation; select **Todas las devueltas** to process the rest. **Detener** pauses work. Each completed matrix is archived separately by run, page, mode and minimum. A partial primary response can only be explored within its returned results.

Hebrew readings, Spanish and English transcriptions, abbreviations and terms from other books have separate filters. The three- or four-letter threshold applies to Hebrew cells after transcription. Use **Siglas** for EEUU and **Solo cruces** to require an actual cell intersection. **Con traducción** excludes incomplete reader fragments. A candidate is not evidence of a message. Select a row to save its exact path under **Términos guardados**.

On reload the current editorial dictionary is applied locally to old analyses and selected words, including restored backups. Original snapshots are preserved. When first reopened, pages missing suggestions request just that additional index, not the old Hebrew scan or the primary search. Older clients cannot display those additions. Backups keep original labels; the latest web app overlays current readings. See [coverage and limits](../backend/DISCOVERY_LEXICON.md).

**Historial de búsquedas** filters by status, query, secondary terms and discovered Hebrew or Spanish labels. **Ver hallazgos** opens the first matching saved analysis with its method and filter. **Cruces con otras búsquedas** compares one-based canonical positions of the actual primary letters in returned records with matching corpus hashes. It shows the first example per source matrix and other run. A second list shows vocabulary shared by already analyzed matrices; it is not evidence of a physical intersection or meaning.

**Respaldar** downloads a private JSON file including results, terms, attempts and analyses. It takes one consistent snapshot of both stores; pending changes committed later are included in the next backup. **Restaurar** checks the backup, remaps duplicate run IDs with their analysis pages, and imports it in one transaction. Back up periodically and before clearing browser data or changing origin or computer. This is not cloud storage: deleting the browser profile or losing the device can still destroy unexported data. The previous six-entry browser cache is migration input only; older evicted runs cannot be reconstructed.
