# Development

## Setup

```sh
bun install --frozen-lockfile
```

## Build And Load

```sh
bun run build
```

Then open Chrome or another Chromium-compatible browser:

1. Go to `chrome://extensions`.
2. Enable Developer Mode.
3. Click "Load unpacked".
4. Select this repo's `dist/` directory.
5. Open `https://matrix.itasoftware.com/`.

For iterative work:

```sh
bun run dev
```

`bun run dev` creates a dev build and watches source files. Reload the unpacked extension after rebuilds.

For a one-shot dev build:

```sh
bun run build:dev
```

Dev builds expose an options-page "Developer Backend" section for pointing the extension at a locally running API such as `http://localhost:3000`. Production builds hide this section.

## Moo Account Builds

Account support is disabled when all account variables are absent. A partial configuration fails the build so a release
cannot silently ship a mismatched issuer or client:

```sh
MOOFLIGHTS_AUTH_ISSUER=https://auth.travelwithmoo.com \
MOOFLIGHTS_AUTH_CLIENT_ID=mooflights-extension-dev \
MOOFLIGHTS_AUTH_AUDIENCE=https://api.mooflights.com \
bun run build:dev
```

Production issuer and audience URLs must use HTTPS. Dev builds also accept HTTP loopback URLs, which allows a local
identity service without coupling ordinary extension work to it:

```sh
MOOFLIGHTS_AUTH_ISSUER=http://127.0.0.1:4310 \
MOOFLIGHTS_AUTH_CLIENT_ID=mooflights-extension-local \
MOOFLIGHTS_AUTH_AUDIENCE=http://localhost:48731 \
bun run build:dev
```

Register the exact value returned by `chrome.identity.getRedirectURL("moo-account")` for each production/development
extension identity. Chrome and Firefox use different redirect origins. Account clients are public: never add a client
secret to a build variable, manifest, source file, or extension setting.

Account-enabled Firefox builds require Firefox 140 or later and declare `authenticationInfo` and
`personallyIdentifyingInfo` as optional data-collection permissions. Firefox requests those permissions only when the
user chooses Sign in. Account-disabled Firefox builds keep the existing Firefox 107 minimum and declare no data
collection.

Release and Chrome Web Store workflows read the three public values from repository variables with the same names. If
all three variables are unset, packages remain account-disabled; if only some are set, packaging fails closed.

For Firefox:

```sh
bun run package:firefox
```

Then open Firefox:

1. Go to `about:debugging#/runtime/this-firefox`.
2. Click "Load Temporary Add-on...".
3. Select `artifacts/mooflights-firefox-<version>.xpi`.
4. Open `https://matrix.itasoftware.com/`.

Prefer a stable high port for the backend when you are not intentionally running multiple backend worktrees:

```env
PORT=48731
APP_URL=http://localhost:48731
```

Then set the extension dev backend URL to `http://localhost:48731`. If Conductor assigns a different worktree port, use the custom URL field in the Developer Backend section.

## Checks

```sh
bun run check
bun run typecheck
bun run test
```

## Packaging

```sh
bun run package
```

This writes versioned packages such as `artifacts/mooflights-0.0.8.zip` and `artifacts/mooflights-0.0.8.crx`. The CRX step requires Google Chrome or Chromium; set `CHROME_BIN` if it is not in a standard location. Set `MOOFLIGHTS_CRX_KEY_PATH` or `MOOFLIGHTS_CRX_KEY_B64` when a stable CRX key is needed; otherwise Chrome generates a throwaway package key during packaging.

For Firefox development packaging:

```sh
bun run package:firefox
bun run package:firefox:stable
```

These write `artifacts/mooflights-firefox-<version>.xpi` in the workspace or canonical repo root, respectively. Firefox
development loading should use the packed XPI, not an unpacked directory. The generated Firefox package is unsigned;
release distribution still needs the Mozilla Add-ons signing flow.

To prepare the next unused patch release version from the latest local `vX.Y.Z` tag or checked-in version:

