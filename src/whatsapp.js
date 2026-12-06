// Liga no WhatsApp, junta as mensagens novas do grupo e devolve o socket.
import {
  makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, Browsers,
  normalizeMessageContent, isJidGroup, DisconnectReason, proto,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { interpretarMensagem } from './parser.js';
import {
  aplicar, resumoDoMes, rotina, dataLocal, mesDe, dinheiro, nomeMes, hojeISO, migrar,
} from '../docs/financas.js';

export const MARCA = '🤖';

export function textoDa(msg) {
  const c = normalizeMessageContent(msg.message);
  if (!c) return '';
  return c.conversation || c.extendedTextMessage?.text || c.imageMessage?.caption || c.videoMessage?.caption || '';
}

// Nome do único grupo que o robô pode ler
export const GRUPO_NOME = process.env.GRUPO_NOME || 'CONTAS CASAL 2026';
const normalizarNome = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim().toLowerCase();

// Procura o grupo pelo nome (só lê os nomes dos grupos, nenhuma mensagem)
export async function acharGrupo(sock, nome = GRUPO_NOME) {
  const grupos = await sock.groupFetchAllParticipating();
  const alvo = normalizarNome(nome);
  return Object.values(grupos).find((g) => normalizarNome(g.subject) === alvo) || null;
}

// Abre a conexão. aoQR(qr) é chamado quando precisa escanear.
// grupoPermitido() devolve o id do único grupo liberado: TODO o resto (outros grupos,
// conversas, status, canais) é descartado antes de ser descriptografado.
export async function conectar(pastaSessao, { aoQR, aoMensagens, aoEvento, grupoPermitido } = {}) {
  const { state, saveCreds } = await useMultiFileAuthState(pastaSessao);
  let version;
  try { ({ version } = await fetchLatestBaileysVersion()); } catch {}
  const sock = makeWASocket({
    auth: state,
    version,
    logger: pino({ level: 'silent' }),
    browser: Browsers.windows('Controle Financeiro'),
    markOnlineOnConnect: false,
    syncFullHistory: false,
    // sem histórico de conversas: só o mínimo técnico (nomes e mapeamento de contatos)
    shouldSyncHistoryMessage: ({ syncType }) => syncType === proto.HistorySync.HistorySyncType.PUSH_NAME || syncType === proto.HistorySync.HistorySyncType.NON_BLOCKING_DATA,
    shouldIgnoreJid: (jid) => {
      if (!jid) return false;
      if (jid.endsWith('@g.us')) { const g = grupoPermitido?.(); return !g || jid !== g; }
      return true; // conversas individuais (inclusive as suas), status, canais, listas de transmissão
    },
  });
  sock.ev.on('creds.update', saveCreds);
  sock.ev.on('connection.update', (u) => {
    if (u.qr && aoQR) aoQR(u.qr);
    aoEvento?.(u);
  });
  sock.ev.on('messages.upsert', ({ messages }) => aoMensagens?.(messages));
  return { sock, saveCreds };
}

export const deslogado = (u) => u.connection === 'close' && u.lastDisconnect?.error?.output?.statusCode === DisconnectReason.loggedOut;

const AJUDA = `*Como lançar*
• mercado 150
• pizza 80 #alimentação  _(a # escolhe a categoria)_
• +3000 salário  _(entrada)_
• dízimo 300  _(10% das entradas)_
• gasolina 250 km 45320  _(tanque cheio + km)_
• luz 187,40  _(paga o fixo do mês)_
• luz veio 187,40  _(a conta chegou)_
• fixo internet 120 dia 10  _(novo fixo)_

*Categorias*: Dízimo · Mercado · Alimentação · Casa · Carro · Saúde · Lazer · Compras · Outros
*Entradas*: Salário · Extra · Outros

*Perguntas*: resumo · fixos · extrato · apagar

_Leio o grupo a cada ~30 min e respondo tudo junto._
_"Honra ao Senhor com os teus bens" (Pv 3:9) 🙏_`;

export function textoResumo(dados) {
  const r = resumoDoMes(dados);
  const cats = r.porCategoria.slice(0, 4).map((c) => `   • ${c.categoria}: ${dinheiro(c.total)}`).join('\n');
  return `*${nomeMes(r.mes)[0].toUpperCase() + nomeMes(r.mes).slice(1)} até agora*
🔴 Saídas: ${dinheiro(r.saidas)}${cats ? '\n' + cats : ''}
🟢 Entradas: ${dinheiro(r.entradas)}
🙏 Dízimo: ${dinheiro(r.dizimo.entregue)} de ${dinheiro(r.dizimo.devido)}${r.dizimo.falta > 0 ? ` (falta ${dinheiro(r.dizimo.falta)})` : r.dizimo.devido ? ' ✓' : ''}
📌 Fixos que faltam: ${dinheiro(r.fixosPendentes)}
🔮 Previsão do mês: ${dinheiro(r.saldoPrevisto)}`;
}

function textoFixos(dados) {
  const r = resumoDoMes(dados);
  if (!r.fixos.length) return 'Nenhum fixo cadastrado. Ex.: fixo internet 120 dia 10';
  return `*Fixos de ${nomeMes(r.mes)}*\n` + r.fixos.map((f) => `${f.pago ? '✅' : '⏳'} ${f.nome}${f.dia ? ` (dia ${f.dia})` : ''}: ${f.valor != null ? dinheiro(f.valor) : '?'}${!f.pago && f.estimado && f.valor != null ? ' _média_' : ''}`).join('\n') + `\nFaltam: ${dinheiro(r.fixosPendentes)}`;
}

function textoExtrato(dados) {
  const ult = dados.lancamentos.slice(-10).reverse();
  if (!ult.length) return 'Nenhum lançamento ainda.';
  return '*Últimos lançamentos*\n' + ult.map((l) => `${l.tipo === 'entrada' ? '🟢 +' : '🔴 −'}${dinheiro(l.valor)} ${l.descricao} _(${l.data.slice(8, 10)}/${l.data.slice(5, 7)}${l.nome ? ', ' + l.nome.split(' ')[0] : ''})_`).join('\n');
}

// Processa as mensagens coletadas. Devolve { grupo, texto } com a resposta (ou null).
export function processar(dadosOriginais, mensagens, { painel } = {}) {
  const dados = migrar(dadosOriginais);
  if (dados !== dadosOriginais) { for (const k of Object.keys(dadosOriginais)) delete dadosOriginais[k]; Object.assign(dadosOriginais, dados); }
  const d = dadosOriginais;
  if (!d.config.grupo) return null;
  const vistas = new Set(d.processadas || []);
  const unicas = new Map();
  for (const m of mensagens) if (m?.key?.id && !unicas.has(m.key.id)) unicas.set(m.key.id, m);

  const novas = [];
  for (const msg of unicas.values()) {
    const jid = msg.key.remoteJid;
    if (jid !== d.config.grupo || vistas.has(msg.key.id)) continue;
    const texto = textoDa(msg).trim();
    if (!texto || texto.startsWith(MARCA)) continue;
    const ts = Number(msg.messageTimestamp || 0);
    if (ts && ts < (d.config.ativadoEm || 0)) continue; // histórico: não entra
    novas.push({ msg, texto, ts });
  }
  novas.sort((a, b) => a.ts - b.ts);

  const linhas = [];
  const comandos = new Set();
  for (const { msg, texto, ts } of novas) {
    d.processadas.push(msg.key.id);
    const data = dataLocal(ts ? new Date(ts * 1000) : new Date());
    const meta = {
      data,
      autor: msg.key.fromMe ? 'eu' : (msg.key.participant || msg.key.participantAlt || 'alguem'),
      nome: msg.pushName || '',
      msg: msg.key.id,
    };
    for (const item of interpretarMensagem(texto)) {
      if (item.acao === 'comando') { comandos.add(item.comando); continue; }
      const r = aplicar(d, item, meta);
      if (r) {
        const quem = meta.nome ? ` — ${meta.nome.split(' ')[0]}` : '';
        const [primeira, ...resto] = r.split('\n');
        linhas.push([primeira + quem, ...resto].join('\n'));
      }
    }
  }
  d.processadas = d.processadas.slice(-3000);
  const lembretes = rotina(d, hojeISO());

  const partes = [];
  if (linhas.length) partes.push(`*Anotei:*\n${linhas.join('\n')}`);
  if (comandos.has('ajuda')) partes.push(AJUDA + (painel ? `

📱 App (botão + para lançar): ${painel}` : ''));
  if (comandos.has('fixos')) partes.push(textoFixos(d));
  if (comandos.has('extrato')) partes.push(textoExtrato(d));
  if (comandos.has('painel') && painel) partes.push(`App: ${painel}`);
  if (comandos.has('resumo') || linhas.length) partes.push(textoResumo(d));
  if (lembretes.length) partes.push(lembretes.join('\n'));
  if (!partes.length) return null;
  return { grupo: d.config.grupo, texto: `${MARCA} ${partes.join('\n\n')}` };
}
