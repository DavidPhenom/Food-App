// Single-file build (used to publish the prototype as one page). `npm run build` uses Vite instead.
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const OUT = process.env.OUT || 'dist-single';
const out = await build({
  entryPoints: ['src/main.jsx'], bundle: true, minify: true, format: 'iife', write: false, outdir: OUT,
  define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'css' }, jsx: 'transform', logLevel: 'warning',
});
let js = '', css = '';
for (const f of out.outputFiles) { if (f.path.endsWith('.js')) js = f.text; else if (f.path.endsWith('.css')) css = f.text; }
css = css.replace(/@tailwind[^;]*;/g, '');
js = js.replace(/<\/script/g, '<\\/script');
const head = fs.readFileSync('index.html', 'utf8').replace('<script type="module" src="/src/main.jsx"></script>', '');
const page = head.replace('</head>', `<style>${css}</style></head>`).replace('</body>', `<script>${js}</script></body>`);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(OUT + '/index.html', page);
// artifact variant: no doctype/html/head/body wrappers
const frag = `<meta name="claude:viewport-fit-sides" content="cover">\n<title>FoodVerse</title>\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,700;12..96,800&family=Figtree:wght@400;500;600;700&display=swap" rel="stylesheet">\n<style>${css}</style>\n<div id="root"></div>\n<script>${js}</script>\n`;
fs.writeFileSync(OUT + '/artifact.html', frag);
console.log('built', (page.length / 1024).toFixed(0) + ' KB');