```sh
bun run release:next-patch
```

To prepare that version and package it in one step:

```sh
bun run release:package:next-patch
```

To prepare the next unused minor release version, such as `0.1.0` after `0.0.x`:

```sh
bun run release:next-minor
```

To prepare that minor version and package it in one step:

```sh
bun run release:package:next-minor
```

Before cutting a release, keep `package.json` and `src/manifest.json` versions in sync:

```sh
bun run release:verify
```

## GitHub Workflows

- `CI`: runs on pull requests and pushes to `main`; installs with Bun, runs Biome, typecheck, tests, and production build.
- `Release Extension Package`: runs manually or on `v*` tags; verifies the repo, checks the release tag matches the extension version when provided, builds versioned Chrome `artifacts/mooflights-*.zip` and `artifacts/mooflights-*.crx` packages plus the Firefox `artifacts/mooflights-firefox-*.xpi` package, uploads the package artifacts, generates GitHub release notes from the tag history, and attaches the packages to a single GitHub release for that source version. Manual runs can omit `release_tag` to build only, use the default `next_patch` strategy to package the next unused patch version as a build artifact, choose `next_minor` for a `0.1.0`-style bump, or provide an existing `vX.Y.Z` tag to create/update a draft release.

- `Chrome Web Store Submission`: runs on demand for an existing published GitHub release. It downloads the release's Chrome ZIP, verifies the archive and manifest version, and defaults to a dry run.

Neither workflow needs backend secrets. The extension build must not read `.env`. Release workflows that enable Moo
Account need only the non-secret issuer, public client ID, and resource audience values.

For live submissions, GitHub Actions uses a short-lived OAuth token for a dedicated Google Cloud service account:

