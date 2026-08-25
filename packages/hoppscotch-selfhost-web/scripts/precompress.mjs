#!/usr/bin/env node
// Generate gzip + brotli siblings for compressible static build outputs so the
// web server (Caddy `file_server ... precompressed`) can serve them without
// compressing on the fly.
//
// index.html is deliberately excluded: it is rewritten at container start by
// prod_run.mjs (import-meta-env substitution), which would make prebuilt
// siblings stale. Caddy falls back to serving it uncompressed (or via a
// runtime `encode` directive when configured).
import { promises as fs } from "node:fs"
import { join, extname } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"
import zlib from "node:zlib"

const gzip = promisify(zlib.gzip)
const brotli = promisify(zlib.brotliCompress)

const DIST = fileURLToPath(new URL("../dist", import.meta.url))
const COMPRESSIBLE = new Set([
  ".js",
  ".mjs",
  ".css",
  ".svg",
  ".json",
  ".webmanifest",
  ".xml",
  ".txt",
  ".ttf",
])
const MIN_BYTES = 1024

async function* walk(dir) {
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(path)
    else yield path
  }
}

let files = 0
let rawTotal = 0
let brTotal = 0

for await (const path of walk(DIST)) {
  const ext = extname(path)
  if (!COMPRESSIBLE.has(ext)) continue
  if (path.endsWith(".map")) continue

  const raw = await fs.readFile(path)
  if (raw.length < MIN_BYTES) continue

  const [gz, br] = await Promise.all([
    gzip(raw, { level: zlib.constants.Z_BEST_COMPRESSION }),
    brotli(raw, {
      params: {
        [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
        [zlib.constants.BROTLI_PARAM_SIZE_HINT]: raw.length,
      },
    }),
  ])

  // Only keep siblings that actually save bytes
  if (gz.length < raw.length) await fs.writeFile(`${path}.gz`, gz)
  if (br.length < raw.length) await fs.writeFile(`${path}.br`, br)

  files += 1
  rawTotal += raw.length
  brTotal += Math.min(br.length, raw.length)
}

console.log(
  `precompress: ${files} files, ${(rawTotal / 1048576).toFixed(1)}MB raw -> ${(brTotal / 1048576).toFixed(1)}MB brotli`
)
