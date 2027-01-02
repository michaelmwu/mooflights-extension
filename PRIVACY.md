# Privacy Policy

Last updated: December 8, 2026

This policy applies to the MooFlights browser extension for Chrome and Firefox.

## Data The Extension Handles

MooFlights processes flight-search and itinerary information in the browser so it can show mileage estimates,
booking links, airport-code helpers, and Google Flights country price comparisons.

Depending on the page and features you use, this can include:

- ITA Matrix itinerary details, such as airports, dates, cabins, carriers, flight numbers, booking classes, fare basis
  codes, prices, currencies, passenger counts, and derived route distances.
- Google Flights booking-page offers visible in your browser, including prices, booking options, selected country
  markets, and temporary comparison results.
- Skyscanner flight details and booking offers visible in your browser.
- Extension settings, such as preferred providers, hidden providers, frequent-flyer program preferences, Google Flights
  country selections, airport-helper filters, and debug settings.
- If you choose to sign in, basic Moo Account profile data such as display name and verified email, plus the credentials
  needed to keep that extension session active.

The extension may write text to your clipboard when you use copy actions. It does not read your clipboard.

## How The Data Is Used

The extension uses this data to:

- Render the ITA Matrix and Google Flights companion panels.
- Estimate mileage earnings from local extension data.
- Build prefilled links to booking, search, and mileage-crediting websites.
- Compare selected Google Flights country pages.
- Save your extension preferences locally.
- Show your optional Moo Account connection and, in future versions, request explicitly supported account preferences.
- When you explicitly enable Community flight history, contribute flight observations to the configured service and use shared history to prioritize country searches and estimate booking classes.

MooFlights does not use this data for advertising profiles or cross-site tracking. Optional first-party usage analytics helps improve the extension, under the same “Help improve MooFlights” consent as flight contributions.

MooFlights' use of user data complies with the Chrome Web Store User Data Policy, including the Limited Use
requirements.

## Storage And Retention

Extension settings and short-lived helper caches are stored locally in browser extension storage on your device.
Cached data is used to keep the extension responsive and avoid repeated page work. You can remove locally stored
extension data by uninstalling the extension or using your browser's available extension data controls.

If you sign in, access and refresh credentials are stored in private extension-origin IndexedDB owned by the background
runtime. Content scripts cannot read that database, and the popup/options messaging contract never returns the tokens.
Signing out clears the local credentials and attempts to revoke the server credential.

## Network Requests And Sharing

- Opening US cashback can download the entire public flight offer catalog from app.mooflights.com. The request
  exposes ordinary network metadata such as your IP address. It omits credentials, the referring page, itinerary,
  seller and calculator inputs. Rates are cached locally and checked for freshness before use. Calculations run
  on the page. Portal and source links open only when selected and are subject to those sites’ privacy policies.

Moo Account sign-in does not send itinerary details, booking options, searches, prices, or local settings to Mu Travel
servers. Authentication and any separately consented Community Intelligence contribution are independent features.

“Help improve MooFlights” is disabled by default. When you enable it and grant access to the MooFlights service, the extension sends completed Google Flights booking comparisons (routes, travel dates, carriers, cabin, country markets, currency, prices and booking-provider names) and confirmed ITA fare examples (including flight number, booking class and optional fare basis). It also sends flight context to request country recommendations and historical booking-class estimates. These payloads exclude Google URLs, booking links, account data and page text. The same consent also covers basic feature-usage events: comparison start/completion, requested/completed/ready country counts, timings and outcomes, preview opens, class/program changes and ITA verification clicks. On the first eligible manual Google Flights booking comparison for a page, opt-in analytics can also send counts of inspected offers by baggage, change and cancellation disclosure outcome. These counts contain no seller identifiers, fee amounts, conditions, or page text. Usage events include extension version and browser family, but not the selected class/program, route, travel date, prices or country codes.

The service assigns a pseudonymous contributor ID and issues a random contributor credential, which the extension stores locally. This identifies an installation, separate from Google or MooTravel account identity; the backend stores a digest rather than the credential. Raw contributions remain until deleted; recommendations use a 90-day lookback. Disable sharing at any time to stop contributions and ordinary history requests.

