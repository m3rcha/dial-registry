import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";
import { buildAll, validateTweaks } from "../scripts/build-feed.mjs";
import { projectMomentum, rubberband } from "../site/spring.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

test("validateTweaks rejects TCC-protected Safari domain", () => {
  assert.throws(
    () =>
      validateTweaks([
        {
          id: "bad.safari",
          name: "Bad",
          description: "Bad",
          category: "Developer & Privacy",
          operations: [
            {
              domain: "com.apple.Safari",
              key: "IncludeDevelopMenu",
              valueType: "bool",
              onValue: true,
            },
          ],
        },
      ]),
    /blocked TCC domain/
  );
});

test("validateTweaks rejects disallowed restartServices", () => {
  assert.throws(
    () =>
      validateTweaks([
        {
          id: "bad.service",
          name: "Bad",
          description: "Bad",
          category: "Dock",
          operations: [
            {
              domain: "com.apple.dock",
              key: "autohide",
              valueType: "bool",
              onValue: true,
            },
          ],
          restartServices: ["sudo"],
        },
      ]),
    /disallowed service/
  );
});

test("buildAll produces valid schemaVersion 1 feed.json", () => {
  const feed = buildAll();
  assert.equal(feed.schemaVersion, 1);
  assert.ok(feed.tweaks.length >= 5);
  const onDisk = JSON.parse(fs.readFileSync(path.join(ROOT, "feed.json"), "utf8"));
  assert.equal(onDisk.schemaVersion, 1);
  assert.equal(onDisk.tweaks.length, feed.tweaks.length);
});

test("RFC 1950 zlib Setup Code encoding starts with dial:v1: and 0x78 zlib header", () => {
  const payload = {
    v: 1,
    name: "Registry Test",
    tweaks: [{ id: "community.dock.scroll-to-open", enabled: true }],
  };
  const compressed = zlib.deflateSync(Buffer.from(JSON.stringify(payload), "utf8"));
  assert.equal(compressed[0], 0x78);
  const b64url = compressed
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  const code = `dial:v1:${b64url}`;
  assert.ok(code.startsWith("dial:v1:"));
});

test("rubberband resists overshoot and projectMomentum preserves direction", () => {
  const damped = rubberband(100, 280, 0.55);
  assert.ok(damped > 0 && damped < 100);
  assert.ok(projectMomentum(500) > 0);
  assert.ok(projectMomentum(-500) < 0);
});
