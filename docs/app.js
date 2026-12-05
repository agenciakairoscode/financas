import { resumoDoMes, hojeISO, mesDe, MESES, dinheiro, CATEGORIAS_SAIDA, CATEGORIAS_ENTRADA } from './financas.js';

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const brl = dinheiro;
const p2 = (n) => String(n).padStart(2, '0');
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const ddmm = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

let dados = null;
let mes = mesDe(hojeISO());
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
  let d;
  try { d = await decifrar(await r.text(), senha); } catch { throw new Error('Senha errada.'); }
  // dados antigos (antes da versão simples) até o robô rodar de novo
  for (const l of d.lancamentos || []) { if (l.tipo === 'despesa') l.tipo = 'saida'; if (l.tipo === 'receita') l.tipo = 'entrada'; }
  d.lancamentos = (d.lancamentos || []).filter((l) => l.tipo === 'saida' || l.tipo === 'entrada');
  d.fixas = d.fixas || []; d.combustivel = d.combustivel || [];
  return d;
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
  Dízimo: '<path d="M12 3v18M7 8h10"/><path d="M5 21h14"/>',
  Mercado: '<path d="M3 4h2l2.4 11h11l2-8H6.2"/><circle cx="9" cy="19.5" r="1.3"/><circle cx="17" cy="19.5" r="1.3"/>',
  Alimentação: '<path d="M7 3v8m-3-8v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 0-3 2.5-3 6 0 2 1 3 3 3v9"/>',
  Casa: '<path d="M3 11 12 4l9 7M5 9.5V20h14V9.5M10 20v-5h4v5"/>',
  Carro: '<path d="M5 17h14M6 17l1.5-6h9L18 17M7 17v3m10-3v3M8 11l1.5-4h5L16 11"/>',
  Saúde: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  Lazer: '<circle cx="12" cy="12" r="8.5"/><path d="M9 14.5s1 1.5 3 1.5 3-1.5 3-1.5M9 9.5h.01M15 9.5h.01"/>',
  Compras: '<path d="M6 8h12l-1 12H7zM9 8V6a3 3 0 0 1 6 0v2"/>',
  Outros: '<circle cx="6" cy="12" r="1.3"/><circle cx="12" cy="12" r="1.3"/><circle cx="18" cy="12" r="1.3"/>',
  Salário: '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  Extra: '<path d="M12 3v18M17 7.5c0-1.9-2.2-3-5-3s-5 1.1-5 3.2 2.2 2.8 5 3.3 5 1.3 5 3.5-2.2 3.3-5 3.3-5-1.2-5-3"/>',
  bomba: '<path d="M4 20V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v15M3 20h12M14 9h2a2 2 0 0 1 2 2v5a1.5 1.5 0 0 0 3 0V8l-3-3M7 7h4"/>',
};
const CORES = { Dízimo: '#c9a800', Mercado: '#4b3df0', Alimentação: '#ff9f43', Casa: '#6c5cff', Carro: '#2d9cdb', Saúde: '#ff4d67', Lazer: '#c56cf0', Compras: '#1fbf75', Outros: '#8a8aa6' };
const icone = (k) => `<svg viewBox="0 0 24 24">${ICONES[k] || ICONES.Outros}</svg>`;

// ---------- desenhar ----------
function desenhar() {
  const r = resumoDoMes(dados, mes);
  const [a, m] = mes.split('-').map(Number);
  $('#nome-mes').textContent = `${MESES[m - 1]}${a !== Number(hojeISO().slice(0, 4)) ? ' ' + a : ''}`;
  $('#atualizado').textContent = dados.ultimaSync ? `atualizado ${quando(dados.ultimaSync)}` : '';

  $('#saldo').textContent = brl(r.saldo);
  $('#entradas').textContent = brl(r.entradas);
  $('#saidas').textContent = brl(r.saidas);

  desenharDizimo(r);
  desenharFixos(r);
  desenharCategorias(r);
  desenharCombustivel(r);
  desenharLancamentos(r);
}

function quando(iso) {
  const min = Math.round((Date.now() - new Date(iso + (iso.length <= 19 ? '-03:00' : ''))) / 60000);
  if (min < 2) return 'agora';
  if (min < 60) return `há ${min} min`;
  if (min < 60 * 24) return `há ${Math.round(min / 60)} h`;
  return `em ${ddmm(iso)}`;
}

