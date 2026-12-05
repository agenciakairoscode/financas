import { panorama, hojeISO, mesDe, MESES, ORDEM_CONTAS, dinheiro } from './financas.js';

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const brl = dinheiro;
const brlCurto = (v) => (Math.abs(v) >= 1000 ? 'R$ ' + (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : brl(v).replace(',00', ''));
const p2 = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nomeMesCurto = (mes) => MESES[Number(mes.slice(5, 7)) - 1];

let dados = null;
let mes = mesDe(hojeISO());
let tipoGrafico = 'despesa';
let filtro = 'todos';

function aviso(txt) {
  const a = $('#aviso');
  a.textContent = txt;
  a.classList.add('mostrar');
  clearTimeout(aviso.t);
  aviso.t = setTimeout(() => a.classList.remove('mostrar'), 2400);
}

// ---------- abrir os dados (AES-GCM + PBKDF2, igual ao src/cripto.js) ----------
const b64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function decifrar(texto, senha) {
  const { it, salt, iv, ct } = JSON.parse(texto);
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(senha), 'PBKDF2', false, ['deriveKey']);
  const chave = await crypto.subtle.deriveKey({ name: 'PBKDF2', salt: b64(salt), iterations: it, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const claro = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(iv) }, chave, b64(ct));
  return JSON.parse(new TextDecoder().decode(claro));
}

