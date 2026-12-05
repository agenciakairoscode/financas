// Liga no WhatsApp, junta as mensagens novas do grupo e devolve o socket.
import {
  makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion, Browsers,
  normalizeMessageContent, isJidGroup, DisconnectReason, proto,
} from '@whiskeysockets/baileys';
import pino from 'pino';
import { interpretarMensagem } from './parser.js';
import {
  aplicar, panorama, rotina, dataLocal, mesDe, dinheiro, nomeMes, hojeISO, estatisticasCombustivel,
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

const AJUDA = `${MARCA} *Como usar*

*Gastos* (o que foi + valor; sem dizer nada = conta Banrisul)
• mercado 150
• xis 45 no crédito
• farmácia 80 pra 30  _(BanriCompras)_
• rancho 210 alimentação
• padaria 12 pix  _(Mercado Pago)_

*Entradas*: +3000 salário · recebi 500 no pix

*Combustível* (tanque cheio + km do painel)
• gasolina 250 km 45320
• gasolina 250 km 45320 40 litros

*Contas do mês*
• a pagar  (e nas linhas de baixo: luz 180 dia 8 …)
• luz veio 187,40  _(valor real de uma conta)_
• paguei luz · paguei fatura 900
• fixa internet 120 dia 10  _(repete todo mês)_

*Acertos*: ajustar conta -1500 · ajustar crédito 900 · transferi 500 do pix pra conta

*Perguntas*: saldo · pendentes · extrato · categorias · apagar

_Eu leio o grupo de tempos em tempos e respondo tudo de uma vez._`;

function linhaConta(c) {
  if (c.tipo === 'corrente') return `🏦 ${c.curto}: ${dinheiro(c.saldo)} · livre ${dinheiro(c.disponivel)}`;
  if (c.tipo === 'cartao') return `💳 ${c.curto}: usado ${dinheiro(c.usado)} · livre ${dinheiro(c.disponivel)}`;
  return `📱 ${c.curto}: ${dinheiro(c.saldo)}`;
}

export function textoResumo(dados) {
  const p = panorama(dados);
  const ordem = ['conta', 'credito', 'banricompras', 'alimentacao', 'mercadopago'];
  const contas = ordem.filter((k) => p.contas[k]).map((k) => linhaConta(p.contas[k])).join('\n');
  const prev = p.previsao;
  return `*Situação de ${nomeMes(p.mes)}*
${contas}

🔴 Gastos do mês: ${dinheiro(p.despesas)}
🟢 Entradas do mês: ${dinheiro(p.receitas)}
📅 Falta pagar: ${dinheiro(prev.totalPendente)}${prev.totalBanri ? ` + BanriCompras caindo ${dinheiro(prev.totalBanri)}` : ''}
🔮 Conta no dia 1º: ${dinheiro(prev.saldoConta)}${prev.estoura ? ' ⚠️ passa do cheque especial!' : ` (livre ${dinheiro(prev.disponivelConta)})`}`;
}

function textoPendentes(dados) {
  const p = panorama(dados);
  if (!p.pendentes.length) return 'Nada pendente neste mês 🎉';
  return `*Falta pagar em ${nomeMes(p.mes)}*\n` + p.pendentes.map((c) => `• ${c.dia ? `dia ${c.dia} · ` : ''}${c.descricao}: ${c.valor ? dinheiro(c.valor) : '?'}${c.estimado ? ' _(estimado)_' : ''}`).join('\n') + `\nTotal: ${dinheiro(p.pendentes.reduce((s, c) => s + (c.valor || 0), 0))}`;
}

function textoExtrato(dados) {
  const ult = dados.lancamentos.slice(-10).reverse();
  if (!ult.length) return 'Nenhum lançamento ainda.';
  return '*Últimos lançamentos*\n' + ult.map((l) => `${l.tipo === 'receita' ? '🟢 +' : l.tipo === 'despesa' ? '🔴 −' : '🔁 '}${dinheiro(l.valor)} ${l.descricao} _(${l.data.slice(8, 10)}/${l.data.slice(5, 7)}${l.nome ? ', ' + l.nome : ''})_`).join('\n');
}

function textoCategorias(dados) {
  const p = panorama(dados);
  const cats = p.porCategoria.filter((c) => c.tipo === 'despesa');
  if (!cats.length) return 'Nenhum gasto neste mês ainda.';
  let t = `*Gastos por categoria (${nomeMes(p.mes)})*\n` + cats.map((c) => `• ${c.categoria}: ${dinheiro(c.total)}`).join('\n');
  const comb = estatisticasCombustivel(dados);
  if (comb.mediaCustoKm) t += `\n\n⛽ Média: ${dinheiro(comb.mediaCustoKm)}/km${comb.mediaKmL ? ` · ${comb.mediaKmL.toLocaleString('pt-BR')} km/l` : ''}`;
  return t;
}

// Processa as mensagens coletadas. Devolve { grupo, texto } com a resposta a mandar (ou null).
export function processar(dados, mensagens, { painel } = {}) {
  const vistas = new Set(dados.processadas || []);
  const ativadoEm = dados.config.ativadoEm || 0;
  const novas = [];
  const unicas = new Map();
  for (const m of mensagens) if (m?.key?.id && !unicas.has(m.key.id)) unicas.set(m.key.id, m);

  for (const msg of unicas.values()) {
    const jid = msg.key.remoteJid;
    if (!jid || !isJidGroup(jid) || vistas.has(msg.key.id)) continue;
    const texto = textoDa(msg).trim();
    if (!texto || texto.startsWith(MARCA)) continue;
    const ts = Number(msg.messageTimestamp || 0);
    novas.push({ msg, jid, texto, ts });
  }
  novas.sort((a, b) => a.ts - b.ts);

  const linhas = [];
  const comandos = new Set();
  for (const { msg, jid, texto, ts } of novas) {
    if (!dados.config.grupo || jid !== dados.config.grupo) continue;
    if (ts && ts < (dados.config.ativadoEm || ativadoEm)) continue; // antes da conexão: histórico não entra
    dados.processadas.push(msg.key.id);

    const data = dataLocal(ts ? new Date(ts * 1000) : new Date());
    const meta = {
      data,
      autor: msg.key.fromMe ? 'eu' : (msg.key.participant || msg.key.participantAlt || 'alguem'),
      nome: msg.pushName || (msg.key.fromMe ? (dados.config.meuNome || 'Eu') : ''),
      msg: msg.key.id,
    };
    for (const item of interpretarMensagem(texto, mesDe(data))) {
      if (item.acao === 'comando') { if (item.comando !== 'ativar') comandos.add(item.comando); continue; }
      const r = aplicar(dados, item, meta);
      if (r) {
        const quem = meta.nome && meta.nome !== 'Eu' ? ` — ${meta.nome.split(' ')[0]}` : '';
        const [primeira, ...resto] = r.split('\n');
        linhas.push([primeira + quem, ...resto].join('\n'));
      }
    }
  }
  dados.processadas = dados.processadas.slice(-3000);

  const lembretes = dados.config.grupo ? rotina(dados, hojeISO()) : [];
  if (!dados.config.grupo) return null;

  const partes = [];
  if (linhas.length) partes.push(`*Anotei ${linhas.length === 1 ? '1 item' : linhas.length + ' itens'}:*\n${linhas.join('\n')}`);
  if (comandos.has('ajuda')) partes.push(AJUDA.replace(MARCA + ' ', ''));
  if (comandos.has('pendentes')) partes.push(textoPendentes(dados));
  if (comandos.has('extrato')) partes.push(textoExtrato(dados));
  if (comandos.has('categorias')) partes.push(textoCategorias(dados));
  if (comandos.has('painel') && painel) partes.push(`Painel: ${painel}`);
  if (comandos.has('resumo') || linhas.length) partes.push(textoResumo(dados));
  if (lembretes.length) partes.push(lembretes.join('\n'));
  if (!partes.length) return null;
  return { grupo: dados.config.grupo, texto: `${MARCA} ${partes.join('\n\n')}` };
}
