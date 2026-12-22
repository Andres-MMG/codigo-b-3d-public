# Community history

The community feed is opt-in. A search is sent only after the contributor reviews the preview, confirms it contains no personal information, and selects **Confirmar aporte**.

- Cards are anonymous. Client UI never renders the account alias returned for the current viewer.
- Local history, saved private searches, and unlisted links stay separate from community entries.
- Guests may contribute, like, withdraw their own entries, and clear the guest identifier by deleting this site's data in the same browser.
- The service paginates `GET /api/v1/account/community` in groups of 12. Owner-pinned entries are rendered before the remaining entries, which the service orders by likes.
