import { readFileSync } from "node:fs";
import { join } from "node:path";
import { resolveAuthBuildConfig } from "./auth-build-config.mjs";

const [extensionDir, expectedVersion, taggedValidator] = process.argv.slice(2);
const manifest = JSON.parse(readFileSync(join(extensionDir, "manifest.json"), "utf8"));
if (
  manifest.version !== expectedVersion ||
  manifest.browser_specific_settings?.gecko?.id !== "extension@mooflights.com" ||
  !Array.isArray(manifest.permissions) ||
  !manifest.permissions.every((permission) => typeof permission === "string")
) {
  throw new Error("Firefox XPI manifest does not match the expected version, add-on ID, or permission format.");
}

const accountEnabled = manifest.permissions.includes("identity");
const fields = {
  issuer: "MOOFLIGHTS_AUTH_ISSUER",
  clientId: "MOOFLIGHTS_AUTH_CLIENT_ID",
  audience: "MOOFLIGHTS_AUTH_AUDIENCE",
};
const environment = accountEnabled ? process.env : {};
const expected = resolveAuthBuildConfig(environment);
const prefix = "// MooFlights account build config: ";
const worker = readFileSync(join(extensionDir, "background/serviceWorker.js"), "utf8");
const header = worker.slice(0, worker.indexOf("\n"));
if (header.startsWith(prefix)) {
  let compiled;
  try {
    compiled = JSON.parse(header.slice(prefix.length));
  } catch {
    throw new Error("Firefox XPI has malformed compiled account build configuration.");
  }
  if (expected.enabled !== accountEnabled || compiled?.enabled !== accountEnabled) {
    throw new Error("Firefox XPI account configuration does not match its identity permission and build environment.");
  }
  for (const [field, variable] of Object.entries(fields)) {
    if (compiled[field] !== expected[field]) {
      throw new Error(`Firefox XPI account configuration does not match ${variable}.`);
    }
  }
} else if (accountEnabled || taggedValidator !== "") {
  throw new Error("Firefox XPI is missing the compiled account build configuration.");
}

for (const [field, variable] of Object.entries(fields)) {
  if (accountEnabled) {
    const quoted = expected[field].replaceAll("'", "'\\''");
    console.log(`export ${variable}='${quoted}'`);
  } else {
    console.log(`unset ${variable}`);
  }
}