1. Enable the Chrome Web Store API and IAM Service Account Credentials API in Google Cloud, then link the service account email in the Chrome Web Store Developer Dashboard. The store listing must already exist. Follow [Google's service account setup guide](https://developer.chrome.com/docs/webstore/service-accounts).
2. Set up a GitHub OIDC workload identity provider and grant the matching GitHub identity `roles/iam.workloadIdentityUser` on that service account. Restrict the provider to this repository and the submission workflow on `main`. For example, use the following provider attribute condition with GitHub's OIDC claims. Follow [Google's deployment pipeline federation guide](https://cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines).

   ```text
   assertion.repository == 'michaelmwu/mooflights-extension' &&
   assertion.workflow_ref == 'michaelmwu/mooflights-extension/.github/workflows/chrome-webstore-prototype.yml@refs/heads/main' &&
   assertion.event_name == 'workflow_dispatch'
   ```

3. Set these GitHub Actions repository **variables**:

   - `CHROME_WEBSTORE_WIF_PROVIDER` — full provider resource name (`projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/POOL/providers/PROVIDER`).
   - `CHROME_WEBSTORE_SERVICE_ACCOUNT` — linked Google Cloud service account email.

4. Set these GitHub Actions repository **secrets** using the IDs from the Developer Dashboard:

   - `CHROME_WEBSTORE_PUBLISHER_ID`
   - `CHROME_WEBSTORE_EXTENSION_ID`

In **Actions → Chrome Web Store Submission → Run workflow**, select `main`, enter the published tag, and leave **dry_run** enabled for the first run. For a live run, disable **dry_run** and choose `DEFAULT_PUBLISH` to publish after Google approves the submission or `STAGED_PUBLISH` to publish later. Enable **upload_only** to upload without submitting for review.

A dry run verifies the archive and previews the request without authenticating to Google. Enable **status_only** on `main` to verify authentication and check the store listing without a release tag or upload. For local CLI use, the submission script also accepts the existing client ID, client secret, and refresh token as an alternative to `CHROME_WEBSTORE_ACCESS_TOKEN`.

### Firefox Add-ons

Create the first public listing in the [Firefox Add-ons Developer Hub](https://addons.mozilla.org/developers/).
Prepare both the published XPI and a matching reviewer source archive with build instructions:

```sh
bash scripts/prepare-firefox-submission.sh v0.0.11 artifacts/firefox-submission-0.0.11
```

Upload the XPI and source ZIP to the listing. Use the `AGPL-3.0-only` license and keep the add-on ID
`extension@mooflights.com`. Use the project's [privacy policy](./PRIVACY.md) for the listing.

After the first listing is approved, add Mozilla's API credentials to the `firefox-addons` GitHub Actions environment
as secrets named `JWT_ISSUER` and `JWT_SECRET`, then set the repository Actions variable `FIREFOX_ADDONS_AUTO_SUBMIT`
to `true`. The environment accepts only `main`.

Once enabled, publishing a stable GitHub release queues Firefox submission on `main`. Releases published by the
packaging workflow dispatch the submission directly after attaching the assets. Drafts and prereleases are excluded.
The submission verifies the release XPI, lints it with Mozilla's `web-ext`, and uploads the package and matching
source archive for review. The workflow reports submission, while Mozilla handles signing and review.
To check or retry a published release, run **Firefox Add-ons Submission** on `main` with the release tag.
The dry-run option defaults to on and does not contact Mozilla.

The extension build must not read `.env`.

## Stable Unpacked Extension Path

Browsers key unpacked-extension storage to the loaded extension identity, and loading a build directory from a different
Conductor workspace can make the browser treat it as a different extension. To keep settings while archiving and
recreating workspaces, use the stable targets:

```sh
bun run dev:stable
bun run package:firefox:stable
```

In a linked worktree, `bun run dev:stable` writes Chrome's unpacked build to the canonical repo root `dist/` directory
instead of the workspace-local build directory. Load that canonical `dist/` once in Chrome and reload it after workspace
builds.

Firefox expects a packed file, including in development. Use `bun run package:firefox:stable` to write the canonical
repo root `artifacts/mooflights-firefox-<version>.xpi`, then load that XPI through `about:debugging`.

The checked-in Conductor Run script uses `bun run dev:stable` and is marked non-concurrent so two workspaces do not race
to write the same Chrome extension directory. Use the Firefox stable package script with the same non-concurrent
expectation if you add it to Conductor.

## Browser Extension Notes

- `src/manifest.json` is the Chrome MV3 source manifest.
- `bun run build` writes the Chrome MV3 build to `dist/`.
- `bun run package:firefox` writes a packed Firefox XPI to `artifacts/`.
- The Firefox build rewrites the manifest to MV2 with an event-page background script because Firefox continues to
  support MV2 and older local Firefox builds do not run Chrome-style MV3 background service workers.
- Content scripts are bundled as IIFEs because Chrome loads them as plain files from the manifest.
- The Chrome background service worker is bundled as ESM; the Firefox event-page background is bundled as an IIFE.
- Popup and options pages are static HTML files plus bundled React entrypoints.
- Static data that must work offline belongs in `src/shared/data/`.
- Backend debugging still goes through HTTP API endpoints. Do not put `POSTGRES_URL` or direct database credentials into extension settings.

### Social beta

The popup entry is **Try social features**. An invited tester signs in, confirms their display name, and chooses **Join beta**. On later visits the link reads **Friends**. Joining does not enable automatic sharing.

Both store targets omit social features by default. To test locally, supply the existing Moo Account issuer, client ID, and API audience build settings, then set `MOOFLIGHTS_SOCIAL_BETA=1` for the build. The API must separately enable the beta and allow the tester's OIDC subject. Keep ordinary release builds on the default until the same-listing update is approved for the pilot. Expanding that cohort uses the same installation and account data.

Run `bun run test:social` for Chromium and Firefox activation, delayed interests, and observed-fare fixtures. These fixtures simulate account and extension messages. Validate the real issuer, token refresh, sign-out, and revoked access on installed Chrome and Firefox builds before inviting testers.
