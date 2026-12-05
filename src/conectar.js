// Primeira conexão (no computador, uma vez só):
//  1. cria as chaves (config.local.json, que NÃO vai para o GitHub)
//  2. mostra o QR Code para escanear no celular
//  3. espera você mandar "ativar" no grupo
//  4. guarda a sessão e os dados criptografados, prontos para subir no GitHub
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { exec } from 'node:child_process';
import QRCode from 'qrcode';
import { tmpdir } from 'node:os';
import { RAIZ, carregarDados, salvarDados, guardarSessao, apagarPasta } from './armazem.js';
import { conectar, processar, deslogado } from './whatsapp.js';
import { dataLocal } from '../docs/financas.js';

const ARQ_CONFIG = join(RAIZ, 'config.local.json');
let config = existsSync(ARQ_CONFIG) ? JSON.parse(readFileSync(ARQ_CONFIG, 'utf8')) : {};

if (!config.senhaPainel) {
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  console.log('\nEscolha a SENHA DO PAINEL (você e sua esposa vão usar para abrir o painel no celular).');
  console.log('Use pelo menos 10 caracteres. Ela protege os seus dados no GitHub.\n');
  let s = '';
  while (s.length < 10) s = (await rl.question('Senha do painel: ')).trim();
  rl.close();
  config.senhaPainel = s;
}
if (!config.chaveSessao) config.chaveSessao = randomBytes(32).toString('base64url');
writeFileSync(ARQ_CONFIG, JSON.stringify(config, null, 2));

const ARQ_CONTAS = join(RAIZ, 'contas.local.json');
const valores = existsSync(ARQ_CONTAS) ? JSON.parse(readFileSync(ARQ_CONTAS, 'utf8')) : {};
const dados = carregarDados(config.senhaPainel, valores);
// começa sempre com uma sessão nova (login limpo)
const pasta = join(tmpdir(), 'wa-sessao-nova-' + randomBytes(6).toString('hex'));
const recebidas = [];
let pronto = false;

console.log('\nConectando no WhatsApp...');
const { sock, saveCreds } = await conectar(pasta, {
  aoQR: async (qr) => {
    const png = join(RAIZ, 'qr-code.png');
    await QRCode.toFile(png, qr, { width: 420, margin: 2 });
    console.log('\n📱 No celular: WhatsApp › Configurações › Aparelhos conectados › Conectar aparelho');
    console.log('   Escaneie o QR abaixo (ou o arquivo qr-code.png que abriu):\n');
    console.log(await QRCode.toString(qr, { type: 'terminal', small: true }));
    exec(`start "" "${png}"`);
  },
  aoMensagens: (msgs) => {
    recebidas.push(...msgs);
    const r = processar(dados, msgs);
    if (dados.config.grupo && !pronto) {
      pronto = true;
      if (r) sock.sendMessage(r.grupo, { text: r.texto }).catch(() => {});
    }
  },
  aoEvento: (u) => {
    if (u.connection === 'open') {
      console.log('\n✔ WhatsApp conectado!');
      if (dados.config.grupo) { console.log('  O grupo já estava ativado.'); pronto = true; }
      else console.log('  Agora abra o grupo do controle financeiro e mande: ativar\n  (estou esperando...)');
    }
    if (deslogado(u)) { console.error('O celular recusou a conexão. Rode de novo.'); process.exit(1); }
  },
});

const inicio = Date.now();
while (!pronto && Date.now() - inicio < 10 * 60 * 1000) await new Promise((r) => setTimeout(r, 1000));
if (!pronto) { console.error('Não recebi o "ativar" em 10 minutos. Rode de novo.'); process.exit(1); }

await new Promise((r) => setTimeout(r, 6000));
await saveCreds();
sock.end(undefined);
await new Promise((r) => setTimeout(r, 1500));
dados.ultimaSync = dataLocal();
salvarDados(dados, config.senhaPainel);
guardarSessao(pasta, config.chaveSessao);
apagarPasta(pasta);
try { (await import('node:fs')).rmSync(join(RAIZ, 'qr-code.png'), { force: true }); } catch {}

console.log(`
✔ Tudo pronto! Arquivos criados:
   estado/sessao.enc   (login do WhatsApp, criptografado)
   docs/dados.enc      (seus dados, criptografados)

Agora cadastre estes dois segredos no GitHub (Settings › Secrets and variables › Actions):
   SENHA_PAINEL = a senha que você escolheu
   CHAVE_SESSAO = está no arquivo config.local.json

Importante: não deixe este programa e o GitHub rodando ao mesmo tempo.
`);
process.exit(0);