async function abrir(senha) {
  const r = await fetch(`dados.enc?t=${Date.now()}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('Ainda não há dados publicados.');
  try { return await decifrar(await r.text(), senha); } catch { throw new Error('Senha errada.'); }
}

async function entrar(senha, lembrar) {
  dados = await abrir(senha);
  if (lembrar) localStorage.setItem('senha-painel', senha);
  sessionStorage.setItem('senha-painel', senha);
  $('#cadeado').hidden = true;
  $('#app').hidden = false;
  desenhar();
}

$('#form-senha').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('#erro-senha').textContent = 'Abrindo…';
  try { await entrar($('#senha').value, $('#lembrar').checked); $('#erro-senha').textContent = ''; }
  catch (err) { $('#erro-senha').textContent = err.message; }
});
$('#sair').addEventListener('click', () => { localStorage.removeItem('senha-painel'); sessionStorage.removeItem('senha-painel'); location.reload(); });

// atualiza sozinho quando volta para o app
async function recarregar() {
  const senha = sessionStorage.getItem('senha-painel') || localStorage.getItem('senha-painel');
  if (!senha || !dados) return;
  try { dados = await abrir(senha); desenhar(); } catch {}
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) recarregar(); });
setInterval(recarregar, 5 * 60 * 1000);

// ---------- ícones ----------
const ICONES = {
  Mercado: '<path d="M3 4h2l2.4 11h11l2-8H6.2"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  Alimentação: '<path d="M7 3v8m-3-8v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 0-3 2.5-3 6 0 2 1 3 3 3v9"/>',
  Transporte: '<path d="M5 17h14M6 17l1.5-6h9L18 17M7 17v3m10-3v3M8 11l1.5-4h5L16 11"/>',
  Moradia: '<path d="M3 11 12 4l9 7M5 9.5V20h14V9.5M10 20v-5h4v5"/>',
  Saúde: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  Lazer: '<circle cx="12" cy="12" r="8.5"/><path d="M9 14.5s1 1.5 3 1.5 3-1.5 3-1.5"/>',
  Assinaturas: '<rect x="3" y="5" width="18" height="12" rx="2"/><path d="M8 21h8m-4-4v4M10.5 8.5l3.5 2.5-3.5 2.5z"/>',
  Compras: '<path d="M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2"/>',
  Educação: '<path d="m2 9 10-5 10 5-10 5zM6 11v5c3 2.5 9 2.5 12 0v-5"/>',
  Contas: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
  Pets: '<circle cx="6" cy="10" r="1.8"/><circle cx="10" cy="6" r="1.8"/><circle cx="14" cy="6" r="1.8"/><circle cx="18" cy="10" r="1.8"/><path d="M12 12c-3 0-5 4-5 6s2 2 5 2 5 0 5-2-2-6-5-6z"/>',
  Casa: '<path d="M4 20V9l8-5 8 5v11zM9 20v-6h6v6"/>',
  Salário: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  Freela: '<rect x="3" y="7" width="18" height="12" rx="2"/><path d="M9 7V5h6v2M3 12h18"/>',
  Vendas: '<path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.3"/>',
  Investimentos: '<path d="m3 17 6-6 4 4 8-8M15 7h6v6"/>',
  Transferência: '<path d="M4 8h14l-3-3M20 16H6l3 3"/>',
  Fatura: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18"/>',
  Ajuste: '<path d="M12 3v18M5 7h14M7 7l-3 7h6zM17 7l-3 7h6z"/>',
  conta: '<path d="M3 10 12 4l9 6M5 10v8m4-8v8m6-8v8m4-8v8M3 20h18"/>',
  credito: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M7 15h4"/>',
  banricompras: '<rect x="3" y="5.5" width="18" height="13" rx="2.5"/><path d="M3 10h18M14 15h3"/><circle cx="7.5" cy="15" r="1"/>',
  alimentacao: '<path d="M7 3v8m-3-8v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 0-3 2.5-3 6 0 2 1 3 3 3v9"/>',
  mercadopago: '<rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10 18.5h4"/>',
  previsao: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
  alerta: '<path d="M12 4 2.5 20h19zM12 10v4m0 3v.5"/>',
};
const icone = (k, tipo) => `<svg viewBox="0 0 24 24">${ICONES[k] || (tipo === 'receita' ? '<path d="M12 19V5m0 0-6 6m6-6 6 6"/>' : '<path d="M12 5v14m0 0-6-6m6 6 6-6"/>')}</svg>`;

// ---------- desenhar ----------
function desenhar() {
  const p = panorama(dados, mes);
  const hoje = panorama(dados); // situação real (sempre o mês atual)
  const [a, m] = mes.split('-').map(Number);
  $$('.nome-mes').forEach((el) => (el.textContent = `${MESES[m - 1]}${a !== new Date().getFullYear() ? ' ' + a : ''}`));
  const dh = new Date(hojeISO() + 'T12:00:00');
  $('#hoje').textContent = dh.toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
  $('#atualizado').textContent = dados.ultimaSync ? `· atualizado ${quando(dados.ultimaSync)}` : '';

  desenharInicio(hoje);
  desenharContas(p);
  desenharGrafico(p);
  desenharCategorias(p);
  desenharCombustivel(p);
  desenharFixas(p);
  desenharLancamentos();
  $('#contador-pendentes').textContent = hoje.pendentes.length || '';
}

function quando(iso) {
  const min = Math.round((Date.now() - new Date(iso)) / 60000);
  if (min < 2) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 60 * 24) return `há ${Math.round(min / 60)} h`;
  return `em ${iso.slice(8, 10)}/${iso.slice(5, 7)}`;
}

function desenharInicio(p) {
  const c = p.contas.conta;
  $('#saldo-conta').textContent = brl(c.saldo);
  const usado = Math.max(0, -c.saldo);
  const pct = Math.min(100, (usado / c.limite) * 100);
  $('#barra-especial').style.width = pct + '%';
  $('#especial-usado').textContent = `${brl(usado)} de ${brlCurto(c.limite)}`;
  $('#especial-livre').textContent = brl(c.disponivel);
  const pil = $('#pilula-conta');
  pil.textContent = c.saldo >= 0 ? 'no positivo' : pct > 80 ? `${Math.round(pct)}% do especial` : 'no cheque especial';
  pil.classList.toggle('alerta', pct > 80);

  const pv = p.previsao;
  const ate = new Date(pv.ate + 'T12:00:00').toLocaleDateString('pt-BR', { day: 'numeric', month: 'long' });
  $('#previsao').className = 'cartao-previsao' + (pv.estoura ? ' ruim' : '');
  $('#previsao').innerHTML = `
    <span class="icone">${icone(pv.estoura ? 'alerta' : 'previsao')}</span>
    <div style="flex:1;min-width:0">
      <small>Conta em ${ate}, pagando tudo</small>
      <strong>${brl(pv.saldoConta)}</strong>
      <p>${pv.estoura ? `Passa ${brl(-pv.disponivelConta)} do cheque especial` : `Sobra ${brl(pv.disponivelConta)} livre no especial`} · falta pagar ${brl(pv.totalPendente)}${pv.totalBanri ? ` + BanriCompras ${brl(pv.totalBanri)}` : ''}</p>
    </div>`;

  $('#cartoes').innerHTML = ORDEM_CONTAS.filter((k) => k !== 'conta' && p.contas[k]).map((k) => {
    const x = p.contas[k];
    if (x.tipo === 'cartao') {
      const pc = Math.min(100, (x.usado / x.limite) * 100);
      return `<div class="cartao"><div class="topo-cartao"><span class="icone" style="background:#eeecff;color:var(--roxo)">${icone(k)}</span>${esc(x.curto)}</div>
        <strong>${brl(x.disponivel)}</strong><small>livre de ${brlCurto(x.limite)}</small>
        <div class="barrinha"><i class="${pc > 90 ? 'cheio' : pc > 70 ? 'alto' : ''}" style="width:${pc}%"></i></div>
        <small>usado ${brl(x.usado)}</small></div>`;
    }
    return `<div class="cartao"><div class="topo-cartao"><span class="icone" style="background:#e7f8ef;color:var(--verde)">${icone(k)}</span>${esc(x.curto)}</div>
      <strong>${brl(x.saldo)}</strong><small>saldo disponível</small></div>`;
  }).join('');

  const recentes = [...dados.lancamentos].sort((a, b) => b.data.localeCompare(a.data)).slice(0, 6);
  $('#recentes').innerHTML = itens(recentes, false);
}

const NOME_CONTA = (id) => dados.contas[id]?.curto || id;

function itens(lista, agrupar) {
  if (!lista.length) return `<li class="vazio">Nada por aqui ainda.<br>Mande <b>mercado 150</b> no grupo.</li>`;
  let diaAnt = '';
  return lista.map((l) => {
    const dia = l.data.slice(0, 10);
    const d = new Date(dia + 'T12:00:00');
    let cab = '';
    if (agrupar && dia !== diaAnt) { diaAnt = dia; cab = `<div class="cabecalho-dia">${d.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'short' })}</div>`; }
    const sinal = l.tipo === 'receita' ? '+' : l.tipo === 'despesa' ? '−' : l.tipo === 'ajuste' ? (l.delta > 0 ? '+' : '−') : '';
    const onde = l.tipo === 'transferencia' ? `${NOME_CONTA(l.conta)} → ${NOME_CONTA(l.para)}` : NOME_CONTA(l.conta);
    const extra = l.venc ? ` · sai ${l.venc.slice(8, 10)}/${l.venc.slice(5, 7)}` : '';
    return `${cab}<li class="${l.tipo}">
      <span class="icone">${icone(l.categoria, l.tipo)}</span>
      <span class="info"><strong>${esc(l.descricao)}</strong><small>${esc(onde)}${extra}${l.nome ? ' · ' + esc(l.nome.split(' ')[0]) : ''}</small></span>
      <span class="valor">${sinal}${brl(l.valor)}<small>${d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' })}</small></span>
    </li>`;
  }).join('');
}

function desenharContas(p) {
  const total = p.contasDoMes.reduce((s, c) => s + (c.valor || 0), 0);
  const falta = p.pendentes.reduce((s, c) => s + (c.valor || 0), 0);
  $('#resumo-contas').innerHTML = `<div class="falta"><small>Falta pagar</small><strong>${brl(falta)}</strong></div><div class="pago"><small>Já pago</small><strong>${brl(total - falta)}</strong></div>`;
  const hoje = hojeISO();
  $('#lista-contas').innerHTML = p.contasDoMes.length ? p.contasDoMes.map((c) => {
    const venc = c.dia ? `${c.mes}-${p2(c.dia)}` : null;
    const dias = venc ? Math.round((new Date(venc + 'T12:00:00') - new Date(hoje + 'T12:00:00')) / 86400000) : null;
    const urgente = !c.pago && dias !== null && dias <= 2;
    const status = c.pago ? `pago${c.pagoEm ? ' em ' + c.pagoEm.slice(8, 10) + '/' + c.pagoEm.slice(5, 7) : ''}`
      : dias === null ? 'sem dia' : dias < 0 ? `venceu há ${-dias} dia${dias === -1 ? '' : 's'}` : dias === 0 ? 'vence hoje' : dias === 1 ? 'vence amanhã' : `vence em ${dias} dias`;
    const f = c.fixa && dados.fixas?.find((x) => x.id === c.fixa);
    return `<li class="${c.pago ? 'paga' : ''}">
      <span class="dia ${urgente ? 'urgente' : ''}">${c.dia ? `<b>${c.dia}</b><small>${nomeMesCurto(c.mes).slice(0, 3)}</small>` : '<b>–</b>'}</span>
      <span class="info"><strong>${esc(c.descricao)}${c.estimado && !c.pago ? '<span class="etiqueta-est">estimado</span>' : ''}</strong>
        <small>${status}${c.conta ? ' · ' + esc(NOME_CONTA(c.conta)) : ''}${f?.varia && c.estimado && !c.pago ? ' · mande "' + esc(c.descricao.toLowerCase()) + ' veio …"' : ''}</small></span>
      <span class="valor">${c.valor ? brl(c.valor) : '?'}</span>
    </li>`;
  }).join('') : `<li class="vazio">Nenhuma conta para ${nomeMesCurto(p.mes)}.<br>Mande no grupo:<br><b>a pagar</b><br>luz 180 dia 8<br>água 95 dia 16</li>`;

  const banri = p.aCair;
  $('#titulo-banri').hidden = !banri.length;
  $('#lista-banri').innerHTML = banri.map((l) => `<li class="despesa">
      <span class="icone">${icone('banricompras')}</span>
      <span class="info"><strong>${esc(l.descricao)}</strong><small>comprado ${l.data.slice(8, 10)}/${l.data.slice(5, 7)} · sai da conta ${l.venc.slice(8, 10)}/${l.venc.slice(5, 7)}</small></span>
      <span class="valor">−${brl(l.valor)}</span></li>`).join('');
}

function desenharGrafico(p) {
  const porMes = Object.fromEntries(p.porMes.map((x) => [x.mes, x]));
  const [a, m] = mes.split('-').map(Number);
  const meses = [];
  for (let i = 7; i >= 0; i--) {
    const d = new Date(a, m - 1 - i, 1);
    const k = `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
    const x = porMes[k];
    meses.push({ k, rot: MESES[d.getMonth()].slice(0, 3), v: x ? (tipoGrafico === 'receita' ? x.receitas : x.despesas) : 0 });
  }
  const max = Math.max(...meses.map((x) => x.v));
  if (!max) { $('#grafico').innerHTML = '<div class="grafico-vazio">Ainda sem dados para o gráfico</div>'; return; }
  $('#grafico').innerHTML = meses.map((x) => `
    <div class="barra ${x.k === mes ? 'atual' : ''}" data-chave="${x.k}" title="${brl(x.v)}">
      <div class="coluna" style="height:${Math.max((x.v / max) * 100, 2)}%">${x.k === mes && x.v ? `<span class="etiqueta">${tipoGrafico === 'receita' ? '+' : '−'}${brlCurto(x.v)}</span>` : ''}</div>
      <span class="rotulo">${x.rot}</span></div>`).join('');
}

