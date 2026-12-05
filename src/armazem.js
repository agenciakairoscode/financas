// Onde os dados ficam: tudo criptografado dentro do próprio repositório.
//   docs/dados.enc     lançamentos, contas e contas a pagar (senha do painel)
//   estado/sessao.enc  login do WhatsApp (chave da sessão)
import { readFileSync, writeFileSync, existsSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tmpdir } from 'node:os';
import { randomBytes } from 'node:crypto';
import { cifrar, decifrar } from './cripto.js';
import { dadosNovos } from '../docs/financas.js';

export const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..');
export const ARQ_DADOS = process.env.ARQ_DADOS || join(RAIZ, 'docs', 'dados.enc');
export const ARQ_SESSAO = process.env.ARQ_SESSAO || join(RAIZ, 'estado', 'sessao.enc');

// valoresIniciais: saldos e limites (só usados quando ainda não há dados)
export function carregarDados(senha, valoresIniciais = {}) {
  if (!existsSync(ARQ_DADOS)) return dadosNovos(undefined, valoresIniciais);
  return decifrar(readFileSync(ARQ_DADOS, 'utf8'), senha);
}

export function salvarDados(dados, senha) {
  mkdirSync(dirname(ARQ_DADOS), { recursive: true });
  writeFileSync(ARQ_DADOS, cifrar(dados, senha));
}

// Abre a sessão do WhatsApp numa pasta temporária (o Baileys precisa de arquivos)
export function abrirSessao(chave) {
  const pasta = join(tmpdir(), 'wa-sessao-' + randomBytes(6).toString('hex'));
  mkdirSync(pasta, { recursive: true });
  if (existsSync(ARQ_SESSAO)) {
    const arquivos = decifrar(readFileSync(ARQ_SESSAO, 'utf8'), chave);
    for (const [nome, conteudo] of Object.entries(arquivos)) writeFileSync(join(pasta, nome), conteudo, 'utf8');
  }
  return pasta;
}

export function guardarSessao(pasta, chave) {
  const arquivos = {};
  for (const nome of readdirSync(pasta)) arquivos[nome] = readFileSync(join(pasta, nome), 'utf8');
  if (!arquivos['creds.json']) throw new Error('Sessão sem creds.json, nada para guardar');
  mkdirSync(dirname(ARQ_SESSAO), { recursive: true });
  // a chave já é aleatória e longa: poucas iterações bastam
  writeFileSync(ARQ_SESSAO, cifrar(arquivos, chave, 10000));
}

export function apagarPasta(pasta) {
  try { rmSync(pasta, { recursive: true, force: true }); } catch {}
}
