# Optional accounts and saved searches

Anonymous searches remain free. Open **Mi cuenta → Crear cuenta**, choose an alias and a 15–128 character passphrase, read and accept the terms. There is no email or password reset. The cookie preference is independent. A guest can reject optional storage and still register or sign in.

1. Submit a search. **Mi cuenta → Guardar en mi cuenta** saves the last submitted parameters, not drafts, matches, annotations, assets or the local journal. Repeat saves deduplicate the query; an existing link remains public.
2. Saved searches are private by default. **Publicar → Confirmar publicación** creates an unlisted, transferable link. Anyone with the link can read the parameters; there is no public feed, alias, or automatic execution. **Repetir búsqueda** explicitly runs a new search.
3. Withdraw a link, remove a query or delete the account (password required) to revoke future reads. Other people's copies cannot be recalled. Browser history is independent. Per account: 50 distinct saved queries and 10 live links.

## Runtime boundaries

The public deployment also requires `CODIGO_B_OPERATOR` and `CODIGO_B_CONTACT` (public, not secrets) for the version 2 notice. Without either, the public app disables registration and statistics.

## Owner-only statistics

Create your ordinary account first. While signed into that account, go to `/#activar-estadisticas`. In the private Coolify terminal **of this application** run `python -m app.owner`. Enter the single-use code locally within ten minutes, verifying the alias displayed before confirming. Never put it in a URL, screenshot, issue, conversation or Git. Anyone able to use this terminal is privileged. Once bound, no new grant can be issued while that owner exists. The operator can see **Mi cuenta → Estadísticas**; no public, first-user or alias-based assignment. Deleting the owner account also deletes its binding. No access to other users’ private queries is granted.

See [retention and metrics](visits.md). IP Geolocation by [DB-IP](https://db-ip.com/db/download/ip-to-country-lite), Lite December 2026, CC BY 4.0, converted into a local range index during the Docker build. Refresh the pinned release and digest before its source URL ages out. Raw visitor addresses are not sent to DB-IP.

## Operations

- Single Uvicorn process; separate writable persistent local SQLite volume for a single replica, WAL and foreign keys. Pre-create a private directory owned by UID 10001, mode 0700. Never use the corpus, static assets, image layer or a shared network filesystem. Back up with SQLite's live backup API or stop writes before a consistent snapshot. Treat backups as personal data; define expiry, protect access, test restoration and invalidate sessions and links after rollback.
- The web image disables accounts unless both an absolute `CODIGO_B_ACCOUNT_DIR` (e.g. `/var/lib/codigo-b`) and `CODIGO_B_ORIGIN` (the exact external HTTPS origin, without path) are set. Check writable storage and capacity before enabling. Local development defaults to `http://127.0.0.1:5173` and ignored `.dev/accounts`. Use the actual Vite origin for browser requests.
- Same-origin JSON writes, custom header, owner checks and non-cacheable responses. Passwords use unique salts and bounded scrypt. Production sessions use a random Secure, HttpOnly, SameSite=Lax host cookie, stored server-side as a digest; seven-day validity and five concurrent sessions per account. Term version and acceptance time are recorded separately from browser preferences.
- Do not log cookies, credentials, search bodies or shared-link API paths at the proxy. Never cache account or share responses. Review the controller, privacy contact, notices, rights, age and retention policy before rollout. Supply abuse-report and takedown procedures. The included copy is a draft.
- Review [traffic controls](traffic.md). Before scaling to multiple workers, move the library to a transactional shared database and enforce shared quotas upstream. Capacity needs real infrastructure measurements. No production rollout is implied by these code changes.

## Community ideas

[Community ideas](community.md) are a separate, explicit opt-in feed. They do not publish private saved searches or unlisted links. Guest participation uses a short-lived opaque marker only after a write; see the community guide for the 90-day guest-retention rule, moderation and deletion behavior.