function desenharCategorias(p) {
  const cats = p.porCategoria.filter((c) => c.tipo === tipoGrafico);
  if (!cats.length) { $('#grade-categorias').innerHTML = `<div class="vazio" style="grid-column:1/-1">Sem ${tipoGrafico === 'receita' ? 'entradas' : 'gastos'} neste mês.</div>`; return; }
  const total = cats.reduce((s, c) => s + c.total, 0);
  $('#grade-categorias').innerHTML = cats.map((c) => `
    <div class="cat"><span class="icone">${icone(c.categoria, c.tipo)}</span>
      <div><strong>${brlCurto(c.total)}</strong><small>${esc(c.categoria)} · ${Math.round((c.total / total) * 100)}%</small>
      <div class="barrinha"><i style="width:${(c.total / total) * 100}%"></i></div></div></div>`).join('');
}

function desenharCombustivel(p) {
  const c = p.combustivel;
  const gastoMes = dados.lancamentos.filter((l) => mesDe(l.data) === mes && dados.combustivel?.some((x) => x.lancamento === l.id)).reduce((s, l) => s + l.valor, 0);
  if (!c.abastecimentos.length) {
    $('#combustivel').innerHTML = `<div class="vazio">Ao encher o tanque, mande:<br><b>gasolina 250 km 45320</b><br><small>(km do painel; litros são opcionais: “40 litros”)</small></div>`;
    return;
  }
  const u = c.abastecimentos.at(-1);
  $('#combustivel').innerHTML = `
    <div class="comb">
      <div><strong>${c.mediaKmL ? c.mediaKmL.toLocaleString('pt-BR') : '–'}</strong><small>km por litro</small></div>
      <div><strong>${c.mediaCustoKm ? brl(c.mediaCustoKm) : '–'}</strong><small>por km</small></div>
      <div><strong>${brlCurto(gastoMes)}</strong><small>no mês</small></div>
    </div>
    <p class="nota-comb">${c.trechos.length ? `${c.kmTotal.toLocaleString('pt-BR')} km medidos em ${c.trechos.length} tanque${c.trechos.length > 1 ? 's' : ''}` : 'A média aparece a partir do 2º tanque cheio'} · último: km ${u.km.toLocaleString('pt-BR')} em ${u.data.slice(8, 10)}/${u.data.slice(5, 7)}${c.mediaKmL ? '' : ' · mande os litros para ver o km/l'}</p>`;
}

