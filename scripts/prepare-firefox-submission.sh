#!/usr/bin/env bash
set -euo pipefail

release_tag=${1:?Pass a published release tag.}
output_dir=${2:?Pass a new output directory.}
if [[ ! "$release_tag" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo 'Expected a release tag like v0.0.11.' >&2
  exit 1
fi

release_state=$(gh release view "$release_tag" --json isDraft,isPrerelease --jq '.isDraft or .isPrerelease')
if [[ "$release_state" != false ]]; then
  echo 'The GitHub release must be published and stable.' >&2
  exit 1
fi

release_commit=$(git rev-parse --verify "refs/tags/$release_tag^{commit}")
version=${release_tag#v}
asset="mooflights-firefox-$version.xpi"
mkdir -p "$(dirname "$output_dir")"
mkdir "$output_dir"
gh release download "$release_tag" --pattern "$asset" --dir "$output_dir"
unzip -tq "$output_dir/$asset"
unzip -q "$output_dir/$asset" -d "$output_dir/extension"

node --input-type=module - "$output_dir/extension/manifest.json" "$version" <<'NODE'
import { readFileSync } from 'node:fs';
const [path, expectedVersion] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(path, 'utf8'));
if (manifest.version !== expectedVersion || manifest.browser_specific_settings?.gecko?.id !== 'extension@mooflights.com') {
  throw new Error('Firefox XPI manifest does not match the expected version and add-on ID.');
}
NODE

build_notes_dir=$(mktemp -d)
trap 'rm -r -- "$build_notes_dir"' EXIT
bun_version=$(git show "$release_commit:package.json" | node -p 'JSON.parse(require("node:fs").readFileSync(0, "utf8")).packageManager.replace(/^bun@/, "")')
cat > "$build_notes_dir/AMO-BUILD.md" <<EOF
# Build MooFlights $version for Firefox

This archive contains the source from release tag $release_tag (commit $release_commit).
Build on Linux with Node.js 22, Bun $bun_version, and the zip and unzip command-line tools available.
Run these commands in the extracted source directory with internet access to the npm registry.

\`\`\`sh
bun install --frozen-lockfile
EOF
if jq -e '.permissions | index("identity") != null' "$output_dir/extension/manifest.json" >/dev/null; then
  for name in MOOFLIGHTS_AUTH_ISSUER MOOFLIGHTS_AUTH_CLIENT_ID MOOFLIGHTS_AUTH_AUDIENCE; do
    value=${!name:-}
    if [[ -z "$value" ]] || ! grep -Fq -- "$value" "$output_dir/extension/background/serviceWorker.js"; then
      echo "Set $name to the public value compiled into the released Firefox package." >&2
      exit 1
    fi
    printf 'export %s=%q\n' "$name" "$value" >> "$build_notes_dir/AMO-BUILD.md"
  done
fi
cat >> "$build_notes_dir/AMO-BUILD.md" <<EOF
bun run package:firefox
\`\`\`

The build writes \`artifacts/$asset\`. Its ZIP timestamps may differ from the release package.
The extension can be temporarily loaded from \`about:debugging#/runtime/this-firefox\` by selecting the XPI.
No credentials or environment file are required to build or test the core features.
EOF

git archive --format=zip --output="$output_dir/mooflights-firefox-$version-source.zip" \
  --add-file="$build_notes_dir/AMO-BUILD.md" "$release_commit"
unzip -tq "$output_dir/mooflights-firefox-$version-source.zip"
