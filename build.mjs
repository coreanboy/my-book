// 모든 코드와 글꼴을 HTML 파일 하나로 묶습니다.
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync, cpSync } from 'node:fs';
const woff2Only = { name: 'woff2-only', setup(b) {
  b.onLoad({ filter: /@fontsource.*\.css$/ }, a => ({
    contents: readFileSync(a.path, 'utf8').replace(/,\s*url\([^)]*\.woff\)\s*format\(['"]woff['"]\)/g, ''),
    loader: 'css', resolveDir: a.path.replace(/\/[^/]*$/, '') }));
} };
const reader = { name: 'reader', setup(b) {
  b.onResolve({ filter: /^virtual:reader$/ }, a => ({ path: a.path, namespace: 'v' }));
  b.onLoad({ filter: /.*/, namespace: 'v' }, async () => ({ loader: 'text', contents:
    (await build({ entryPoints: ['src/reader.js'], bundle: true, minify: !process.env.DEV, write: false, format: 'iife', target: ['chrome100', 'safari15.4'], charset: 'utf8' })).outputFiles[0].text.replaceAll('</script', '<\\/script') }));
  b.onResolve({ filter: /\.css\.txt$/ }, a => ({ path: process.cwd() + '/src/' + a.path.replace('./', '').replace('.txt', ''), namespace: 'rc' }));
  b.onLoad({ filter: /.*/, namespace: 'rc' }, a => ({ loader: 'text', contents: readFileSync(a.path, 'utf8') }));
} };
const r = await build({ entryPoints: ['src/main.js'], bundle: true, minify: !process.env.DEV, write: false, outdir: 'out',
  target: ['chrome111', 'safari16.4'], charset: 'utf8', loader: { '.woff2': 'dataurl' }, plugins: [woff2Only, reader] });
const js = r.outputFiles.find(f => f.path.endsWith('.js')).text.replaceAll('</script', '<\\/script');
const css = r.outputFiles.find(f => f.path.endsWith('.css')).text;
const html = readFileSync('src/index.html', 'utf8')
  .replace('<!--CSS-->', () => `<style>${css}</style>`).replace('<!--JS-->', () => `<script>${js}</script>`);
mkdirSync('dist', { recursive: true });
writeFileSync('dist/my-book.html', html);
// GitHub Pages용: 브라우저에서 '앱 설치'를 할 수 있습니다.
cpSync('web', 'dist/web', { recursive: true });
writeFileSync('dist/web/index.html', html.replace('</title>', `</title>\n<link rel="manifest" href="manifest.webmanifest"><link rel="icon" href="icon-192.png"><link rel="apple-touch-icon" href="icon-192.png"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-title" content="My Book"><meta name="theme-color" content="#c5d8d3">\n<script>navigator.serviceWorker?.register('sw.js')</script>`));
console.log((html.length / 1e6).toFixed(1) + ' MB');