function desenharFixas(p) {
  const fixas = p.fixas.filter((f) => f.estimativa != null || f.dia);
  $('#lista-fixas').innerHTML = fixas.length ? fixas.map((f) => {
    const hist = Object.entries(f.historico || {}).sort().slice(-6);
    return `<li>
      <span class="icone" style="background:#eeecff;color:var(--roxo)">${icone(f.id === 'casa' ? 'Casa' : f.id === 'luz' || f.id === 'agua' ? 'Moradia' : 'Contas')}</span>
      <span class="info"><strong>${esc(f.nome)}</strong><small>${f.dia ? 'vence dia ' + f.dia + ' · ' : ''}${f.varia ? (hist.length ? `média de ${hist.length} ${hist.length > 1 ? 'meses' : 'mês'}` : 'varia, sem histórico ainda') : 'valor fixo'}${hist.length > 1 ? ' · ' + hist.map(([, v]) => brlCurto(v)).join(', ') : ''}</small></span>
      <span class="valor" style="color:var(--texto)">${f.estimativa != null ? (f.varia ? '≈ ' : '') + brl(f.estimativa) : '?'}</span></li>`;
  }).join('') : `<li class="vazio">Cadastre as fixas no grupo, ex.:<br><b>fixa internet 120 dia 10</b></li>`;
}

