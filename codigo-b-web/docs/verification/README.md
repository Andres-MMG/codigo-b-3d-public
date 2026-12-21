# Model check for optional publication

[The short](https://www.youtube.com/shorts/MULXVc9gJE0) mentions [tla-ts](https://github.com/aidenybai/tla-ts). This model is specific to this site's sharing rules. It does not run code from the video, scan a live service, or send any user data.

Copy only the three files below to a fresh scratch directory, outside the repository. In that directory, with Node.js:

```sh
# Sharing.tla, Sharing.cfg, check-model.mjs
npm install --ignore-scripts --no-audit --no-fund --no-save tla-ts@0.0.24
node check-model.mjs
```

The negative control deliberately adds a link during a private save; it must fail `PrivateByDefault`. The unmodified specification must exhaust the queue without violating any invariant. The initial run explored 36 distinct states, 117 generated states, depth 8.

Scope: one account, one query, three non-reused token identities, explicit publication, revocation, deletion and read-only steps. It checks private default, single active link, no restoration of retired tokens and no orphaned saved query. This is a finite design model, not a proof of Python or browser code, randomness, storage durability, identity isolation or traffic capacity. See the separate API tests in `backend/tests/test_accounts.py`.

## Local checks with the reference corpus

From the development backend with httpx installed, run `python -B check_local_burst.py`. It creates no accounts and binds no network port. A warmed COVID19 example is requested through the ASGI transport: 24 requests from one simulated address, then 24 from different simulated addresses. Expected on a fast local run: 8 successes and 16 retryable refusals, then 24 successes. This tests quota isolation, not sustained throughput or distributed attacks.

For the browser regression, build the frontend and start a **disposable** local backend with the original resources available privately, a fresh empty temporary directory as `CODIGO_B_ACCOUNT_DIR`, `CODIGO_B_ORIGIN=http://127.0.0.1:18766`, and the local (not web image) resource mode. Run `python -B -m uvicorn app.main:app --host 127.0.0.1 --port 18766 --no-access-log --no-proxy-headers`. In a scratch folder with Playwright and Chromium available, run `node accounts.browser.mjs` (optionally set `QA_CHANNEL=msedge`). The script creates disposable accounts, checks consent, ownership, linking, repeat, revocation and deletion. Stop the server and discard that temporary database even on failure. Do not use a real database.
