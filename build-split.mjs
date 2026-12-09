// Split build: the sign-in app loads first; the admin console and each role's app download on first use.
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
const OUT = process.env.OUT || 'dist-split';
fs.rmSync(OUT, { recursive: true, force: true });
const r = await build({ entryPoints: ['src/main.jsx'], bundle: true, minify: true, format: 'esm', splitting: true, outdir: OUT, entryNames: 'app', chunkNames: 'chunk-[hash]', metafile: true,
  define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'css', '.jpg': 'dataurl' }, jsx: 'transform', logLevel: 'warning' });
let css = fs.readFileSync(OUT + '/app.css', 'utf8').replace(/@tailwind[^;]*;/g, ''); fs.writeFileSync(OUT + '/app.css', css);
const head = fs.readFileSync('index.html', 'utf8').replace('<script type="module" src="/src/main.jsx"></script>', '').replace('</head>', '<link rel="stylesheet" href="app.css"></head>').replace('</body>', '<script type="module" src="app.js"></script></body>');
fs.writeFileSync(OUT + '/index.html', head);
const sz = f => fs.statSync(OUT + '/' + f).size;
const files = fs.readdirSync(OUT).filter(f => f.endsWith('.js'));
console.log(files.map(f => f + ' ' + (sz(f) / 1024).toFixed(0) + ' KB').join('\n'));