function desenharLancamentos() {
  const doMes = dados.lancamentos.filter((l) => mesDe(l.data) === mes).sort((a, b) => b.data.localeCompare(a.data));
  const lista = filtro === 'todos' ? doMes : doMes.filter((l) => l.tipo === filtro);
  $('#todos').innerHTML = itens(lista, true);
}

// ---------- navegação ----------
function ir(tela) {
  $$('.tela').forEach((t) => t.classList.toggle('ativa', t.id === `tela-${tela}`));
  $$('.menu .item').forEach((b) => b.classList.toggle('ativo', b.dataset.ir === tela));
  window.scrollTo({ top: 0 });
}
document.addEventListener('click', (e) => {
  const alvo = e.target.closest('[data-ir]');
  if (alvo) { e.preventDefault(); ir(alvo.dataset.ir); }
  const abrirM = e.target.closest('[data-abrir]');
  if (abrirM) $('#modal-' + abrirM.dataset.abrir).classList.add('aberto');
  const seta = e.target.closest('[data-mes]');
  if (seta) {
    const [a, m] = mes.split('-').map(Number);
    const d = new Date(a, m - 1 + Number(seta.dataset.mes), 1);
    mes = `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
    desenhar();
  }
  const barra = e.target.closest('.barra');
  if (barra) { mes = barra.dataset.chave; desenhar(); }
});
$$('.aba').forEach((b) => b.addEventListener('click', () => {
  tipoGrafico = b.dataset.tipo;
  $$('.aba').forEach((x) => x.classList.toggle('ativa', x === b));
  desenhar();
}));
$$('.chip[data-filtro]').forEach((b) => b.addEventListener('click', () => {
  filtro = b.dataset.filtro;
  $$('.chip[data-filtro]').forEach((x) => x.classList.toggle('ativo', x === b));
  desenharLancamentos();
}));
$$('.fundo-modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('aberto'); }));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.fundo-modal').forEach((m) => m.classList.remove('aberto')); });

$('#exportar').addEventListener('click', () => {
  const linhas = dados.lancamentos.filter((l) => mesDe(l.data) === mes);
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Data;Tipo;Valor;Categoria;Descrição;Conta;Quem']
    .concat(linhas.map((l) => [l.data.replace('T', ' '), l.tipo, String(l.valor).replace('.', ','), l.categoria, l.descricao, NOME_CONTA(l.conta), l.nome].map(q).join(';')))
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `financas-${mes}.csv`;
  a.click();
});

// ---------- novo lançamento: monta a frase e abre o WhatsApp ----------
const SUFIXO = { conta: '', credito: ' no crédito', banricompras: ' pra 30', alimentacao: ' alimentação', mercadopago: ' pix' };
const ROTULO = { conta: 'Conta', credito: 'Crédito', banricompras: 'BanriCompras', alimentacao: 'Alimentação', mercadopago: 'Pix (MP)' };
$('#opcoes-conta').innerHTML = Object.keys(SUFIXO).map((k, i) => `<label><input type="radio" name="conta" value="${k}" ${i ? '' : 'checked'}><span>${ROTULO[k]}</span></label>`).join('');
const formNovo = $('#form-novo');
function frase() {
  const v = formNovo.valor.value.trim();
  const d = formNovo.descricao.value.trim().toLowerCase();
  if (!v || !d) return '';
  const suf = SUFIXO[formNovo.conta.value];
  return formNovo.tipo.value === 'receita' ? `+${v} ${d}${suf}` : `${d} ${v}${suf}`;
}
formNovo.addEventListener('input', () => ($('#previa-msg').textContent = frase() || '—'));
$('#abrir-novo').addEventListener('click', () => { formNovo.reset(); $('#previa-msg').textContent = '—'; $('#modal-novo').classList.add('aberto'); setTimeout(() => formNovo.valor.focus(), 60); });
formNovo.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = frase();
  if (!f) return aviso('Preencha valor e o que foi');
  $('#modal-novo').classList.remove('aberto');
  location.href = `https://wa.me/?text=${encodeURIComponent(f)}`;
});

// ---------- início ----------
const salva = localStorage.getItem('senha-painel') || sessionStorage.getItem('senha-painel');
if (salva) entrar(salva, false).catch(() => { localStorage.removeItem('senha-painel'); });
