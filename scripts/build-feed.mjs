import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

export const VALID_CATEGORIES = new Set([
  "Dock",
  "Finder",
  "Window & Mission Control",
  "Screenshots",
  "Keyboard & Input",
  "Trackpad & Mouse",
  "Menu Bar & Desktop",
  "Animations & Performance",
  "Developer & Privacy",
]);

export const VALID_VALUE_TYPES = new Set(["bool", "int", "double", "string"]);
export const ALLOWED_SERVICES = new Set([
  "Dock",
  "Finder",
  "SystemUIServer",
  "ControlCenter",
  "WindowManager",
  "cfprefsd",
]);
export const BLOCKED_DOMAINS = new Set(["com.apple.Safari"]);

export function validateTweaks(tweaks) {
  if (!Array.isArray(tweaks)) {
    throw new Error("Tweaks payload must be a JSON array.");
  }

  const seenIDs = new Set();

  for (const tweak of tweaks) {
    if (!tweak || typeof tweak !== "object") {
      throw new Error("Each tweak must be an object.");
    }
    if (!tweak.id || typeof tweak.id !== "string") {
      throw new Error("Tweak is missing string 'id'.");
    }
    if (seenIDs.has(tweak.id)) {
      throw new Error(`Duplicate tweak id: ${tweak.id}`);
    }
    seenIDs.add(tweak.id);

    if (!tweak.name || !tweak.description) {
      throw new Error(`Tweak ${tweak.id} must have name and description.`);
    }
    if (!VALID_CATEGORIES.has(tweak.category)) {
      throw new Error(`Tweak ${tweak.id} has invalid category: ${tweak.category}`);
    }
    if (!Array.isArray(tweak.operations) || tweak.operations.length === 0) {
      throw new Error(`Tweak ${tweak.id} must define at least one operation.`);
    }

    const paramIDs = new Set((tweak.parameters ?? []).map((p) => p.id));

    for (const op of tweak.operations) {
      if (!op.domain || !op.key) {
        throw new Error(`Tweak ${tweak.id} has operation missing domain or key.`);
      }
      if (BLOCKED_DOMAINS.has(op.domain)) {
        throw new Error(`Tweak ${tweak.id} uses blocked TCC domain: ${op.domain}`);
      }
      if (!VALID_VALUE_TYPES.has(op.valueType)) {
        throw new Error(`Tweak ${tweak.id} has invalid valueType: ${op.valueType}`);
      }
      if (op.onValue === undefined) {
        throw new Error(`Tweak ${tweak.id} operation ${op.key} missing onValue.`);
      }
      if (op.parameterID && !paramIDs.has(op.parameterID)) {
        throw new Error(`Tweak ${tweak.id} references unknown parameterID: ${op.parameterID}`);
      }
    }

    for (const svc of tweak.restartServices ?? []) {
      if (!ALLOWED_SERVICES.has(svc)) {
        throw new Error(`Tweak ${tweak.id} references disallowed service: ${svc}`);
      }
    }
  }
}

export function buildAll() {
  const tweaksDir = path.join(ROOT, "tweaks");
  const files = fs
    .readdirSync(tweaksDir)
    .filter((f) => f.endsWith(".json"))
    .sort();

  const communityTweaks = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(tweaksDir, file), "utf8");
    const parsed = JSON.parse(raw);
    communityTweaks.push(...parsed);
  }

  validateTweaks(communityTweaks);

  const feed = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString().replace(/\.\d{3}Z$/, "Z"),
    tweaks: communityTweaks.map((t) => ({ ...t, source: "community" })),
  };

  fs.writeFileSync(path.join(ROOT, "feed.json"), JSON.stringify(feed, null, 2) + "\n", "utf8");

  // Also refresh site/data/community.json so the static web app stays in sync
  const siteDataDir = path.join(ROOT, "site", "data");
  fs.mkdirSync(siteDataDir, { recursive: true });
  fs.writeFileSync(
    path.join(siteDataDir, "community.json"),
    JSON.stringify(feed.tweaks, null, 2) + "\n",
    "utf8"
  );

  return feed;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const feed = buildAll();
  console.log(`Validated and built feed.json (${feed.tweaks.length} community tweaks).`);
}
