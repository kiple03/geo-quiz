// Writes the Content-Security-Policy for the built index.html (ADR 0033), as a line the
// Caddyfile imports: everything from this site only, and no inline script but the page's
// own (it sets the theme before the first paint), allowed by its hash.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const html = readFileSync(process.argv[2], 'utf8');
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(([, script]) => script);
if (inline.length !== 1) throw new Error(`Expected 1 inline script, found ${inline.length}`);
const hashes = inline.map(
  (script) => `'sha256-${createHash('sha256').update(script).digest('base64')}'`,
);

const policy = [
  "default-src 'self'",
  `script-src 'self' ${hashes.join(' ')}`,
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ');
console.log(`header >Content-Security-Policy "${policy}"`);
