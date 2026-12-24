#!/usr/bin/env node
/** Gera `dist/`: jogo empacotado e minificado, pronto para qualquer hospedagem estática. */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const { version } = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));

fs.rmSync(DIST, { recursive: true, force: true });
fs.mkdirSync(path.join(DIST, 'assets'), { recursive: true });

const vendorAlias = {
  name: 'three-local',
  setup(b) {
    b.onResolve({ filter: /^three$/ }, () => ({ path: path.join(ROOT, 'vendor/three/three.module.min.js') }));
    b.onResolve({ filter: /^three\/addons\// }, (a) => ({ path: path.join(ROOT, 'vendor/three/addons', a.path.slice('three/addons/'.length)) }));
    // Cache-bust `?v=` do modo de desenvolvimento não faz sentido no pacote
    b.onResolve({ filter: /\.(css|js)\?v=/ }, (a) => ({ path: path.resolve(a.resolveDir, a.path.split('?')[0]) }));
  }
};

async function bundle(entry, name, ext) {
  const res = await build({
    entryPoints: [path.join(ROOT, entry)], bundle: true, minify: true, write: false, format: 'esm',
    target: ['es2020'], legalComments: 'none', external: ['*.woff2'], plugins: [vendorAlias], outfile: `out${ext}`
  });
  const data = res.outputFiles[0].contents;
  const file = `${name}.${createHash('sha256').update(data).digest('hex').slice(0, 10)}${ext}`;
  fs.writeFileSync(path.join(DIST, 'assets', file), data);
  console.log(`[build] assets/${file} ${(data.length / 1024).toFixed(0)} KB`);
  return `assets/${file}`;
}

const [js, css, cfgJs, cfgCss] = await Promise.all([
  bundle('src/main.js', 'game', '.js'), bundle('style.css', 'game', '.css'),
  bundle('configs/configs.js', 'configs', '.js'), bundle('configs/configs.css', 'configs', '.css')
]);

function replaceOnce(html, pattern, value) {
  if (!pattern.test(html)) throw new Error(`[build] trecho não encontrado no HTML: ${pattern}`);
  return html.replace(pattern, value);
}

let html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
html = replaceOnce(html, /\s*<script type="importmap">[\s\S]*?<\/script>/, '');
html = replaceOnce(html, /\.\/style\.css\?v=[\w]+/, `./${css}`);
html = replaceOnce(html, /\.\/src\/main\.js\?v=[\w]+/, `./${js}`);
fs.writeFileSync(path.join(DIST, 'index.html'), html);

let cfg = fs.readFileSync(path.join(ROOT, 'configs/index.html'), 'utf8');
cfg = replaceOnce(cfg, /\/configs\/configs\.css\?v=[\w]+/, `../${cfgCss}`);
cfg = replaceOnce(cfg, /\/configs\/configs\.js\?v=[\w]+/, `../${cfgJs}`);
cfg = cfg.replace(/href="\/(vendor|icon)/g, 'href="../$1');
fs.mkdirSync(path.join(DIST, 'configs'));
fs.writeFileSync(path.join(DIST, 'configs/index.html'), cfg);

fs.cpSync(path.join(ROOT, 'vendor/fonts'), path.join(DIST, 'vendor/fonts'), { recursive: true });
fs.mkdirSync(path.join(DIST, 'vendor/three'), { recursive: true });
fs.copyFileSync(path.join(ROOT, 'vendor/three/LICENSE'), path.join(DIST, 'vendor/three/LICENSE'));
for (const f of ['icon.svg', 'manifest.webmanifest']) fs.copyFileSync(path.join(ROOT, f), path.join(DIST, f));
console.log(`[build] dist/ pronto (v${version})`);
