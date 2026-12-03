/**
 * Guards the hooks API path.
 *
 * History worth recording, because the first fix here was wrong:
 *
 * `/api/v1/hooks` 404s and `/api/v1/hooks/` 401s — the difference is a single
 * trailing slash. A 404 reads as "this feature does not exist", so the original
 * 404 was misdiagnosed as a wrong *prefix*, and this package was changed to
 * `/api/v1/zerodb/hooks`. That path does not exist either:
 *
 *   POST /api/v1/zerodb/hooks           -> 405
 *   POST /api/v1/zerodb/zzz-nope-hooks  -> 405   <- a path that cannot exist
 *
 * The 405 proved nothing: this API returns 405 for nonsense paths in that
 * namespace. The authoritative answer came from the server's own router and
 * OpenAPI schema, not from probing:
 *
 *   main.py    include_router(hooks_router, prefix="/api/v1")
 *   hooks.py   APIRouter(prefix="/hooks")
 *   schema     /api/v1/hooks/  and  /api/v1/hooks/{hook_id}
 *
 * So `/api/v1/hooks` was correct all along. AINative-Studio/core#11346 makes the
 * server answer both spellings, with the slashless form canonical — matching the
 * 2792 other collection routes that already omit the slash, against 60 that
 * require it.
 *
 * These tests therefore pin the slashless path and explicitly reject the
 * invented `/zerodb/` prefix.
 */

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// index.cjs is `main`, so CommonJS consumers depend on it too — both builds
// must agree.
const BUILDS = ["index.js", "index.cjs"];

function source(file) {
  // Strip comments so this block's own narrative neither satisfies nor trips
  // the assertions below.
  return readFileSync(join(root, file), "utf8")
    .split("\n")
    .filter((l) => {
      const t = l.trimStart();
      return !t.startsWith("*") && !t.startsWith("/*") && !t.startsWith("//");
    })
    .join("\n");
}

describe("hooks API path", () => {
  for (const file of BUILDS) {
    it(`${file} uses /api/v1/hooks`, () => {
      assert.match(
        source(file),
        /["'`]\/api\/v1\/hooks["'`]/,
        `${file} does not declare the /api/v1/hooks path`,
      );
    });

    it(`${file} does not use the invented /api/v1/zerodb/hooks prefix`, () => {
      assert.doesNotMatch(
        source(file),
        /\/api\/v1\/zerodb\/hooks/,
        `${file} uses /api/v1/zerodb/hooks, which does not exist — a nonsense ` +
          `sibling under /api/v1/zerodb/ returns identical status codes`,
      );
    });

    it(`${file} keeps the path constant free of a trailing slash`, () => {
      // A trailing slash on the shared constant yields /api/v1/hooks//{id} for
      // per-hook requests. The server accepts both collection spellings, so the
      // constant stays slash-free.
      assert.doesNotMatch(
        source(file),
        /["'`]\/api\/v1\/hooks\/["'`]/,
        `${file} has a trailing slash on the path constant`,
      );
    });
  }

  it("both builds agree on the path", () => {
    const paths = BUILDS.map((f) => {
      const m = source(f).match(/["'`](\/api\/v1\/[a-z/]*hooks)["'`]/);
      return m && m[1];
    });
    assert.equal(
      paths[0],
      paths[1],
      `index.js and index.cjs disagree: ${JSON.stringify(paths)}`,
    );
  });
});