function desenharDizimo(r) {
  const d = r.dizimo;
  const pct = d.devido ? Math.min(100, (d.entregue / d.devido) * 100) : 0;
  $('#dizimo').innerHTML = d.devido || d.entregue ? `
    <div class="diz-linha"><div><small>10% das entradas</small><strong>${brl(d.devido)}</strong></div>
      <div class="diz-dir"><small>${d.falta > 0 ? 'Falta entregar' : 'Entregue'}</small><strong class="${d.falta > 0 ? '' : 'ok'}">${d.falta > 0 ? brl(d.falta) : '✓ ' + brl(d.entregue)}</strong></div></div>
    <div class="barrinha"><i style="width:${pct}%;background:var(--amarelo-escuro)"></i></div>
    <small class="diz-nota">Entregue: ${brl(d.entregue)}${d.falta > 0 ? ' · toque no + › Saída › Dízimo' : ' · Deus abençoe a fidelidade de vocês!'}</small>`
    : '<p class="vazio-mini">Quando entrar dinheiro, aqui aparece o dízimo do mês (10%).</p>';
}

function desenharFixos(r) {
  $('#fixos').innerHTML = r.fixos.length ? r.fixos.map((f) => {
    const status = f.pago ? 'pago' : f.valor == null ? 'sem valor ainda' : f.estimado ? (f.varia ? 'média, falta a conta chegar' : 'previsto') : 'conta chegou';
    return `<li class="${f.pago ? 'pago' : ''}">
      <span class="marca">${f.pago ? '✓' : f.dia || '–'}</span>
      <span class="info"><strong>${esc(f.nome)}</strong><small>${f.dia && !f.pago ? `vence dia ${f.dia} · ` : ''}${status}</small></span>
      <span class="valor">${f.valor != null ? (f.estimado && !f.pago && f.varia ? '≈ ' : '') + brl(f.valor) : '?'}</span></li>`;
  }).join('') : `<li class="vazio-mini">Nenhum fixo. Mande no grupo: <b>fixo internet 120 dia 10</b></li>`;
  $('#falta-fixos').textContent = brl(r.fixosPendentes);
  $('#falta-dizimo').textContent = brl(r.dizimo.falta);
  $('#saldo-previsto').textContent = brl(r.saldoPrevisto);
  $('#saldo-previsto').classList.toggle('negativo', r.saldoPrevisto < 0);
}

function desenharCategorias(r) {
  if (!r.porCategoria.length) { $('#categorias').innerHTML = '<p class="vazio-mini">Sem saídas neste mês ainda.</p>'; return; }
  const max = r.porCategoria[0].total;
  $('#categorias').innerHTML = r.porCategoria.map((c) => `
    <div class="cat">
      <span class="icone" style="color:${CORES[c.categoria] || CORES.Outros}">${icone(c.categoria)}</span>
      <div class="cat-meio"><div class="cat-linha"><span>${esc(c.categoria)}</span><b>${brl(c.total)}</b></div>
        <div class="barrinha"><i style="width:${(c.total / max) * 100}%;background:${CORES[c.categoria] || CORES.Outros}"></i></div>
        <small>${Math.round((c.total / r.saidas) * 100)}% das saídas</small></div>
    </div>`).join('');
}

function desenharCombustivel(r) {
  const c = r.combustivel;
  if (!c.abastecimentos.length) {
    $('#combustivel').innerHTML = `<p class="vazio-mini">Ao encher o tanque, lance em <b>Carro</b> marcando “Enchi o tanque” com o km do painel.</p>`;
    return;
  }
  const u = c.abastecimentos.at(-1);
  $('#combustivel').innerHTML = `
    <div class="comb">
      <div><strong>${c.mediaKmL ? c.mediaKmL.toLocaleString('pt-BR') : '–'}</strong><small>km por litro</small></div>
      <div><strong>${c.mediaCustoKm ? brl(c.mediaCustoKm) : '–'}</strong><small>por km</small></div>
      <div><strong>${brl(r.combustivelMes).replace(',00', '')}</strong><small>no mês</small></div>
    </div>
    <p class="nota-comb">${c.trechos.length ? `${c.kmTotal.toLocaleString('pt-BR')} km medidos em ${c.trechos.length} tanque${c.trechos.length > 1 ? 's' : ''}` : 'A média aparece a partir do 2º tanque cheio'} · último: km ${u.km.toLocaleString('pt-BR')} em ${ddmm(u.data)}${c.mediaKmL || !c.trechos.length ? '' : ' · informe os litros para ver o km/l'}</p>`;
}

