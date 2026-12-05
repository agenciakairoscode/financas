// Abre o painel no computador (http://localhost:3000), igual ao do GitHub Pages.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, extname, normalize } from 'node:path';
import { RAIZ, ARQ_DADOS } from './armazem.js';

const DOCS = join(RAIZ, 'docs');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.enc': 'application/octet-stream' };
const PORTA = Number(process.env.PORTA || 3000);

createServer(async (req, res) => {
  let caminho = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (caminho === '/') caminho = '/index.html';
  const arquivo = caminho === '/dados.enc' ? ARQ_DADOS : normalize(join(DOCS, caminho));
  if (caminho !== '/dados.enc' && !arquivo.startsWith(DOCS)) { res.writeHead(403).end(); return; }
  try {
    const corpo = await readFile(arquivo);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(arquivo)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(corpo);
  } catch { res.writeHead(404).end('Não encontrado'); }
}).listen(PORTA, '127.0.0.1', () => console.log(`Painel: http://localhost:${PORTA}`));
