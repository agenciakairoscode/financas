// Cadastra SENHA_PAINEL e CHAVE_SESSAO nos Secrets do GitHub a partir do config.local.json
// e sobe a sessão e os dados criptografados. Rode você mesmo: node src/subir-segredos.js
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { RAIZ, ARQ_SESSAO, ARQ_DADOS } from './armazem.js';

const GH = process.env.GH || 'C:\\Program Files\\GitHub CLI\\gh.exe';
const REPO = process.env.REPO || 'agenciakairoscode/financas';
const cfg = JSON.parse(readFileSync(join(RAIZ, 'config.local.json'), 'utf8'));
if (!existsSync(ARQ_SESSAO) || !existsSync(ARQ_DADOS)) { console.error('Rode o CONECTAR.bat primeiro.'); process.exit(1); }

for (const [nome, valor] of [['SENHA_PAINEL', cfg.senhaPainel], ['CHAVE_SESSAO', cfg.chaveSessao]]) {
  // o valor vai pela entrada padrão: não aparece na tela nem no histórico
  const r = spawnSync(GH, ['secret', 'set', nome, '--repo', REPO], { input: valor, stdio: ['pipe', 'inherit', 'inherit'] });
  if (r.status !== 0) { console.error(`Falhou ao cadastrar ${nome}`); process.exit(1); }
}

const git = (...a) => { const r = spawnSync('git', a, { cwd: RAIZ, stdio: 'inherit' }); if (r.status !== 0) process.exit(1); };
git('add', 'estado/sessao.enc', 'docs/dados.enc');
spawnSync('git', ['commit', '-m', 'Sessão do WhatsApp e dados iniciais (criptografados)'], { cwd: RAIZ, stdio: 'inherit' });
git('pull', '--rebase', '-q');
git('push', '-q');
console.log('\n✔ Segredos cadastrados e arquivos enviados. O robô já pode rodar.');
