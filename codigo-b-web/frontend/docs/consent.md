# Consent and local history

The public web client remains free for anonymous searches. No third-party tracker
is loaded. The consent panel records `TERMS_VERSION = '2'`; earlier versions do
not opt anyone into analytics.

- **Solo necesarias**: necessary storage only, without automatic browser
  history persistence.
- **Aceptar opcionales**: selects both the local IndexedDB journal and optional
  page-load statistics when enabled. No credentials or raw referrer accompany the event.
- **Guardar selección**: choose either independently. Revocation stops future
  counting. One event per document at most, no account link or tracking cookie.

Cookie choice never implies that account terms were accepted. Registration must
record the explicit terms version and acceptance time on the server separately.
The `TermsButton` dialog contains the product draft covering free anonymous use,
ELS limits, acceptable use and abuse, third-party data, aliases, salted password
hashes, seven-day HttpOnly sessions, deletion, explicit search parameters and
unlisted-link copying/revocation consequences. The operator and contact remain
unconfirmed until public launch.

Before consent, the journal uses its existing in-memory fallback and does not
read or migrate the legacy `localStorage` archive. Changing back to necessary
storage stops new persistent writes; it does not delete existing records.

The operator must confirm the legal responsible party, contact address, retention
period, deletion process, and final terms before public launch. This document is
product guidance, not legal certification. A future authenticated session cookie
must be `HttpOnly`, `Secure`, `SameSite=Lax` or stricter, and never be placed in
URLs. Public search links must use revocable opaque identifiers rather than
including a query, archive, token, IP address, or consent state.
