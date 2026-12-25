# Código B Web · First-use audit

**2026-12-24 · Local worktree, including pre-existing work, not a deployed release.**
A clean Chrome profile accessed a production build via loopback. Tests used
temporary account storage, local resources and only necessary cookies. Layout
checks used 320, 360, 390, 1280 and 1350 CSS pixels; these are simulated
viewports, not physical phones. This is a task walkthrough and engineering
audit, not a study with recruited users or a WCAG certification.

## Findings and observable checks

Locations below refer to `frontend/src` in the audited working copy.
P1 interrupts a common task or gives a misleading result. P2 adds friction.
P3 is a minor defect. No P0 (confirmed data loss or unusable application)
was observed on these paths.

| Priority | Before | Change and reproduction |
| --- | --- | --- |
| P1 | A first-time user entering AMOR under Hebreo got an off-screen error. | `components/SearchForm.tsx:25,217` — enter AMOR, switch to Latino; the message and focus stay by the form. Mixed אBC now explains the limitation instead of offering a loop. Short אב shows the server error here as well. |
| P1 | Old matrices could look like results of a new, failed 3D search. | `components/MatrixStack.tsx:58` — start with BITCOIN, submit DI or ABCא. A visible warning says the previous sheets remain displayed. |
| P1 | Matrix letters and geometry points were pointer-dependent. | `components/MatrixView.tsx:77`, `GeometryScene.tsx:129` — one matrix tab stop; Right, Down announces (1, 1). Keyboard camera control, point selection and explicit zoom/reset. Primary-only cells no longer announce a false crossing. |
| P1 | Back/Forward could leave the application. Library drafts vanished after switching sections. | `App.tsx:20`, `components/LibraryLab.tsx:70,101` — type שלום, open Ayuda, then Back and Forward. Hebrew and Latin drafts survive independently. An in-flight calculation stops on leaving; completed results remain until edits or reload. |
| P2 | Local history widened the document to 348px on a 320px screen, 418px at 390. | `components/SearchHistory.tsx:122` — expand history. The picker behind Restaurar no longer creates overflow or a second keyboard stop. Width equals viewport at 320/360/390/1280. Restore appends; reimport can duplicate records. |
| P2 | Navigation, results and a long mobile 3D page required extra traversal. | `App.tsx`, `components/ResultsList.tsx`, `MatrixStack.tsx:312` — first Tab offers Saltar al contenido. Successful searches focus result navigation. Ir a vista 3D focuses the canvas. |
| P2 | Account mode changes dropped focus. The community preview kept public confirmation after edits. | `components/Account.tsx:60,134`, `CommunityHistory.tsx:48,149` — sign-up and login switches focus Alias. Edit a confirmed draft to disable submission; Escape returns to Nueva idea. Cancellation of account confirmations was changed in code, not retested against a live account. |
| P2 | Historical help lacked a web introduction, and the glossary had no filter or retry path. | `components/ResourceViewer.tsx:79,110,125` — first-steps guide separate from historical material. Filter A by angel (two hits in local edition), test no matches, switch to B. Simulated 503 followed by Reintentar recovered the text. Both panels load on demand. |
| P3 | Missing browser icon. | `frontend/index.html` uses a local SVG. |

## Reproducible walkthrough

- **Start:** check the consent and terms dialogs; choose Solo necesarias.
  Confirm the skip control focuses the pattern. Open and dismiss suggestions
  without accepting the optional model download.
- **Search:** BITCOIN returns 11 matrices. Select Siguiente, then associate
  TORAH: two associated matrices, starting on primary page 6. Gregorian
  2025-03-14 returns 14 de adar de 5785. Escape restores Fechas. A Hebrew
  בראשית search with skip 1 returns one result. Lighting Génesis 1:1
  highlights 28 cells. Exercise chapter history and symmetry controls.
- **Local records:** filter the history to zero matches and back. Trigger a
  matrix JSON download and back up history. In disposable storage only,
  restore the freshly downloaded file and check that existing records remain.
- **3D:** use the viewer shortcut, arrows, + and Home (110% then 100%).
  With BITCOIN, open Laboratorio 3D and select Sin poda. The observed
  graph had 186 points and 93 links; use Page Up for zoom and ] for a
  point description. Open the experimental volume and repeat zoom/reset.
