// Bundles the server together with the shared contract engine (src/engine) into one file, so the browser app and the
// server run exactly the same pricing, clause, hash and allergen code. Needs esbuild (npm i).
import fs from 'node:fs';
let esbuild;
try { esbuild = await import('esbuild'); } catch { esbuild = await import('/opt/npm-tools/node_modules/esbuild/lib/main.js'); }
fs.mkdirSync('dist', { recursive: true });
await esbuild.build({ entryPoints: ['src/server.mjs'], bundle: true, platform: 'node', format: 'esm', target: 'node20', outfile: 'dist/server.mjs', logLevel: 'warning', banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" } });
console.log('built dist/server.mjs');
