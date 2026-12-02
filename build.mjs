// Single-file build (used to publish the prototype as one page). `npm run build` uses Vite instead.
import { build } from '/opt/npm-tools/node_modules/esbuild/lib/main.js';
import fs from 'node:fs';
// keep the server's copy of the register rules identical to the app's (the server replays them on every save)
try { if (fs.existsSync('server/src')) fs.copyFileSync('src/data/regs.js', 'server/src/regs.mjs'); } catch (e) { console.warn('could not sync regs.mjs', e.message); }
const OUT = process.env.OUT || 'dist-single';
const out = await build({
  entryPoints: ['src/main.jsx'], bundle: true, minify: true, format: 'iife', write: false, outdir: OUT,
  define: { 'process.env.NODE_ENV': '"production"' }, loader: { '.css': 'css', '.jpg': 'dataurl' }, jsx: 'transform', logLevel: 'warning',
});
let js = '', css = '';
for (const f of out.outputFiles) { if (f.path.endsWith('.js')) js = f.text; else if (f.path.endsWith('.css')) css = f.text; }
css = css.replace(/@tailwind[^;]*;/g, '');
js = js.replace(/<\/script/g, '<\\/script');
const head = fs.readFileSync('index.html', 'utf8').replace('<script type="module" src="/src/main.jsx"></script>', '');
const page = head.replace('</head>', () => `<style>${css}</style></head>`).replace('</body>', () => `<script>${js}</script></body>`);
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(OUT + '/index.html', page);
// installable app: manifest, icons and service worker sit beside index.html
try { for (const f of fs.readdirSync('public')) fs.copyFileSync('public/' + f, OUT + '/' + f); } catch (e) { console.warn('could not copy public files', e.message); }
// stamp the service worker with this build, so people are offered the update whenever the app changes
try { const { createHash } = await import('node:crypto'); const v = 'fv-' + createHash('sha1').update(page).digest('hex').slice(0, 8); fs.writeFileSync(OUT + '/sw.js', fs.readFileSync(OUT + '/sw.js', 'utf8').replace(/const VERSION = '[^']*';/, `const VERSION = '${v}';`)); } catch (e) { console.warn('could not stamp sw.js', e.message); }
// artifact variant: no doctype/html/head/body wrappers
const frag = `<meta name="claude:viewport-fit-sides" content="cover">\n<title>FoodVerse</title>\n<link rel="preconnect" href="https://fonts.googleapis.com">\n<link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Fredoka:wght@500;600;700&family=Nunito:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,500;1,600;1,700&family=Fraunces:opsz,wght@9..144,600;9..144,700&family=Nunito+Sans:wght@400;600;700&family=Lexend:wght@500;600;700&family=Atkinson+Hyperlegible:wght@400;700&family=Sora:wght@600;700&family=DM+Sans:wght@400;500;700&family=Playfair+Display:wght@600;700&family=Source+Sans+3:wght@400;600;700&family=Manrope:wght@600;700;800&family=Inter:wght@400;500;600;700&family=Baloo+2:wght@600;700&family=Caveat:wght@600;700&family=Lilita+One&family=Quicksand:wght@400;500;600;700&family=Archivo+Black&family=Barlow:wght@400;500;600;700&family=Young+Serif&family=Literata:wght@400;500;700&display=swap" rel="stylesheet">\n<style>${css}</style>\n<div id="root"></div>\n<script>${js}</script>\n`;
fs.writeFileSync(OUT + '/artifact.html', frag);
// ready-to-upload folder for Cloudflare Pages (drag and drop this folder)
try { fs.rmSync('deploy-site', { recursive: true, force: true }); fs.mkdirSync('deploy-site'); for (const f of fs.readdirSync(OUT)) if (f !== 'artifact.html') fs.copyFileSync(OUT + '/' + f, 'deploy-site/' + f); } catch (e) { console.warn('could not write deploy-site', e.message); }
console.log('built', (page.length / 1024).toFixed(0) + ' KB');
