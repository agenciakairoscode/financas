// Regras do dinheiro: contas, cartões, lançamentos e contas a pagar.
// Este arquivo roda tanto no painel (navegador) quanto na sincronização (Node).

// Estrutura das contas. Os valores reais NÃO ficam aqui (o código é público):
// vêm do contas.local.json na primeira conexão e depois só existem criptografados.
export const CONTAS_INICIAIS = {
  conta: { nome: 'Conta Banrisul', curto: 'Conta', tipo: 'corrente', saldo: 0, limite: 0 },
  credito: { nome: 'Cartão de crédito', curto: 'Crédito', tipo: 'cartao', usado: 0, limite: 0 },
  banricompras: { nome: 'BanriCompras', curto: 'BanriCompras', tipo: 'cartao', usado: 0, limite: 0, prazoDias: 30 },
  alimentacao: { nome: 'BanriAlimentação', curto: 'Alimentação', tipo: 'cartao', usado: 0, limite: 0 },
  mercadopago: { nome: 'Mercado Pago (Pix)', curto: 'Mercado Pago', tipo: 'carteira', saldo: 0 },
};

export const ORDEM_CONTAS = ['conta', 'credito', 'banricompras', 'alimentacao', 'mercadopago'];

// Contas que se repetem todo mês. "varia" = o valor muda (vira média + aviso).
// lembrar = a partir de quando cobrar o valor real (a conta já chegou).
export const FIXAS_INICIAIS = [
  { id: 'luz', nome: 'Luz', apelidos: ['luz', 'energia', 'ceee', 'rge', 'equatorial'], dia: 8, varia: true, lembrar: { dia: 14, mesAnterior: true }, historico: {} },
  { id: 'agua', nome: 'Água', apelidos: ['agua', 'corsan', 'dmae', 'aegea', 'saneamento'], dia: 16, varia: true, lembrar: { dia: 9, mesAnterior: false }, historico: {} },
  { id: 'internet', nome: 'Internet', apelidos: ['internet', 'wifi', 'fibra'], dia: null, varia: false, historico: {} },
  { id: 'casa', nome: 'Casa', apelidos: ['casa', 'aluguel', 'financiamento', 'prestacao'], dia: null, varia: false, historico: {} },
];

// valores = { conta: { saldo, limite }, credito: { usado, limite }, ... }
export function dadosNovos(hoje = dataLocal(), valores = {}) {
  const contas = structuredClone(CONTAS_INICIAIS);
  for (const [k, v] of Object.entries(valores)) if (contas[k]) Object.assign(contas[k], v);
  return {
    versao: 1,
    inicio: hoje,
    contas,
    fixas: structuredClone(FIXAS_INICIAIS),
    combustivel: [],
    lancamentos: [],
    apagar: [],
    config: {},
    processadas: [],
    seq: 1,
    ultimaSync: null,
  };
}

