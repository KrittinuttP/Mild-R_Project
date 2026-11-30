/**
 * Downloads event archive images listed in doc/research/mild-r-event-assets.json
 * (`remoteUrl`) into public/assets/events/archive (gitignored), checking sha256.
 * Run before `npm run events:gallery` when a new collection was added.
 *
 *   npm run events:fetch -- [--event=<collection id>]
 *
 * Files that already exist are skipped. Needs network (pbs.twimg.com).
 */
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

type ManifestImage = { path: string; sha256: string; remoteUrl?: string };
type Manifest = {
  collections: { id: string; sources: { images: ManifestImage[] }[] }[];
};

const ROOT = process.cwd();
const MANIFEST = path.join(ROOT, "doc/research/mild-r-event-assets.json");
const only = process.argv.find((a) => a.startsWith("--event="))?.slice("--event=".length);

async function main() {
  const manifest = JSON.parse(await readFile(MANIFEST, "utf8")) as Manifest;
  const collections = manifest.collections.filter((c) => !only || c.id === only);
  if (only && collections.length === 0) throw new Error(`No collection "${only}" in the manifest`);

  let saved = 0;
  let skipped = 0;
  let failed = 0;
  for (const collection of collections) {
    for (const image of collection.sources.flatMap((s) => s.images)) {
      const target = path.join(ROOT, "public", image.path);
      if (existsSync(target)) {
        skipped += 1;
        continue;
      }
      if (!image.remoteUrl) continue;
      try {
        const res = await fetch(image.remoteUrl);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const buf = Buffer.from(await res.arrayBuffer());
        const hash = createHash("sha256").update(buf).digest("hex");
        if (hash !== image.sha256) throw new Error(`sha256 mismatch (got ${hash})`);
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, buf);
        saved += 1;
        console.log(`saved  ${image.path}`);
      } catch (err) {
        failed += 1;
        console.error(`failed ${image.path}: ${err instanceof Error ? err.message : err}`);
      }
    }
  }
  console.log(`done: saved ${saved}, already there ${skipped}, failed ${failed}`);
  if (failed > 0) process.exitCode = 1;
}

void main();