- **Library:** compare LOVE with skips ±2–20, CPU, no shuffling, no trimming.
  Bhagavad-gītā 15; Dhammapada 8; **Moby-Dick 126 as literary control**.
  With nine shuffles leave during Analizando and verify no stale report.
  An over-budget run must display guidance instead of starting.
- **Privacy:** before repair, registration and private save were exercised
  with disposable data only. After repair, sign-up/login switching, account
  dismissal, terms and community draft cancellation were checked. In this initial pass there was no public
  submission, link publication or account deletion. No production data,
  real credentials, external model downloads or remote deployment.

## Evidence and limits

Initial checks: 192 frontend tests, 171 backend tests, nine library-preparation
tests, TypeScript, ESLint and production build. The eleven focused tests
are part of the 192, not additional. The visual detector reported no
findings on the selected files. Vite still warns about large chunks, the
mixed account import, the runtime font URL and browser data freshness.
The local font loaded in the browser. Test the largest bundle on a throttled
physical phone before making performance claims.

Heuristic baseline **11/20** (0 unavailable, 4 strong): accessibility 1,
performance 2, responsive layout 2, theming 3, interaction integrity 3.
Strengths: distinct 3D workspace, existing consent choices, original source
warnings and explicit literary control. The rubric is a prioritization aid,
not measured user satisfaction. Reference: [Web Interface Guidelines](https://github.com/vercel-labs/web-interface-guidelines/blob/main/command.md).

## Follow-up: optional features and disposable accounts

The user authorized the model download and additional tests. All account
changes used a new loopback server with its own temporary SQLite databases.
No accounts or links were created on an external service.

| Task | Evidence and follow-up |
| --- | --- |
| Gemma cold start | In a dedicated Chrome test profile the pinned Q4 weights occupied 322,933,248 bytes, plus vocabulary, model graph and runtime. For moneda, 7 of 20 suggestions matched at least one of 11 BITCOIN sheets. |
| Gemma warm start | Blocking nonlocal requests initially failed: model discovery and progress used main while the loader used the pinned revision. The worker now uses one immutable path template. With nonlocal traffic blocked, agua generated 20 suggestions, 10 with matches, 11/11 sheets checked and **zero external requests**. A browser restart retained the weights and the same restriction allowed sol suggestions without an open search. This checks local inference, not a fully offline website or guaranteed permanent storage. |
| Suggestions navigation | Cancel and Escape stopped generation. Ver matriz now focuses the 2D grid from another section or the primary canvas in Vista 3D, instead of returning to the menu. |
| Existing audio | An in-page analyser in Edge measured nonzero Web Audio signals for BITCOIN, verse letters, Génesis 3:24 and a geometry point. Explicit stop, changing sheet, leaving the section and natural completion closed the relevant audio contexts. A simulated missing AudioContext showed a readable error. No system recording or speaker-volume changes. |
| Accounts | Registered and signed into a disposable account, checked incorrect credentials, saved and repeated a query, opened a loopback-only share link and verified its revocation. The action group now remounts when confirming removal, so Cancel receives focus and Escape returns to the trigger rather than closing the dialog. Removed the test query and account, then confirmed login failed. |
| Community and dashboard | Created, liked and withdrew a test contribution. Successful actions that dropped focus to the document now focus feedback. A second isolated fixture received 403 before owner enrollment and 200 afterward. The empty dashboard opened and refreshed, fit at 320, 390 and 1300 px, and Escape restored the trigger. |
| Print | A4 initially included controls and community content. Print styles now hide interactive controls, preserve source details and use two columns for marks. The final BITCOIN PDF rendered as one A4 page with 1,271 cells, five checked marks and no visible controls. Longer reports may use multiple pages. |
| Browsers | Chrome and Edge interactive checks, simulated 360 px touch (next result and 3D shortcut), and Firefox first screen at 390 px in a separate headless profile. Not a full cross-engine test. |

Final local checks: **193 frontend + 171 backend + 9 preparation = 373 passing**.
TypeScript, ESLint and production build passed, with the build warnings
above. The browser checks were manual automation, not part of the 373.
Evidence applies to the working copy, including integrations on existing
uncommitted app files. The model was not embedded in the repository. A
different browser profile or origin may need its own download.

Still unverified: actual speaker output and listening quality, physical
printing, hardware touch devices, screen readers and recruited users. A
moderated first-run test should measure unaided success at choosing the
alphabet, interpreting a crossing and explaining the literary control.
