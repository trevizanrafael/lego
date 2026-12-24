#!/usr/bin/env node
/**
 * npm start            -> jogo + painel /configs (server.py); sem Python, cai no servidor estático
 * npm run preview      -> serve o build de produção (dist/)
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { startStaticServer } from './static-server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 5173);
const dist = process.argv.includes('--dist');

function findPython() {
  for (const cmd of ['python3', 'python', 'py']) {
    const r = spawnSync(cmd, ['-c', 'import sys; sys.exit(0 if sys.version_info >= (3, 8) else 1)']);
    if (!r.error && r.status === 0) return cmd;
  }
  return null;
}

const python = dist ? null : findPython();
if (python) {
  const child = spawn(python, [path.join(ROOT, 'server.py')], { stdio: 'inherit' });
  child.on('exit', (code) => process.exit(code ?? 0));
} else {
  const dir = dist ? path.join(ROOT, 'dist') : ROOT;
  if (dist && !fs.existsSync(path.join(dir, 'index.html'))) {
    console.error('Pasta dist/ não existe. Rode primeiro: npm run build');
    process.exit(1);
  }
  if (!dist) console.log('Python 3 não encontrado: o jogo roda normal, mas importar músicas do YouTube em /configs fica desligado.');
  try {
    const { url } = await startStaticServer(dir, port);
    console.log(`Jogo: ${url}/`);
  } catch (err) {
    console.error(err.code === 'EADDRINUSE' ? `A porta ${port} já está em uso. Tente: PORT=5174 npm start` : err);
    process.exit(1);
  }
}