To request deletion, open **Manage shared data** in Options and choose **Prepare deletion request**. This turns sharing off and uses the locally stored credential to create an authenticated request reference. It does not immediately delete records or send email. Choose **Email deletion request** to open a message to **support@mooflights.com** with the reference, then send it yourself. The reference contains no contributor credential and is not authorization to delete by itself. An administrator reviews the authenticated request and manually deletes raw flight and usage records linked to the installation. A minimal request reference and completion record may remain for handling the request. Grouped statistics without an installation link may remain after deletion. This retention applies only to contributions collected after you accept the current disclosure; earlier contributions are excluded from retained rollups.

The extension retains the local credential while a request is pending, so preparation can be retried. A rejected credential pauses sharing rather than silently creating a replacement identity. A later explicit enable action verifies whether the old credential is still valid: ordinary toggles keep a valid identity, and a confirmed revoked credential can be replaced only after that action. Prepare the request and keep its reference before clearing extension data or uninstalling, which removes the local credential. If this installation has no stored contributor credential, the extension reports no recorded contributions and does not create a session or contact the API for deletion preparation.

Without this opt-in, the extension sends neither flight observations nor usage events. Earlier sharing consent, including `community-v2`, is paused until you accept the current `community-v3` disclosure. The single opt-in also explicitly permits retained, unlinked grouped statistics under `aggregate-v1`; the backend records its first acceptance time and does not roll earlier raw contributions into retained statistics. A future verified sign-in could link contributions to an account only with your agreement; the extension does not send email addresses or claimed account IDs in these payloads.

**Comparison failure reporting** is optional and off by default. If you turn it
on in Options and grant the requested browser permission, a terminal Google
Flights search comparison failure can send an empty signal to
`app.mooflights.com`. Mu Travel LLC uses one fixed error category in its
private Sentry system to diagnose comparison reliability. The signal contains no
itinerary, page URL, account identifier, raw error message, or other client
payload. As with any network request, the receiving infrastructure sees
connection metadata such as the source IP. The backend creates the Sentry event
without forwarding inbound request fields. The event is retained for 30 days.
Turn off error reporting in Options at any time. Global Privacy Control blocks
reporting when the browser exposes it. This setting is independent of community
sharing.

The extension does make normal browser requests needed for its current features:

- It runs on ITA Matrix, Google Flights, and Skyscanner pages you visit and may open temporary Google Flights tabs for selected
  country comparisons.
- It fetches public foreign-exchange rate data from `https://cdn.jsdelivr.net/*` and `https://api.fxratesapi.com/*` to
  support approximate currency conversion for mileage and optional card reward estimates. Card labels, earning rules,
  point valuations, fee settings, setup preferences and airline overrides stay in local extension storage.
  Seller charge currency choices stay in page memory.
- If you explicitly sign in, it contacts the configured Moo Account issuer to authenticate, refresh the extension
  session, receive basic account profile claims in the signed identity response, and revoke credentials on sign-out.
- When you choose to open generated provider, airline, online-travel-agency, ITA Matrix, Google Flights, or mileage
  crediting links, those destination websites receive the URL and request information needed to load their pages.

Mu Travel LLC does not sell the personal data handled by the extension. Mu Travel LLC does not share that data with third
parties except when you choose to open a third-party website from the extension, or when your browser and the websites you
visit necessarily process normal browser requests.

Third-party websites are governed by their own privacy policies.

## Permissions

The extension requests only the permissions needed for the current feature set:

- `storage` for local settings, caches and optional contributor credentials.
- Optional host access to the history API origin you explicitly configure and approve.
- `activeTab` and `scripting` let the toolbar popup inspect a selected fare or a highlighted rule on a Trip.com flights tab while the popup is open. Ticket disclosures stay in memory on your device.
- `clipboardWrite` for user-triggered copy actions.
- `identity` in account-enabled builds, for the user-initiated Moo Account browser sign-in window.
- Host access for ITA Matrix, Google Flights, Skyscanner, public FX-rate sources, and bundled runtime pages listed in the extension
  manifest.
- Host access for the Moo Account issuer host in account-enabled builds.

On Firefox, account identity and profile data are optional data permissions requested only when you choose Sign in. If
you remove either permission in Firefox settings, MooFlights clears the local account session and stops future account
requests until you grant permission and sign in again.

## Contact

For privacy questions or a prepared deletion request, email **support@mooflights.com**. Include only the request reference; never send your contributor credential.

When you request agency fee policies in a booking comparison, the extension can download a public reference catalog from app.mooflights.com and cache it locally. The request contains no itinerary, seller list, account credentials or contributor ID. Seller and market matching happens on your device.

When the browser exposes Global Privacy Control to MooFlights, optional feature-usage analytics stay off.
