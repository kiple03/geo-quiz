// Compresses the built site's text files once, next to the originals (`x.js.br`, `x.js.gz`):
// Caddy sends those (`precompressed` in the Caddyfile) instead of compressing every file
// again for every visitor, which took gigabytes of memory with a few hundred at once.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { brotliCompressSync, gzipSync } from 'node:zlib';

const TEXT = /\.(css|html|js|json|svg|txt|webmanifest|xml)$/;
// Caddy's own `encode` leaves smaller ones alone, too.
const MIN_BYTES = 512;

const folder = process.argv[2];
const files = readdirSync(folder, { recursive: true }).filter((file) => TEXT.test(file));
if (files.length === 0) throw new Error(`Nothing to compress in ${folder}`);
let compressed = 0;
for (const file of files) {
  const path = join(folder, file);
  const content = readFileSync(path);
  if (content.length < MIN_BYTES) continue;
  writeFileSync(`${path}.br`, brotliCompressSync(content));
  writeFileSync(`${path}.gz`, gzipSync(content, { level: 9 }));
  compressed += 1;
}
console.log(`Compressed ${compressed} of ${files.length} files`);
