// Roda no GitHub Actions de tempos em tempos (ou no PC, para testar):
// liga no WhatsApp, recebe as mensagens que chegaram enquanto estava desligado,
// anota tudo, responde no grupo e guarda os dados criptografados.
import { carregarDados, salvarDados, abrirSessao, guardarSessao, apagarPasta, ARQ_SESSAO } from './armazem.js';
import { conectar, processar, deslogado } from './whatsapp.js';
import { dataLocal } from '../docs/financas.js';
import { existsSync } from 'node:fs';

const SENHA = process.env.SENHA_PAINEL;
const CHAVE = process.env.CHAVE_SESSAO;
const PAINEL = process.env.URL_PAINEL || '';
const ESPERA_MAX = Number(process.env.ESPERA_MAX || 150) * 1000; // tempo máximo conectado
const SILENCIO = 12000; // encerra depois de 12 s sem mensagens novas

if (!SENHA || !CHAVE) { console.log('Ainda não configurado: faltam os segredos SENHA_PAINEL e CHAVE_SESSAO.'); process.exit(0); }
if (!existsSync(ARQ_SESSAO)) { console.log('Ainda sem sessão do WhatsApp: rode o CONECTAR.bat no computador.'); process.exit(0); }

const dados = carregarDados(SENHA);
const pasta = abrirSessao(CHAVE);
const recebidas = [];
let ultimoMovimento = Date.now();
let aberto = false, pendentesOk = false, saiu = false, perdeuLogin = false;

const { sock, saveCreds } = await conectar(pasta, {
  aoQR: () => { perdeuLogin = true; },
  grupoPermitido: () => dados.config.grupo,
  aoMensagens: (msgs) => { recebidas.push(...msgs); ultimoMovimento = Date.now(); },
  aoEvento: (u) => {
    if (u.connection === 'open') { aberto = true; ultimoMovimento = Date.now(); console.log('Conectado.'); }
    if (u.receivedPendingNotifications) { pendentesOk = true; ultimoMovimento = Date.now(); }
    if (deslogado(u)) perdeuLogin = true;
    if (u.connection === 'close') saiu = true;
  },
});

const inicio = Date.now();
while (Date.now() - inicio < ESPERA_MAX && !perdeuLogin && !saiu) {
  await new Promise((r) => setTimeout(r, 1000));
  if (aberto && pendentesOk && Date.now() - ultimoMovimento > SILENCIO) break;
  if (aberto && !pendentesOk && Date.now() - ultimoMovimento > 45000) break; // não veio o aviso, segue assim mesmo
}

let codigo = 0;
try {
  if (perdeuLogin) {
    console.error('O WhatsApp pediu um novo login (o aparelho foi desconectado). Rode "npm run conectar" no computador.');
    codigo = 2;
  } else {
    console.log(`Mensagens recebidas: ${recebidas.length}`);
    const resposta = processar(dados, recebidas, { painel: PAINEL });
    if (resposta && aberto && !saiu) {
      await sock.sendMessage(resposta.grupo, { text: resposta.texto });
      console.log('Resposta enviada ao grupo.');
      await new Promise((r) => setTimeout(r, 4000));
    }
    // recados guardados (criptografados) para mandar ao grupo uma vez
    while (dados.anuncios?.length && aberto && !saiu && dados.config.grupo) {
      await sock.sendMessage(dados.config.grupo, { text: dados.anuncios[0] });
      dados.anuncios.shift();
      console.log('Recado enviado ao grupo.');
      await new Promise((r) => setTimeout(r, 3000));
    }
    dados.ultimaSync = dataLocal();
    salvarDados(dados, SENHA);
  }
} finally {
  try { await saveCreds(); } catch {}
  try { sock.end(undefined); } catch {}
  await new Promise((r) => setTimeout(r, 1500));
  if (!perdeuLogin) guardarSessao(pasta, CHAVE);
  apagarPasta(pasta);
}
console.log('Fim.');
process.exit(codigo);
