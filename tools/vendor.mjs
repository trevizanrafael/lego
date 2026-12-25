#!/usr/bin/env node
/**
 * Copia para `vendor/` tudo que o jogo precisa de terceiros, para ele rodar sem CDN e sem internet:
 *   vendor/three/three.module.min.js + addons usados (com dependências internas)
 *   vendor/fonts/*.woff2 + fonts.css (Teko, Chakra Petch, JetBrains Mono, Inter)
 * Uso: npm run vendor            (Three.js a partir de node_modules)
 *      npm run vendor -- --fonts (também baixa as fontes de novo do Google Fonts)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const THREE_DIR = path.join(ROOT, 'node_modules', 'three');
const OUT = path.join(ROOT, 'vendor');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith('.js')) out.push(p);
  }
  return out;
}

function vendorThree() {
  const outThree = path.join(OUT, 'three');
  fs.rmSync(outThree, { recursive: true, force: true });
  fs.mkdirSync(outThree, { recursive: true });
  fs.copyFileSync(path.join(THREE_DIR, 'build', 'three.module.min.js'), path.join(outThree, 'three.module.min.js'));
  fs.copyFileSync(path.join(THREE_DIR, 'LICENSE'), path.join(outThree, 'LICENSE'));

  const pending = [];
  for (const file of [...walk(path.join(ROOT, 'src')), ...walk(path.join(ROOT, 'configs'))]) {
    for (const m of fs.readFileSync(file, 'utf8').matchAll(/three\/addons\/([^'"]+)/g)) pending.push(m[1]);
  }
  const done = new Set();
  while (pending.length) {
    const rel = pending.pop();
    if (done.has(rel)) continue;
    done.add(rel);
    const code = fs.readFileSync(path.join(THREE_DIR, 'examples', 'jsm', rel), 'utf8');
    const dest = path.join(outThree, 'addons', rel);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, code);
    for (const m of code.matchAll(/from\s+['"](\.[^'"]+)['"]/g)) pending.push(path.posix.join(path.posix.dirname(rel), m[1]));
  }
  console.log(`[vendor] three + ${done.size} addons`);
}

async function vendorFonts() {
  const url = 'https://fonts.googleapis.com/css2?family=Chakra+Petch:ital,wght@0,600;0,700;1,700&family=Inter:wght@500;600;700&family=JetBrains+Mono:wght@700;800&family=Teko:wght@600;700&display=swap';
  const ua = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0 Safari/537.36';
  const css = await (await fetch(url, { headers: { 'User-Agent': ua } })).text();
  const outFonts = path.join(OUT, 'fonts');
  fs.rmSync(outFonts, { recursive: true, force: true });
  fs.mkdirSync(outFonts, { recursive: true });
  const blocks = [];
  const files = new Map();
  for (const m of css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*\{[^}]+\})/g)) {
    if (m[1] !== 'latin' && m[1] !== 'latin-ext') continue;
    const src = m[2].match(/url\((https:[^)]+)\)/)[1];
    if (!files.has(src)) {
      const family = m[2].match(/font-family:\s*'([^']+)'/)[1].toLowerCase().replace(/\s+/g, '-');
      const name = `${family}-${m[1]}-${files.size}.woff2`;
      files.set(src, name);
      fs.writeFileSync(path.join(outFonts, name), Buffer.from(await (await fetch(src)).arrayBuffer()));
    }
    blocks.push(m[2].replace(src, `./${files.get(src)}`));
  }
  fs.writeFileSync(path.join(outFonts, 'fonts.css'), `/* Fontes locais sob SIL Open Font License 1.1 (gerado por tools/vendor.mjs) */\n${blocks.join('\n')}\n`);
  console.log(`[vendor] ${files.size} arquivos de fonte`);
}

vendorThree();
if (process.argv.includes('--fonts')) await vendorFonts();