// ---------- datas ----------
const p2 = (n) => String(n).padStart(2, '0');
export function dataLocal(d = new Date()) {
  // sempre no horário de Brasília, mesmo rodando num servidor em UTC
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
export const hojeISO = () => dataLocal().slice(0, 10);
export const mesDe = (iso) => iso.slice(0, 7);
export function somarDias(isoDia, dias) {
  const d = new Date(isoDia.slice(0, 10) + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}
export function mesAnterior(mes) {
  const [a, m] = mes.split('-').map(Number);
  return m === 1 ? `${a - 1}-12` : `${a}-${p2(m - 1)}`;
}
export function proximoMes(mes) {
  const [a, m] = mes.split('-').map(Number);
  return m === 12 ? `${a + 1}-01` : `${a}-${p2(m + 1)}`;
}
export function ultimoDiaDoMes(mes) {
  return somarDias(proximoMes(mes) + '-01', -1);
}

export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeMes = (mes) => MESES[Number(mes.slice(5, 7)) - 1];

const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const dinheiro = (v) => fmt.format(Math.round((v || 0) * 100) / 100);
const r2 = (v) => Math.round(v * 100) / 100;

// ---------- cálculo dos saldos ----------
function mexer(contas, id, delta) {
  // delta > 0 = entra dinheiro / libera limite
  const c = contas[id];
  if (!c) return;
  if (c.tipo === 'cartao') c.usado = r2(c.usado - delta);
  else c.saldo = r2(c.saldo + delta);
}

// Calcula a situação de todas as contas na data "hoje"
export function calcular(dados, hoje = hojeISO()) {
  const contas = structuredClone(dados.contas);
  const aCair = []; // BanriCompras que ainda vão sair da conta
  for (const l of dados.lancamentos) {
    const v = l.valor;
    if (l.tipo === 'despesa') {
      mexer(contas, l.conta, -v);
      if (l.venc) {
        if (l.venc <= hoje) { mexer(contas, l.conta, v); mexer(contas, 'conta', -v); }
        else aCair.push(l);
      }
    } else if (l.tipo === 'receita') {
      mexer(contas, l.conta, v);
    } else if (l.tipo === 'transferencia') {
      mexer(contas, l.conta, -v);
      mexer(contas, l.para, v);
    } else if (l.tipo === 'ajuste') {
      mexer(contas, l.conta, l.delta);
    }
  }
  for (const c of Object.values(contas)) {
    if (c.tipo === 'cartao') c.disponivel = r2(c.limite - c.usado);
    if (c.tipo === 'corrente') c.disponivel = r2(c.saldo + c.limite);
  }
  aCair.sort((a, b) => a.venc.localeCompare(b.venc));
  return { contas, aCair };
}

// Resumo do mês + previsão para o início do mês seguinte
export function panorama(dados, mes = mesDe(hojeISO()), hoje = hojeISO()) {
  const { contas, aCair } = calcular(dados, hoje);
  const doMes = dados.lancamentos.filter((l) => mesDe(l.data) === mes);
  const receitas = r2(doMes.filter((l) => l.tipo === 'receita').reduce((s, l) => s + l.valor, 0));
  const despesas = r2(doMes.filter((l) => l.tipo === 'despesa').reduce((s, l) => s + l.valor, 0));
  const cats = {};
  for (const l of doMes) {
    if (l.tipo !== 'despesa' && l.tipo !== 'receita') continue;
    const k = l.tipo + '|' + l.categoria;
    cats[k] = cats[k] || { tipo: l.tipo, categoria: l.categoria, total: 0, qtd: 0 };
    cats[k].total = r2(cats[k].total + l.valor);
    cats[k].qtd++;
  }
  const porCategoria = Object.values(cats).sort((a, b) => b.total - a.total);

  const contasDoMes = dados.apagar.filter((c) => c.mes === mes).sort((a, b) => (a.dia || 99) - (b.dia || 99));
  const pendentes = contasDoMes.filter((c) => !c.pago);

  // Previsão: o que acontece com a conta Banrisul até o fim do mês
  const fim = ultimoDiaDoMes(mes);
  const pendentesDaConta = pendentes.filter((c) => !c.conta || c.conta === 'conta' || c.fatura);
  const totalPendente = r2(pendentesDaConta.reduce((s, c) => s + (c.valor || 0), 0));
  const banriAteFim = aCair.filter((l) => l.venc <= fim);
  const totalBanri = r2(banriAteFim.reduce((s, l) => s + l.valor, 0));
  const contaFim = r2(contas.conta.saldo - totalPendente - totalBanri);
  const previsao = {
    ate: proximoMes(mes) + '-01',
    totalPendente, totalBanri,
    saldoConta: contaFim,
    disponivelConta: r2(contaFim + contas.conta.limite),
    estoura: contaFim + contas.conta.limite < 0,
  };

  const porMes = {};
  for (const l of dados.lancamentos) {
    if (l.tipo !== 'despesa' && l.tipo !== 'receita') continue;
    const m = mesDe(l.data);
    porMes[m] = porMes[m] || { mes: m, receitas: 0, despesas: 0 };
    porMes[m][l.tipo === 'receita' ? 'receitas' : 'despesas'] += l.valor;
  }

  const fixas = (dados.fixas || []).map((f) => ({ ...f, estimativa: estimativa(f), meses: Object.keys(f.historico || {}).length }));
  return { mes, contas, aCair, receitas, despesas, porCategoria, contasDoMes, pendentes, previsao, porMes: Object.values(porMes), fixas, combustivel: estatisticasCombustivel(dados) };
}

// ---------- aplicar o que veio do WhatsApp ----------
function novoId(dados) { return dados.seq++; }

function acharContaAPagar(dados, texto, mesRef) {
  const norm = normalizarTexto(texto);
  const palavras = norm.split(/[^a-z0-9]+/).filter((w) => w.length > 2);
  let melhor = null, pontos = 0;
  for (const c of dados.apagar) {
    if (c.pago) continue;
    if (c.mes > proximoMes(mesRef)) continue;
    const desc = normalizarTexto(c.descricao);
    const p = palavras.filter((w) => desc.includes(w)).reduce((s, w) => s + w.length, 0);
    // prefere a do mês atual
    const bonus = c.mes === mesRef ? 0.5 : 0;
    if (p > 0 && p + bonus > pontos) { melhor = c; pontos = p + bonus; }
  }
  return melhor;
}

export function normalizarTexto(t) {
  return String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
}

// item = resultado do parser; meta = { data, autor, nome, msg }
// Devolve uma frase curta descrevendo o que foi feito (ou null)
export function aplicar(dados, item, meta) {
  const data = meta.data || dataLocal();
  const base = { data, autor: meta.autor || null, nome: meta.nome || null, msg: meta.msg || null };
  const nomeConta = (id) => dados.contas[id]?.curto || id;

  switch (item.acao) {
    case 'lancamento': {
      const l = { id: novoId(dados), ...base, tipo: item.tipo, valor: item.valor, categoria: item.categoria, descricao: item.descricao, conta: item.conta };
      const prazo = dados.contas[item.conta]?.prazoDias;
      if (item.tipo === 'despesa' && prazo) l.venc = somarDias(data, prazo);
      dados.lancamentos.push(l);
      const sinal = item.tipo === 'receita' ? '🟢 +' : '🔴 −';
      return `${sinal}${dinheiro(item.valor)} ${item.descricao} (${nomeConta(item.conta)}${l.venc ? `, sai da conta em ${l.venc.slice(8, 10)}/${l.venc.slice(5, 7)}` : ''})`;
    }
    case 'transferencia': {
      dados.lancamentos.push({ id: novoId(dados), ...base, tipo: 'transferencia', valor: item.valor, categoria: 'Transferência', descricao: item.descricao || `${nomeConta(item.conta)} → ${nomeConta(item.para)}`, conta: item.conta, para: item.para });
      return `🔁 ${dinheiro(item.valor)} de ${nomeConta(item.conta)} para ${nomeConta(item.para)}`;
    }
    case 'ajuste': {
      const atual = calcular(dados, data.slice(0, 10)).contas[item.conta];
      const c = dados.contas[item.conta];
      // para cartão o valor informado é o "usado"; para conta/carteira é o saldo
      const delta = c.tipo === 'cartao' ? r2(atual.usado - item.valor) : r2(item.valor - atual.saldo);
      if (!delta) return `⚖️ ${c.curto} já estava em ${dinheiro(item.valor)}`;
      dados.lancamentos.push({ id: novoId(dados), ...base, tipo: 'ajuste', valor: Math.abs(delta), delta, categoria: 'Ajuste', descricao: `Ajuste de ${c.curto}`, conta: item.conta });
      return `⚖️ ${c.curto} ajustado para ${dinheiro(item.valor)}${c.tipo === 'cartao' ? ' usado' : ''}`;
    }
    case 'conta_a_pagar': {
      const mes = item.mes || mesPadraoContas(data);
      const fixa = acharFixa(dados, item.descricao);
      const existente = dados.apagar.find((c) => c.mes === mes && ((fixa && c.fixa === fixa.id) || normalizarTexto(c.descricao) === normalizarTexto(item.descricao)));
      if (fixa && item.valor) registrarHistorico(fixa, mes, item.valor, item.dia);
      if (existente) {
        Object.assign(existente, { valor: item.valor ?? existente.valor, dia: item.dia ?? existente.dia, conta: item.conta ?? existente.conta, estimado: item.valor == null && existente.estimado });
        return `📌 ${existente.descricao} de ${nomeMes(mes)}: ${dinheiro(existente.valor)}${existente.dia ? ` dia ${existente.dia}` : ''}`;
      }
      dados.apagar.push({ id: novoId(dados), mes, descricao: fixa?.nome || item.descricao, valor: item.valor, dia: item.dia ?? fixa?.dia ?? null, conta: item.conta ?? null, fatura: !!item.fatura, pago: false, fixa: fixa?.id || null, estimado: false, criadoPor: meta.nome || null });
      return `📌 A pagar: ${fixa?.nome || item.descricao} ${dinheiro(item.valor)}${item.dia ? ` dia ${item.dia}` : ''} (${nomeMes(mes)})`;
    }
    case 'valor_conta': {
      // "luz veio 187,40": o valor real de uma conta que estava só na expectativa
      const fixa = acharFixa(dados, item.texto);
      const mesRef = mesDe(data);
      let conta = fixa
        ? dados.apagar.filter((c) => c.fixa === fixa.id && !c.pago && c.mes >= mesRef && c.mes <= proximoMes(mesRef)).sort((a, b) => a.mes.localeCompare(b.mes))[0]
        : acharContaAPagar(dados, item.texto, mesRef);
      if (!conta && fixa) {
        const mes = fixa.lembrar?.mesAnterior && Number(data.slice(8, 10)) >= (fixa.lembrar.dia - 4) ? proximoMes(mesRef) : mesRef;
        conta = { id: novoId(dados), mes, descricao: fixa.nome, valor: null, dia: fixa.dia, conta: fixa.conta || null, fatura: false, pago: false, fixa: fixa.id };
        dados.apagar.push(conta);
      }
      if (!conta) return aplicar(dados, { acao: 'conta_a_pagar', descricao: capitalizar(item.texto), valor: item.valor }, meta);
      const esperado = conta.valor;
      Object.assign(conta, { valor: item.valor, estimado: false });
      if (fixa) registrarHistorico(fixa, conta.mes, item.valor);
      const dif = esperado ? r2(item.valor - esperado) : null;
      return `📌 ${conta.descricao} de ${nomeMes(conta.mes)}: ${dinheiro(item.valor)}${conta.dia ? `, vence dia ${conta.dia}` : ''}${dif ? ` (${dif > 0 ? '+' : '−'}${dinheiro(Math.abs(dif))} do esperado)` : ''}`;
    }
    case 'fixa': {
      // "fixa internet 120 dia 10": conta que se repete todo mês
      let fixa = acharFixa(dados, item.descricao);
      if (!fixa) {
        fixa = { id: normalizarTexto(item.descricao).replace(/[^a-z0-9]+/g, '-'), nome: item.descricao, apelidos: [normalizarTexto(item.descricao)], dia: null, varia: false, historico: {} };
        dados.fixas.push(fixa);
      }
      if (item.dia) fixa.dia = item.dia;
      if (item.varia != null) fixa.varia = item.varia;
      if (item.conta) fixa.conta = item.conta;
      const mes = mesPadraoContas(data);
      if (item.valor) {
        registrarHistorico(fixa, mes, item.valor);
        aplicar(dados, { acao: 'conta_a_pagar', descricao: fixa.nome, valor: item.valor, dia: fixa.dia, mes }, meta);
      }
      return `📎 Fixa: ${fixa.nome}${item.valor ? ` ${dinheiro(item.valor)}` : ''}${fixa.dia ? ` todo dia ${fixa.dia}` : ''}${fixa.varia ? ' (valor varia)' : ''}`;
    }
    case 'abastecimento': {
      const l = { id: novoId(dados), ...base, tipo: 'despesa', valor: item.valor, categoria: 'Transporte', descricao: item.descricao || 'Combustível', conta: item.conta };
      const prazo = dados.contas[item.conta]?.prazoDias;
      if (prazo) l.venc = somarDias(data, prazo);
      dados.lancamentos.push(l);
      const litros = item.litros ?? (item.preco ? r2(item.valor / item.preco) : null);
      dados.combustivel = dados.combustivel || [];
      dados.combustivel.push({ id: l.id, data, km: item.km, valor: item.valor, litros, lancamento: l.id });
      const c = estatisticasCombustivel(dados);
      const u = c.ultimo;
      let txt = `⛽ ${dinheiro(item.valor)} no km ${item.km.toLocaleString('pt-BR')} (${dados.contas[item.conta]?.curto || item.conta})`;
      if (u?.kmRodados && u.data === data) txt += `\n   ${u.kmRodados} km desde o último tanque · ${dinheiro(u.custoKm)}/km${u.kmPorLitro ? ` · ${u.kmPorLitro.toLocaleString('pt-BR')} km/l` : ''}`;
      if (c.mediaCustoKm) txt += `\n   Média geral: ${dinheiro(c.mediaCustoKm)}/km${c.mediaKmL ? ` · ${c.mediaKmL.toLocaleString('pt-BR')} km/l` : ''}`;
      return txt;
    }
    case 'pagamento': {
      const conta = acharContaAPagar(dados, item.texto, mesDe(data));
      if (conta?.fixa && item.valor) {
        const f = dados.fixas.find((x) => x.id === conta.fixa);
        if (f) registrarHistorico(f, conta.mes, item.valor);
      }
      const ehFatura = item.fatura || conta?.fatura;
      const valor = item.valor ?? conta?.valor;
      if (!valor) return `❓ Não achei "${item.texto}" nas contas a pagar. Mande com o valor, ex.: paguei luz 180`;
      const origem = item.conta || (conta?.conta && !ehFatura ? conta.conta : 'conta');
      let l;
      if (ehFatura) {
        l = { id: novoId(dados), ...base, tipo: 'transferencia', valor, categoria: 'Fatura', descricao: conta?.descricao || 'Fatura do cartão', conta: origem === 'credito' ? 'conta' : origem, para: 'credito' };
      } else {
        l = { id: novoId(dados), ...base, tipo: 'despesa', valor, categoria: item.categoria || categoriaDe(conta?.descricao || item.texto), descricao: conta?.descricao || capitalizar(item.texto) || 'Pagamento', conta: origem };
        const prazo = dados.contas[origem]?.prazoDias;
        if (prazo) l.venc = somarDias(data, prazo);
      }
      dados.lancamentos.push(l);
      if (conta) Object.assign(conta, { pago: true, pagoEm: data, lancamento: l.id, valorPago: valor, valor, estimado: false });
      return `✅ Pago: ${l.descricao} ${dinheiro(valor)}${conta ? '' : ' (não estava na lista)'}`;
    }
    case 'apagar': {
      for (let i = dados.lancamentos.length - 1; i >= 0; i--) {
        const l = dados.lancamentos[i];
        if (meta.autor && l.autor !== meta.autor) continue;
        dados.lancamentos.splice(i, 1);
        const c = dados.apagar.find((x) => x.lancamento === l.id);
        if (c) Object.assign(c, { pago: false, pagoEm: null, lancamento: null, valorPago: null });
        return `🗑️ Apaguei: ${l.descricao} (${dinheiro(l.valor)})`;
      }
      return '🗑️ Não achei lançamento seu para apagar';
    }
  }
  return null;
}

// ---------- contas fixas ----------
export function acharFixa(dados, texto) {
  const palavras = normalizarTexto(texto || '').split(/[^a-z0-9]+/).filter(Boolean);
  const frase = palavras.join(' ');
  return (dados.fixas || []).find((f) => f.apelidos.some((a) => (a.includes(' ') ? frase.includes(a) : palavras.includes(a)))) || null;
}

function registrarHistorico(fixa, mes, valor, dia) {
  fixa.historico = fixa.historico || {};
  fixa.historico[mes] = valor;
  if (dia && !fixa.dia) fixa.dia = dia;
}

// Média dos últimos 6 meses (para as que variam) ou o último valor (fixas)
export function estimativa(fixa) {
  const meses = Object.keys(fixa.historico || {}).sort();
  if (!meses.length) return null;
  if (!fixa.varia) return fixa.historico[meses.at(-1)];
  const ult = meses.slice(-6).map((m) => fixa.historico[m]);
  return r2(ult.reduce((s, v) => s + v, 0) / ult.length);
}

function dataDoLembrete(fixa, mes) {
  if (!fixa.lembrar) return null;
  const m = fixa.lembrar.mesAnterior ? mesAnterior(mes) : mes;
  return `${m}-${p2(fixa.lembrar.dia)}`;
}

// Garante as contas fixas do mês (com o valor esperado) e devolve os lembretes do dia.
// Chamada a cada sincronização.
export function rotina(dados, hoje = hojeISO()) {
  dados.fixas = dados.fixas || structuredClone(FIXAS_INICIAIS);
  const mes = mesDe(hoje);
  const lembretes = [];
  for (const f of dados.fixas) {
    for (const m of [mes, proximoMes(mes)]) {
      const jaTem = dados.apagar.find((c) => c.mes === m && (c.fixa === f.id || acharFixa({ fixas: [f] }, c.descricao)));
      if (jaTem) { if (!jaTem.fixa) jaTem.fixa = f.id; continue; }
      const lemb = dataDoLembrete(f, m);
      const abre = m === mes || (lemb && hoje >= lemb) || Number(hoje.slice(8, 10)) >= 25;
      if (!abre) continue;
      const est = estimativa(f);
      if (est == null && !f.varia && !f.dia) continue; // fixa ainda sem nenhuma informação
      dados.apagar.push({ id: dados.seq++, mes: m, descricao: f.nome, valor: est, dia: f.dia, conta: f.conta || null, fatura: false, pago: false, fixa: f.id, estimado: f.varia || est == null });
    }
  }
  for (const c of dados.apagar) {
    if (c.pago) continue;
    const f = c.fixa && dados.fixas.find((x) => x.id === c.fixa);
    // 1) conta que varia e já deve ter chegado: pede o valor certo
    const lemb = f && dataDoLembrete(f, c.mes);
    if (c.estimado && lemb && hoje >= lemb && c.lembradoEm !== hoje) {
      c.lembradoEm = hoje;
      lembretes.push(`📨 A ${c.descricao.toLowerCase()} de ${nomeMes(c.mes)} já deve ter chegado. Espero ${c.valor ? `uns ${dinheiro(c.valor)}` : 'o valor'}${c.dia ? ` (vence dia ${c.dia})` : ''}. Mande: *${c.descricao.toLowerCase()} veio 0,00*`);
    }
    // 2) vencendo hoje ou amanhã
    if (c.dia) {
      const venc = `${c.mes}-${p2(Math.min(c.dia, Number(ultimoDiaDoMes(c.mes).slice(8))))}`;
      const falta = Math.round((new Date(venc + 'T12:00:00Z') - new Date(hoje + 'T12:00:00Z')) / 86400000);
      if (falta >= 0 && falta <= 1 && c.avisadoVenc !== hoje) {
        c.avisadoVenc = hoje;
        lembretes.push(`⏰ ${c.descricao} vence ${falta ? 'amanhã' : 'hoje'}: ${c.valor ? dinheiro(c.valor) : 'valor ainda não informado'}${c.estimado ? ' (estimado)' : ''}`);
      }
    }
  }
  return lembretes;
}

// ---------- combustível ----------
export function estatisticasCombustivel(dados) {
  const lista = [...(dados.combustivel || [])].sort((a, b) => a.km - b.km);
  const trechos = [];
  for (let i = 1; i < lista.length; i++) {
    const a = lista[i - 1], b = lista[i];
    const km = b.km - a.km;
    if (km <= 0 || km > 3000) continue; // quilometragem digitada errada
    // tanque cheio: o que entrou agora foi o que gastou desde o último
    trechos.push({ data: b.data, kmRodados: km, valor: b.valor, litros: b.litros, custoKm: r2(b.valor / km), kmPorLitro: b.litros ? Math.round((km / b.litros) * 10) / 10 : null });
  }
  const totKm = trechos.reduce((s, t) => s + t.kmRodados, 0);
  const totVal = trechos.reduce((s, t) => s + t.valor, 0);
  const comL = trechos.filter((t) => t.litros);
  const kmL = comL.reduce((s, t) => s + t.kmRodados, 0);
  const lit = comL.reduce((s, t) => s + t.litros, 0);
  return {
    abastecimentos: lista,
    trechos,
    ultimo: trechos.at(-1) || null,
    mediaCustoKm: totKm ? Math.round((totVal / totKm) * 100) / 100 : null,
    mediaKmL: lit ? Math.round((kmL / lit) * 10) / 10 : null,
    kmTotal: totKm,
  };
}

// Lista "a pagar" mandada depois do dia 25 vale para o mês seguinte
export function mesPadraoContas(data) {
  const mes = mesDe(data);
  return Number(data.slice(8, 10)) >= 25 ? proximoMes(mes) : mes;
}

function capitalizar(s) { s = String(s || '').trim(); return s ? s[0].toUpperCase() + s.slice(1) : s; }

// ---------- categorias ----------
export const CATEGORIAS = {
  Mercado: ['mercado', 'supermercado', 'feira', 'hortifruti', 'atacadao', 'assai', 'carrefour', 'padaria', 'acougue', 'zaffari', 'nacional', 'bistek', 'rancho'],
  Alimentação: ['restaurante', 'lanche', 'pizza', 'ifood', 'hamburguer', 'xis', 'almoco', 'janta', 'jantar', 'cafe', 'marmita', 'delivery', 'sorvete', 'acai', 'churrasco'],
  Transporte: ['uber', 'gasolina', 'combustivel', 'posto', 'onibus', 'metro', 'trensurb', 'estacionamento', 'pedagio', 'taxi', 'passagem', 'etanol', 'mecanico', 'ipva', 'carro', 'moto'],
  Moradia: ['aluguel', 'condominio', 'luz', 'energia', 'ceee', 'rge', 'agua', 'corsan', 'dmae', 'gas', 'internet', 'iptu', 'reforma'],
  Saúde: ['farmacia', 'remedio', 'medico', 'consulta', 'exame', 'dentista', 'plano', 'unimed', 'academia', 'hospital'],
  Lazer: ['cinema', 'show', 'bar', 'cerveja', 'viagem', 'passeio', 'festa', 'jogo', 'balada'],
  Assinaturas: ['netflix', 'spotify', 'assinatura', 'youtube', 'prime', 'disney', 'hbo', 'max', 'icloud', 'chatgpt', 'claude', 'globoplay'],
  Compras: ['roupa', 'sapato', 'shopee', 'mercadolivre', 'amazon', 'shein', 'loja', 'presente', 'eletronico', 'temu'],
  Educação: ['curso', 'escola', 'faculdade', 'livro', 'mensalidade', 'material'],
  Contas: ['fatura', 'boleto', 'emprestimo', 'parcela', 'juros', 'taxa', 'tarifa', 'imposto', 'celular', 'telefone', 'vivo', 'claro', 'tim', 'seguro', 'consorcio'],
  Pets: ['pet', 'racao', 'veterinario', 'petshop'],
  Casa: ['casa', 'limpeza', 'moveis', 'utensilio', 'faxina', 'diarista'],
  Salário: ['salario', 'pagamento', 'holerite', 'adiantamento', 'decimo', 'ferias'],
  Freela: ['freela', 'freelance', 'cliente', 'servico', 'job', 'projeto'],
  Vendas: ['venda', 'vendi', 'vendido'],
  Investimentos: ['rendimento', 'dividendo', 'investimento', 'cdb', 'tesouro', 'poupanca'],
};
export const CATEGORIAS_RECEITA = new Set(['Salário', 'Freela', 'Vendas', 'Investimentos']);

export function categoriaDe(texto, tipo = 'despesa') {
  const palavras = normalizarTexto(texto || '').split(/[^a-z0-9]+/).filter(Boolean);
  for (const [cat, chaves] of Object.entries(CATEGORIAS)) {
    if (tipo === 'despesa' && CATEGORIAS_RECEITA.has(cat)) continue;
    if (tipo === 'receita' && !CATEGORIAS_RECEITA.has(cat)) continue;
    if (chaves.some((k) => palavras.includes(k))) return cat;
  }
  return tipo === 'receita' ? 'Outras receitas' : 'Outros';
}
