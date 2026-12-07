import { createRequire } from 'module';
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'fs';
import { createHash } from 'crypto';
const require = createRequire(import.meta.url);
const NM = process.env.NM || '/opt/npm-tools/node_modules';
const esbuild = require(NM + '/esbuild');
const sharp = require(NM + '/sharp');
mkdirSync('dist/pwa', { recursive: true });
const out = await esbuild.build({ entryPoints: ['src/ui/main.js'], bundle: true, write: false, minify: true, format: 'iife', platform: 'browser', target: ['chrome109', 'safari16', 'firefox115'], nodePaths: [NM], charset: 'utf8', legalComments: 'eof', define: { 'import.meta.url': '"https://app.invalid/"' }, external: ['fs', 'path', 'url', 'module', 'canvas'] });
const js = out.outputFiles[0].text, css = readFileSync('src/styles.css', 'utf8');
const hash = s => createHash('sha256').update(s).digest('base64');
const page = ({ head, style, script, csp }) => `<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#047857">
<title>Minha Vida Financeira</title>
${head}${style}
</head>
<body>
<div id="app"></div><dialog id="modal"></dialog><div id="toasts" role="status" aria-live="polite"></div>
<noscript>Ative o JavaScript para usar o app.</noscript>
${script}
</body>
</html>`;
/* CSP: o app não consegue se conectar a nenhum servidor externo */
const base = "default-src 'none'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; form-action 'none'; base-uri 'none'; object-src 'none'";
writeFileSync('dist/pwa/app.js', js); writeFileSync('dist/pwa/app.css', css);
writeFileSync('dist/pwa/index.html', page({ csp: `${base}; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' https://*.supabase.co; worker-src 'self' blob:; manifest-src 'self'`, head: '<link rel="manifest" href="manifest.webmanifest">\n<link rel="icon" href="icon-192.png">\n<link rel="apple-touch-icon" href="icon-192.png">\n', style: '<link rel="stylesheet" href="app.css">', script: '<script src="app.js"></script>' }));
for (const s of [192, 512]) await sharp('static/icon.svg').resize(s, s).png().toFile(`dist/pwa/icon-${s}.png`);
copyFileSync('static/manifest.webmanifest', 'dist/pwa/manifest.webmanifest');
const version = createHash('sha256').update(js + css).digest('hex').slice(0, 10);
writeFileSync('dist/pwa/sw.js', `const CACHE='mvf-${version}';
const FILES=['./','index.html','app.js','app.css','manifest.webmanifest','icon-192.png','icon-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(k=>Promise.all(k.filter(n=>n.startsWith('mvf-')&&n!==CACHE).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.match(e.request,{ignoreSearch:true}).then(r=>r||fetch(e.request).catch(()=>caches.match('index.html'))))});
self.addEventListener('notificationclick',e=>{e.notification.close();e.waitUntil(self.clients.openWindow('./'))});
`);
/* versão em arquivo único, para abrir direto no computador */
const icon = 'data:image/png;base64,' + (await sharp('static/icon.svg').resize(96, 96).png().toBuffer()).toString('base64');
const inline = `globalThis.MVF_ICON=${JSON.stringify(icon)};\n` + js.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
writeFileSync('dist/MinhaVidaFinanceira.html', page({ csp: `${base}; script-src 'sha256-${hash('\n' + inline + '\n')}' 'wasm-unsafe-eval'; connect-src 'none'`, head: '', style: `<style>\n${css}\n</style>`, script: `<script>\n${inline}\n</script>` }));
/* prévia para visualização: abre direto na demonstração */
writeFileSync('dist/Previa-demonstracao.html', page({ csp: `${base}; script-src 'unsafe-inline'; connect-src 'none'`, head: '', style: `<style>\n${css}\n</style>`, script: `<script>\nglobalThis.MVF_PREVIEW=true;\n${inline}\n</script>` }));
console.log('ok', version, (js.length / 1e6).toFixed(2) + ' MB');
