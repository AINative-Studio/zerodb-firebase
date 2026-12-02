/**
 * Guards the hooks API path against regressing to a route that does not exist.
 *
 * HOOKS_PATH was "/api/v1/hooks", which 404s on the live API. Verified by probe
 * with a control:
 *
 *   POST /api/v1/hooks            -> 404   (what this package called)
 *   POST /api/v1/public/hooks     -> 405   (route exists)
 *   POST /api/v1/zerodb/hooks     -> 405   (route exists)
 *   POST /api/v1/zzz-control-xyz  -> 404   (control)
 *
 * The control proves 404 means "route absent", not "needs auth" — 405 is
 * method-not-allowed, which requires the route to be present.
 *
 * Every createHook / listHooks / deleteHook call therefore failed for every
 * user. The existing suite passed throughout, because it asserts against a
 * mocked server that happily answers whatever path the code sends — which is
 * precisely how this shipped. This test reads the SOURCE instead, the one check
 * a mock cannot invalidate.
 *
 * Both builds are checked: index.cjs is `main` (CommonJS consumers) and
 * index.js is exports.import (ESM), so fixing only one would leave most
 * installs broken.
 *
 * `/api/v1/zerodb/hooks` is chosen over `/api/v1/public/hooks` for consistency
 * with the sibling zerodb-neon package, which already uses it.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("hooks API path", () => {
  for (const file of ["index.js", "index.cjs"]) {
    it(`${file} does not use the 404 path /api/v1/hooks`, () => {
      const src = readFileSync(join(root, file), "utf8");
      // Match the bare path, not /api/v1/public/hooks or /api/v1/zerodb/hooks.
      const bad = src.match(/["'`]\/api\/v1\/hooks\b/g) || [];
      assert.equal(
        bad.length,
        0,
        `${file} still calls /api/v1/hooks, which returns 404 on the live API`,
      );
    });

    it(`${file} uses a hooks path that exists`, () => {
      const src = readFileSync(join(root, file), "utf8");
      assert.ok(
        /["'`]\/api\/v1\/(zerodb|public)\/hooks\b/.test(src),
        `${file} has no valid hooks path — this test must not pass simply ` +
          "because the path was deleted",
      );
    });
  }
});
