# Backend Contract

The extension is offline-first. Backend APIs are optional enhancements.

## Shared Identity Contract

Moo Account is a dedicated OpenID Connect issuer, separate from the MooFlights product API and database. The extension
is a public client and uses Authorization Code with PKCE S256 through `chrome.identity.launchWebAuthFlow()`.

Build-time configuration:

```text
MOOFLIGHTS_AUTH_ISSUER=https://auth.travelwithmoo.com
MOOFLIGHTS_AUTH_CLIENT_ID=<registered-public-client-id>
MOOFLIGHTS_AUTH_AUDIENCE=https://api.mooflights.com
```

The audience is sent as the RFC 8707 `resource` parameter on authorization, code exchange, and refresh. The issuer must
advertise OpenID discovery, authorization and token endpoints on the issuer origin, and PKCE S256. Register every
supported browser redirect returned by `identity.getRedirectURL("moo-account")` as an exact redirect URI.

The extension requests `openid profile email offline_access` with `prompt=consent` so offline refresh is explicit. It
never has a client secret. Product APIs must accept
only credentials issued by the exact configured issuer for the exact MooTravel API resource; tokens for other Moo apps
must not be interchangeable.

Because the access token is resource-restricted to the MooTravel API, the extension does not send it to the OIDC
UserInfo endpoint. The issuer contract must include `name` (or `preferred_username`), `email`, and `email_verified` in
the signed ID Token when those claims are available.

The extension background stores access/refresh credentials privately and exposes only token-free account state to its
popup and options pages. Content scripts cannot use account commands. Authentication alone must not upload itinerary,
search, or price data, and must not silently link a separate anonymous Community Intelligence contributor identity.

## Do Not Expose Database Credentials

Do not pass Neon/Postgres URLs, service-role keys, or SQL credentials to the extension. RLS is useful as backend defense-in-depth, but the browser extension should talk to HTTPS API endpoints only.

## Local Backend Debugging

Dev builds expose hidden developer options for pointing the extension at a local API server, for example:

- `http://localhost:48731`
- `http://localhost:3000`
- `http://localhost:8787`
- `http://127.0.0.1:48731`
- `http://127.0.0.1:3000`

This is still an API base URL. It must not be a direct Postgres URL. Use:

```sh
bun run build:dev
```

or:

```sh
bun run dev
```

Production builds hide these controls from normal users.

## Preference Sync Model

The Chrome options page remains the local/offline preference sheet. Future hosted preferences are an authenticated Moo
Account surface, not a replacement for local settings.

Merge direction:

- Load local `chrome.storage.local` settings immediately.
- If the user is signed in and the API is reachable, fetch hosted preferences.
- Apply hosted values only for syncable/account-level fields such as preferred frequent-flyer programs, provider
  preferences, and premium feature toggles.
- Keep local-only fields such as dev backend URL, debug controls, and immediate privacy opt-outs on the device.

The extension should continue working if preference sync fails.

## Initial Endpoint

```http
GET /api/extension/v1/providers
```

Purpose: allow the closed MooTravel backend to override public provider metadata without shipping a new extension version.

Response:

```json
{
  "providers": [
    {
      "providerId": "kayak",
      "reliabilityScore": 88,
      "knownIssues": "Optional public note",
      "disabled": false
    }
  ]
}
```

Rules:

- Missing providers keep local defaults.
- Invalid or unreachable responses are ignored.
- `disabled: true` hides that provider.
- Scores are public confidence hints, not private scoring internals.

## Future Endpoints

- `GET /api/extension/v1/me`
- `GET /api/extension/v1/settings`
- `PUT /api/extension/v1/settings`
- `POST /api/extension/v1/provider-feedback`
- `GET /api/extension/v1/entitlements`

These are intentionally deferred from the first reviewable extension release.

## Community Flight History

Community history has a separate, explicit opt-in setting, defaults to `https://app.mooflights.com`, and supports an API-origin override in dev builds. It is available in production builds only after host permission is granted. The background worker owns all requests, timeouts and the local contributor credential; it falls back to existing local behavior on failure.

Endpoints in the private backend:

