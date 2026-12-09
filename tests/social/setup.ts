import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "esbuild";
export default async function setup() {
  const root = await mkdtemp(join(tmpdir(), "mooflights-social-test-"));
  process.env.SOCIAL_FIXTURE_ROOT = root;
  for (const browser of ["chrome", "firefox"]) {
    execFileSync(process.execPath, ["scripts/build.mjs", `--browser=${browser}`], {
      env: {
        ...process.env,
        MOOFLIGHTS_DIST_DIR: join(root, browser),
        MOOFLIGHTS_SOCIAL_BETA: "1",
        MOOFLIGHTS_AUTH_ISSUER: "https://id.example.test",
        MOOFLIGHTS_AUTH_AUDIENCE: "https://api.example.test",
        MOOFLIGHTS_AUTH_CLIENT_ID: "fixture",
      },
    });
  }
  await build({
    entryPoints: ["tests/social/worker-fixture.ts"],
    bundle: true,
    format: "iife",
    globalName: "socialFixture",
    outfile: join(root, "worker.js"),
  });
  return () => rm(root, { recursive: true, force: true });
}
