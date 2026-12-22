# Community ideas

The optional community feed accepts **explicit** search ideas only. It never reads the browser journal, saved-search library, unlisted links, results, aliases or IP addresses. A contribution contains validated Hebrew or Latin search words, its reusable search parameters and, optionally, one secondary term or a parent contribution for a related variant.

Guests receive an opaque, server-issued HttpOnly, SameSite=Lax cookie only after an explicit contribution or like. The database stores only its digest. Guest contributions and guest likes expire with that marker after 90 days; an account contribution remains until the member withdraws it or deletes the account. Deleting an account cascades to its contributions and likes. Do not log community request bodies or guest cookies.

The feed is opt-in: anyone may browse, but a person must confirm before contributing. The API reveals only the current viewer's alias. It never reveals the contributor's alias or guest identity. Members must send their current account alias header for writes; a stale or signed-out tab is rejected. Anonymous guests are bounded to 20 contributions total and five per hour.

The operator account may pin, unpin or remove a contribution. Contributors may withdraw only their own contribution. Likes are one idempotent vote per member or guest and rank unpinned items by likes, then creation time; pinned items always appear first. There is no provisioned administrator, and an ordinary account becomes an operator only through the existing owner enrollment flow.

Community responses are private, non-cacheable account traffic. The normal traffic guard applies the `/account/` budget, and the single SQLite writer transaction serializes quota checks, votes and moderation changes.