function desenharLancamentos(r) {
  const doMes = [...r.lancamentos].sort((a, b) => b.data.localeCompare(a.data));
  const lista = filtro === 'todos' ? doMes : doMes.filter((l) => l.tipo === filtro);
  if (!lista.length) { $('#todos').innerHTML = `<li class="vazio">Nada por aqui ainda.<br>Toque no <b>+</b> para lançar.</li>`; return; }
  let diaAnt = '';
  $('#todos').innerHTML = lista.map((l) => {
    const dia = l.data.slice(0, 10);
    let cab = '';
    if (dia !== diaAnt) {
      diaAnt = dia;
      const doDia = lista.filter((x) => x.data.startsWith(dia) && x.tipo === 'saida').reduce((s, x) => s + x.valor, 0);
      cab = `<li class="cabecalho-dia"><span>${new Date(dia + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'short' })}</span>${doDia ? `<span>−${brl(doDia)}</span>` : ''}</li>`;
    }
    const sinal = l.tipo === 'entrada' ? '+' : '−';
    return `${cab}<li class="${l.tipo}">
      <span class="icone" style="color:${l.tipo === 'entrada' ? 'var(--verde)' : CORES[l.categoria] || CORES.Outros}">${icone(l.categoria)}</span>
      <span class="info"><strong>${esc(l.descricao)}</strong><small>${esc(l.categoria)}${l.nome ? ' · ' + esc(l.nome.split(' ')[0]) : ''}</small></span>
      <span class="valor">${sinal}${brl(l.valor)}</span>
    </li>`;
  }).join('');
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
  if (seta && dados) {
    const [a, m] = mes.split('-').map(Number);
    const d = new Date(a, m - 1 + Number(seta.dataset.mes), 1);
    mes = `${d.getFullYear()}-${p2(d.getMonth() + 1)}`;
    desenhar();
  }
});
$$('.chip[data-filtro]').forEach((b) => b.addEventListener('click', () => {
  filtro = b.dataset.filtro;
  $$('.chip[data-filtro]').forEach((x) => x.classList.toggle('ativo', x === b));
  desenharLancamentos(resumoDoMes(dados, mes));
}));
$$('.fundo-modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.classList.remove('aberto'); }));
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') $$('.fundo-modal').forEach((m) => m.classList.remove('aberto')); });

$('#exportar').addEventListener('click', () => {
  const linhas = dados.lancamentos.filter((l) => mesDe(l.data) === mes);
  const q = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = ['Data;Tipo;Valor;Categoria;Descrição;Quem']
    .concat(linhas.map((l) => [l.data.replace('T', ' '), l.tipo === 'entrada' ? 'Entrada' : 'Saída', String(l.valor).replace('.', ','), l.categoria, l.descricao, l.nome].map(q).join(';')))
    .join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `gastos-${mes}.csv`;
  a.click();
});

// ---------- NOVO LANÇAMENTO: entrada/saída → categoria → valor ----------
const novo = { tipo: null, categoria: null, etapa: 1 };
const form = $('#form-valor');

function etapa(n) {
  novo.etapa = n;
  $$('#folha-novo .etapa').forEach((el) => el.classList.toggle('ativa', Number(el.dataset.etapa) === n));
  $('#voltar').style.visibility = n > 1 ? 'visible' : 'hidden';
  $('#passo').textContent = `${n}/3`;
  if (n === 3) setTimeout(() => form.valor.focus(), 80);
}

function abrirNovo() {
  novo.tipo = novo.categoria = null;
  form.reset();
  etapa(1);
  $('#modal-novo').classList.add('aberto');
}
$('#abrir-novo').addEventListener('click', abrirNovo);
$('#voltar').addEventListener('click', () => etapa(Math.max(1, novo.etapa - 1)));

$$('[data-tipo]').forEach((b) => b.addEventListener('click', () => {
  novo.tipo = b.dataset.tipo;
  const cats = novo.tipo === 'saida' ? CATEGORIAS_SAIDA : CATEGORIAS_ENTRADA;
  $('#grade-cats').className = 'grade-cats ' + novo.tipo;
  $('#grade-cats').innerHTML = cats.map((c) => `
    <button type="button" data-cat="${esc(c.nome)}"><span class="icone" style="color:${novo.tipo === 'entrada' ? 'var(--verde)' : CORES[c.nome]}">${icone(c.nome)}</span>${esc(c.nome)}</button>`).join('');
  etapa(2);
}));

// sugestões rápidas de descrição por categoria
function atalhosDe(cat) {
  if (cat === 'Dízimo') return ['Dízimo', 'Oferta'];
  if (cat === 'Casa') return (dados?.fixas || []).map((f) => f.nome);
  if (cat === 'Carro') return ['Gasolina', 'Etanol', 'Uber', 'Mecânico'];
  if (cat === 'Alimentação') return ['Lanche', 'Pizza', 'Restaurante', 'iFood'];
  if (cat === 'Saúde') return ['Farmácia', 'Consulta'];
  return [];
}

$('#grade-cats').addEventListener('click', (e) => {
  const b = e.target.closest('[data-cat]');
  if (!b) return;
  novo.categoria = b.dataset.cat;
  form.reset();
  $('#escolha').innerHTML = `<span class="etiqueta ${novo.tipo}">${novo.tipo === 'saida' ? '↓ Saída' : '↑ Entrada'}</span><span class="etiqueta">${icone(novo.categoria)} ${esc(novo.categoria)}</span>`;
  $('#atalhos').innerHTML = atalhosDe(novo.categoria).map((t) => `<button type="button" class="chip" data-atalho="${esc(t)}">${esc(t)}</button>`).join('');
  const falta = novo.categoria === 'Dízimo' && dados ? resumoDoMes(dados, mesDe(hojeISO())).dizimo.falta : 0;
  if (falta > 0) $('#atalhos').insertAdjacentHTML('afterbegin', `<button type="button" class="chip chip-diz" data-dizimo="${String(falta).replace('.', ',')}">10% do mês: ${brl(falta)}</button>`);
  if (novo.categoria === 'Dízimo') form.descricao.value = 'Dízimo';
  $('#campos-carro').hidden = novo.categoria !== 'Carro';
  $('#campos-tanque').hidden = true;
  atualizarPrevia();
  etapa(3);
});

$('#atalhos').addEventListener('click', (e) => {
  const dz = e.target.closest('[data-dizimo]');
  if (dz) { form.valor.value = dz.dataset.dizimo; atualizarPrevia(); return; }
  const b = e.target.closest('[data-atalho]');
  if (!b) return;
  form.descricao.value = b.dataset.atalho;
  if (/gasolina|etanol/i.test(b.dataset.atalho)) { form.tanque.checked = true; $('#campos-tanque').hidden = false; }
  atualizarPrevia();
});
form.tanque.addEventListener('change', () => { $('#campos-tanque').hidden = !form.tanque.checked; atualizarPrevia(); });

const numero = (s) => { const t = String(s).trim().replace(/\s/g, '').replace(/^r\$/i, ''); return /^\d{1,3}(\.\d{3})*(,\d{1,2})?$|^\d+([.,]\d{1,2})?$/.test(t) ? t : null; };
const ehFixa = (desc) => (dados?.fixas || []).some((f) => f.nome.toLowerCase() === desc.toLowerCase());

function frase() {
  if (!novo.tipo || !novo.categoria) return '';
  const valor = numero(form.valor.value);
  const desc = form.descricao.value.replace(/[#+\d]/g, ' ').replace(/\s+/g, ' ').trim();
  const tag = '#' + novo.categoria.toLowerCase();
  if (novo.tipo === 'entrada') return valor ? `+${valor} ${desc || novo.categoria} ${tag}` : '';
  if (novo.categoria === 'Carro' && form.tanque.checked) {
    const km = form.km.value.replace(/\D/g, '');
    const litros = numero(form.litros.value);
    if (!valor || !km) return '';
    return `${desc && /etanol|alcool|álcool|diesel|gnv/i.test(desc) ? desc.toLowerCase() : 'gasolina'} ${valor} km ${km}${litros ? ` ${litros} litros` : ''}`;
  }
  // fixo sem valor: o robô usa o valor que chegou (ou a média)
  if (!valor) return desc && ehFixa(desc) ? `paguei ${desc.toLowerCase()}` : '';
  return `${desc || novo.categoria} ${valor} ${tag}`;
}
function atualizarPrevia() { $('#previa-msg').textContent = frase() || '—'; }
form.addEventListener('input', atualizarPrevia);

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const f = frase();
  if (!f) {
    if (novo.categoria === 'Carro' && form.tanque.checked && !form.km.value) return aviso('Informe o km do painel');
    return aviso('Digite o valor (ex.: 45,90)');
  }
  $('#modal-novo').classList.remove('aberto');
  location.href = `https://wa.me/?text=${encodeURIComponent(f)}`;
});

// ---------- início ----------
const salva = localStorage.getItem('senha-painel') || sessionStorage.getItem('senha-painel');
if (salva) entrar(salva, false).catch(() => { localStorage.removeItem('senha-painel'); });