- `POST /api/extension/v1/contributor-sessions` with `consentVersion: "community-v3"`, both purpose flags enabled, `analyticsConsentVersion: "analytics-v1"`, and `retentionConsentVersion: "aggregate-v1"` returns a random `contributorToken` and stable `contributorId`.
- `POST /api/extension/v1/market-observations` accepts a `v1` completed Google Flights booking comparison. Country results include normalized `options` with `provider`, `price` and `isDirect`, in the observation's currency.
- `POST /api/extension/v1/market-recommendations` accepts route `slices` (origin/destination), `carriers`, `cabin`, `tripType`, and selected `countries`. It returns `recommendations` containing `country`, `relativePrice`, `sampleCount` and supported `providers`.
- `POST /api/extension/v1/fare-observations` accepts `v1` confirmed ITA examples with route, carrier, cabin, departure date, currency, price, `tripType: "one-way"`, `passengerCount: 1`, flight number, booking class, and optional fare basis.
- `POST /api/extension/v1/fare-estimates` accepts the same fare context without training labels, flight number, source, version or idempotency key. Optional `priceContext: "itinerary"` requests a route/carrier/cabin prior without comparing the itinerary price or currency. Each query describes one normalized flight segment; training observations still require a confirmed single-passenger, one-way nonstop fare. Lead-time bands weight rather than exclude samples; fare history spans 180 days, with ±15% price matching for segment prices. Deploy the backend contract update before the extension; older servers reject the new optional field and the extension falls back to no hint. It returns `status: "unknown"` and empty candidates, or `status: "historical-estimate"` with candidates containing `bookingClass`, `share` and `sampleCount`.
- `POST /api/extension/v1/contributor-sessions/current/deletion-request` authenticates the existing contributor credential, disables both sharing purposes, and creates or returns its pending request: `{ "requestId": "<UUID>", "status": "pending", "requestedAt": "<ISO timestamp>" }`. It does not immediately delete data. The Options-only worker command `prepareHistoryDeletionRequest` returns this allowlisted reference or local `{ "status": "no-contributions" }` without an API call when no contributor credential exists.
- `DELETE /api/extension/v1/contributor-sessions/current` remains a legacy compatibility endpoint for credential revocation and raw market/fare/usage deletion; the current Options UI does not call it.

Observation writes and deletion preparation use `X-MooFlights-Contributor-Token`. Writes use a UUID `idempotencyKey`. Recommendation reads do not include the contributor credential. All new fare/query payloads reject unknown fields and non-finite numbers. Clients must serialize allowlisted fields, excluding page URLs, booking links and account data.

See [Community flight history](./community-history.md) for matching rules, initial limitations, consent and retention.

`GET /api/extension/v1/contributor-sessions/current` returns the credential-owned contributor ID and consent state. `PUT` updates history/analytics purpose permission; the extension exposes one control that changes both together. Legacy credentials keep their IDs. The current extension pauses all ordinary sharing for earlier consent versions, including `community-v2`, until the user accepts the `community-v3` disclosure. When enabled, `PUT` includes `retentionConsentVersion: "aggregate-v1"`; when disabled it sends `null` alongside both false purpose flags. The backend records the first retention-consent timestamp and retains grouped statistics only from raw contributions collected afterward. Earlier raw contributions are excluded from retained rollups.

`POST /api/extension/v1/usage-events` accepts versioned, allowlisted feature signals with extension version, browser and occurrence time. Comparison signals carry a fresh run UUID, bounded country counts, duration and outcome. Preview signals contain only the event name and surface. Unknown properties, flight details, selected class/program values and account identifiers are rejected. Writes are idempotent per credential and UUID, limited to 500 new events per hour per contributor, and return `eventId`/`duplicate`. Administrative deletion removes linked raw events together with flight observations; unlinked grouped statistics may remain. Future account linking must prove both identities and obtain agreement; an email or claimed user ID is not an account-linking API.

Opt-in integration health events use only the event name and surface in addition to the standard usage envelope. ITA reports a successful capture (`ita-capture.ready`), a 20-second wait (`ita-capture.stalled`), and unparseable booking details (`ita-capture.invalid`) at most once each per itinerary view. A delayed view can subsequently report ready. Google Flights and Skyscanner report `comparison.stalled` when an active comparison reaches its progress timeout. The backend admin dashboard groups the last 24 hours of signals by event, surface, and extension version.



## Manual deletion boundary

The Options management panel keeps deletion separate from the one-click sharing switch. Preparing a request uses host permission and an existing credential even if ordinary data collection is disabled. The worker checks that the message originated at the extension Options URL, waits for aborted session work, and checks the consent generation before starting a request. It returns only the validated pending reference, never the credential.

The user explicitly opens and sends an email to `support@mooflights.com` with that reference. No email is sent or ingested automatically. An administrator uses the already authenticated pending request to review and complete raw linked-record deletion in the backend dashboard. A reference alone must not authorize a public deletion action. Minimal request/completion records and grouped statistics without contributor links may remain. Clients retain the local credential for retries. A 401 pauses local sharing and retains the rejected credential; ordinary requests and worker restarts cannot replace it. Only an explicit enable action from Options or Popup invokes `resumeHistorySharing`, which probes the existing credential with authenticated `GET`. It preserves a valid identity and forgets a verified revoked credential without registering a new one. Subsequent opted-in contributions may then register a new contributor. Consent-only and deletion-preparation paths never register a new contributor. A deletion-preparation 401 reports no linked contributions after pausing sharing; failed local opt-out writes are reported without claiming sharing has stopped.
