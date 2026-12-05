// Primeira conexão (no computador, uma vez só):
//  1. cria as chaves (config.local.json, que NÃO vai para o GitHub)
//  2. mostra o QR Code para escanear no celular
//  3. encontra o grupo CONTAS CASAL 2026 pelo nome (só ele será lido)
//  4. guarda a sessão e os dados criptografados, prontos para subir no GitHub
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { randomBytes } from 'node:crypto';
import { createInterface } from 'node:readline/promises';
import { exec } from 'node:child_process';
import QRCode from 'qrcode';
import { tmpdir } from 'node:os';
import { RAIZ, carregarDados, salvarDados, guardarSessao, apagarPasta } from './armazem.js';
import { conectar, deslogado, acharGrupo, GRUPO_NOME, MARCA } from './whatsapp.js';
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
// sessão nova em pasta fixa: se cair no meio, a próxima tentativa aproveita o que já foi pareado
const pasta = join(tmpdir(), 'wa-sessao-conectar');
let pronto = false, falhou = false;
let sock, saveCreds, qrMostrados = 0;

async function ligar() {
  ({ sock, saveCreds } = await conectar(pasta, {
    aoQR: async (qr) => {
      qrMostrados++;
      const png = join(RAIZ, 'qr-code.png');
      await QRCode.toFile(png, qr, { width: 420, margin: 2 });
      console.clear();
      console.log('📱 No celular: WhatsApp › Configurações › Aparelhos conectados › Conectar aparelho');
      console.log('   Escaneie o QR abaixo (ou o arquivo qr-code.png). Ele muda a cada ~20 s.\n');
      console.log(await QRCode.toString(qr, { type: 'terminal', small: true }));
      if (qrMostrados === 1) exec(`start "" "${png}"`);
    },
    grupoPermitido: () => dados.config.grupo,
    aoEvento: async (u) => {
      if (u.connection === 'connecting' && qrMostrados) console.log('\n⏳ QR lido, terminando de conectar…');
      if (u.connection === 'open') {
        console.clear();
        console.log('✔ WhatsApp conectado! Procurando o grupo "' + GRUPO_NOME + '"…');
        try {
          await new Promise((r) => setTimeout(r, 3000));
          const g = await acharGrupo(sock);
          if (!g) {
            console.error(`\n✖ Não achei nenhum grupo chamado "${GRUPO_NOME}" nesta conta.`);
            console.error('  Confira o nome exato do grupo e rode de novo.');
            falhou = true;
            return;
          }
          const novo = dados.config.grupo !== g.id;
          Object.assign(dados.config, { grupo: g.id, grupoNome: g.subject });
          if (novo || !dados.config.ativadoEm) dados.config.ativadoEm = Math.floor(Date.now() / 1000);
          console.log(`  Grupo encontrado: ${g.subject}. Só ele vai ser lido, e só daqui para frente.`);
          await sock.sendMessage(g.id, { text: `${MARCA} Olá! A partir de agora anoto as finanças deste grupo (só deste, e só as mensagens novas). Mande *ajuda* para ver como usar.` });
          pronto = true;
        } catch (e) { console.error('Erro ao procurar o grupo:', e.message); falhou = true; }
      }
      if (deslogado(u)) {
        console.error('O celular desconectou este aparelho. Rode de novo para gerar outro QR.');
        apagarPasta(pasta);
        process.exit(1);
      }
      // depois de escanear, o WhatsApp sempre pede para reconectar: reconecta sozinho
      if (u.connection === 'close' && !pronto) {
        console.log('↻ Reconectando…');
        setTimeout(() => ligar().catch((e) => console.error(e)), 1500);
      }
    },
  }));
}

console.log('\nConectando no WhatsApp...');
await ligar();

const inicio = Date.now();
while (!pronto && !falhou && Date.now() - inicio < 10 * 60 * 1000) await new Promise((r) => setTimeout(r, 1000));
if (!pronto) { if (!falhou) console.error('Não terminou em 10 minutos. Rode de novo (o pareamento fica guardado).'); try { sock.end(undefined); } catch {} process.exit(1); }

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

Próximo passo: node src/subir-segredos.js
(cadastra a senha e a chave no GitHub e sobe os arquivos criptografados)

Importante: não deixe este programa e o GitHub rodando ao mesmo tempo.
`);
process.exit(0);
