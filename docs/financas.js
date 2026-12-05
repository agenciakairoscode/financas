// Regras do controle de gastos. Roda no painel (navegador) e no robô (Node).
// Só entradas e saídas por categoria, gastos fixos com previsão e média de combustível.

export const VERSAO = 2;
export const DIZIMO = 0.1; // "Trazei todos os dízimos à casa do tesouro" (Malaquias 3:10)

// Poucas categorias, para o fechamento do mês ficar organizado
export const CATEGORIAS_SAIDA = [
  { nome: 'Dízimo', icone: 'dizimo', chaves: ['dizimo', 'dizimos', 'oferta', 'ofertas', 'igreja', 'missoes', 'primicias'] },
  { nome: 'Mercado', icone: 'mercado', chaves: ['mercado', 'supermercado', 'feira', 'hortifruti', 'atacadao', 'assai', 'carrefour', 'padaria', 'acougue', 'zaffari', 'bistek', 'rancho', 'fruteira'] },
  { nome: 'Alimentação', icone: 'alimentacao', chaves: ['restaurante', 'lanche', 'pizza', 'ifood', 'hamburguer', 'xis', 'almoco', 'janta', 'jantar', 'cafe', 'marmita', 'delivery', 'sorvete', 'acai', 'churrasco', 'lanchonete', 'pastel', 'alimentacao'] },
  { nome: 'Casa', icone: 'casa', chaves: ['casa', 'aluguel', 'condominio', 'luz', 'energia', 'ceee', 'rge', 'agua', 'corsan', 'dmae', 'gas', 'internet', 'iptu', 'reforma', 'limpeza', 'moveis', 'celular', 'telefone', 'netflix', 'spotify', 'assinatura', 'streaming', 'diarista', 'faxina', 'conta'] },
  { nome: 'Carro', icone: 'carro', chaves: ['carro', 'gasolina', 'etanol', 'alcool', 'diesel', 'combustivel', 'posto', 'abasteci', 'uber', 'onibus', 'estacionamento', 'pedagio', 'mecanico', 'oficina', 'ipva', 'seguro', 'lavagem', 'pneu', 'moto', 'transporte', 'passagem'] },
  { nome: 'Saúde', icone: 'saude', chaves: ['farmacia', 'remedio', 'medico', 'consulta', 'exame', 'dentista', 'plano', 'unimed', 'academia', 'hospital', 'saude'] },
  { nome: 'Lazer', icone: 'lazer', chaves: ['cinema', 'show', 'bar', 'cerveja', 'viagem', 'passeio', 'festa', 'jogo', 'balada', 'lazer', 'presente'] },
  { nome: 'Compras', icone: 'compras', chaves: ['roupa', 'sapato', 'tenis', 'shopee', 'mercadolivre', 'amazon', 'shein', 'loja', 'eletronico', 'temu', 'compras', 'compra'] },
  { nome: 'Outros', icone: 'outros', chaves: ['outros', 'outro'] },
];
export const CATEGORIAS_ENTRADA = [
  { nome: 'Salário', icone: 'salario', chaves: ['salario', 'pagamento', 'holerite', 'adiantamento', 'decimo', 'ferias'] },
  { nome: 'Extra', icone: 'extra', chaves: ['extra', 'freela', 'freelance', 'cliente', 'servico', 'job', 'venda', 'vendi', 'bico', 'rendimento', 'reembolso'] },
  { nome: 'Outros', icone: 'outros', chaves: ['outros', 'outro'] },
];

// Gastos que se repetem todo mês (aparecem na previsão)
export const FIXAS_INICIAIS = [
  { id: 'luz', nome: 'Luz', apelidos: ['luz', 'energia', 'ceee', 'rge', 'equatorial'], dia: 8, varia: true, lembrar: { dia: 14, mesAnterior: true }, historico: {} },
  { id: 'agua', nome: 'Água', apelidos: ['agua', 'corsan', 'dmae', 'aegea', 'saneamento'], dia: 16, varia: true, lembrar: { dia: 9, mesAnterior: false }, historico: {} },
  { id: 'internet', nome: 'Internet', apelidos: ['internet', 'wifi', 'fibra'], dia: null, varia: false, historico: {} },
  { id: 'casa', nome: 'Casa', apelidos: ['aluguel', 'financiamento', 'prestacao da casa', 'parcela da casa'], dia: null, varia: false, historico: {} },
];

export function dadosNovos(hoje = dataLocal()) {
  return { versao: VERSAO, inicio: hoje, lancamentos: [], fixas: structuredClone(FIXAS_INICIAIS), combustivel: [], config: {}, processadas: [], avisos: {}, seq: 1, ultimaSync: null };
}

// Converte os dados da versão anterior (com cartões e saldos) para esta
const MAPA_ANTIGO = { Transporte: 'Carro', Moradia: 'Casa', Assinaturas: 'Casa', Contas: 'Casa', Educação: 'Outros', Pets: 'Outros', Freela: 'Extra', Vendas: 'Extra', Investimentos: 'Extra', 'Outras receitas': 'Outros' };
export function migrar(d) {
  if (d.versao === VERSAO) return d;
  const novo = dadosNovos(d.inicio);
  Object.assign(novo, { config: d.config || {}, processadas: d.processadas || [], seq: d.seq || 1, ultimaSync: d.ultimaSync || null, combustivel: d.combustivel || [] });
  if (d.fixas) {
    // junta fixos repetidos com o mesmo nome (ex.: "Casa" duas vezes)
    const porNome = new Map();
    for (const f0 of d.fixas) {
      const f = f0.id === 'casa' ? { ...f0, apelidos: FIXAS_INICIAIS[3].apelidos } : { ...f0 };
      const k = normalizarTexto(f.nome);
      const ja = porNome.get(k);
      if (!ja) { porNome.set(k, f); continue; }
      ja.historico = { ...(f.historico || {}), ...(ja.historico || {}) };
      ja.dia = ja.dia || f.dia;
      ja.apelidos = [...new Set([...(ja.apelidos || []), ...(f.apelidos || [])])];
      for (const l of d.lancamentos || []) if (l.fixa === f.id) l.fixa = ja.id;
    }
    novo.fixas = [...porNome.values()];
  }
  novo.lancamentos = (d.lancamentos || [])
    .filter((l) => l.tipo === 'despesa' || l.tipo === 'receita')
    .map((l) => ({ id: l.id, data: l.data, tipo: l.tipo === 'despesa' ? 'saida' : 'entrada', valor: l.valor, categoria: MAPA_ANTIGO[l.categoria] || l.categoria, descricao: l.descricao, autor: l.autor, nome: l.nome, msg: l.msg,
      ...(l.fixa ? { fixa: l.fixa, mesFixa: l.mesFixa || mesDe(l.data) } : {}),
      ...((d.combustivel || []).some((x) => x.lancamento === l.id) ? { combustivel: true, categoria: 'Carro' } : {}) }));
  return novo;
}

// ---------- datas e formatos ----------
const p2 = (n) => String(n).padStart(2, '0');
export function dataLocal(d = new Date()) {
  const f = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`;
}
export const hojeISO = () => dataLocal().slice(0, 10);
export const mesDe = (iso) => iso.slice(0, 7);
export function mesAnterior(mes) { const [a, m] = mes.split('-').map(Number); return m === 1 ? `${a - 1}-12` : `${a}-${p2(m - 1)}`; }
export function proximoMes(mes) { const [a, m] = mes.split('-').map(Number); return m === 12 ? `${a + 1}-01` : `${a}-${p2(m + 1)}`; }
export function diasNoMes(mes) { const [a, m] = mes.split('-').map(Number); return new Date(Date.UTC(a, m, 0)).getUTCDate(); }
export const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
export const nomeMes = (mes) => MESES[Number(mes.slice(5, 7)) - 1];
const fmt = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
export const dinheiro = (v) => fmt.format(Math.round((v || 0) * 100) / 100);
const r2 = (v) => Math.round(v * 100) / 100;
export function normalizarTexto(t) { return String(t || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''); }

// ---------- categorias ----------
export function categoriaDe(texto, tipo = 'saida') {
  const lista = tipo === 'entrada' ? CATEGORIAS_ENTRADA : CATEGORIAS_SAIDA;
  const palavras = normalizarTexto(texto).split(/[^a-z0-9]+/).filter(Boolean);
  for (const c of lista) if (c.chaves.some((k) => palavras.includes(k))) return c.nome;
  return 'Outros';
}
export function categoriaPorNome(nome, tipo) {
  const lista = tipo === 'entrada' ? CATEGORIAS_ENTRADA : CATEGORIAS_SAIDA;
  const n = normalizarTexto(nome);
  return lista.find((c) => normalizarTexto(c.nome) === n || c.chaves.includes(n))?.nome || null;
}

// ---------- gastos fixos ----------
export function acharFixa(dados, texto) {
  const palavras = normalizarTexto(texto).split(/[^a-z0-9]+/).filter(Boolean);
  const frase = palavras.join(' ');
  // pelo nome exato ("casa 1200") ou por um apelido ("aluguel", "energia")
  return (dados.fixas || []).find((f) => frase === normalizarTexto(f.nome) || f.apelidos.some((a) => (a.includes(' ') ? frase.includes(a) : palavras.includes(a)))) || null;
}
// Média dos últimos 6 meses (se varia) ou o último valor
export function estimativa(f) {
  const meses = Object.keys(f.historico || {}).sort();
  if (!meses.length) return null;
  if (!f.varia) return f.historico[meses.at(-1)];
  const ult = meses.slice(-6).map((m) => f.historico[m]);
  return r2(ult.reduce((s, v) => s + v, 0) / ult.length);
}
const pagamentoDaFixa = (dados, f, mes) => dados.lancamentos.find((l) => l.fixa === f.id && (l.mesFixa || mesDe(l.data)) === mes);

// Previsão dos fixos de um mês
export function fixosDoMes(dados, mes) {
  return (dados.fixas || [])
    .map((f) => {
      const pago = pagamentoDaFixa(dados, f, mes);
      const veio = f.previsto?.[mes];
      return { id: f.id, nome: f.nome, dia: f.dia, varia: f.varia, pago: !!pago, valor: pago ? pago.valor : veio ?? estimativa(f), estimado: !pago && veio == null, media: estimativa(f), meses: Object.keys(f.historico || {}).length };
    })
    .filter((x) => x.pago || x.valor != null || x.dia)
    .sort((a, b) => (a.dia || 99) - (b.dia || 99));
}

// ---------- combustível ----------
export function estatisticasCombustivel(dados) {
  const lista = [...(dados.combustivel || [])].sort((a, b) => a.km - b.km);
  const trechos = [];
  for (let i = 1; i < lista.length; i++) {
    const a = lista[i - 1], b = lista[i];
    const km = b.km - a.km;
    if (km <= 0 || km > 3000) continue; // km digitado errado
    trechos.push({ data: b.data, kmRodados: km, valor: b.valor, litros: b.litros, custoKm: r2(b.valor / km), kmPorLitro: b.litros ? Math.round((km / b.litros) * 10) / 10 : null });
  }
  const totKm = trechos.reduce((s, t) => s + t.kmRodados, 0);
  const totVal = trechos.reduce((s, t) => s + t.valor, 0);
  const comL = trechos.filter((t) => t.litros);
  const kmL = comL.reduce((s, t) => s + t.kmRodados, 0);
  const lit = comL.reduce((s, t) => s + t.litros, 0);
  return { abastecimentos: lista, trechos, ultimo: trechos.at(-1) || null, mediaCustoKm: totKm ? r2(totVal / totKm) : null, mediaKmL: lit ? Math.round((kmL / lit) * 10) / 10 : null, kmTotal: totKm };
}

// ---------- resumo do mês (painel e robô) ----------
export function resumoDoMes(dados, mes = mesDe(hojeISO())) {
  const doMes = dados.lancamentos.filter((l) => mesDe(l.data) === mes);
  const entradas = r2(doMes.filter((l) => l.tipo === 'entrada').reduce((s, l) => s + l.valor, 0));
  const saidas = r2(doMes.filter((l) => l.tipo === 'saida').reduce((s, l) => s + l.valor, 0));
  const cats = {};
  for (const l of doMes.filter((x) => x.tipo === 'saida')) cats[l.categoria] = r2((cats[l.categoria] || 0) + l.valor);
  const porCategoria = Object.entries(cats).map(([categoria, total]) => ({ categoria, total })).sort((a, b) => b.total - a.total);
  const fixos = fixosDoMes(dados, mes);
  const fixosPendentes = r2(fixos.filter((f) => !f.pago).reduce((s, f) => s + (f.valor || 0), 0));
  const fixosTotal = r2(fixos.reduce((s, f) => s + (f.valor || 0), 0));
  // dízimo: 10% de tudo o que entrou no mês
  const dizimoDevido = r2(entradas * DIZIMO);
  const dizimoEntregue = r2(doMes.filter((l) => l.tipo === 'saida' && l.categoria === 'Dízimo').reduce((s, l) => s + l.valor, 0));
  const dizimo = { devido: dizimoDevido, entregue: dizimoEntregue, falta: r2(Math.max(0, dizimoDevido - dizimoEntregue)) };
  const saidasPrevistas = r2(saidas + fixosPendentes + dizimo.falta); // o que já saiu + fixos e dízimo que faltam
  const porMes = {};
  for (const l of dados.lancamentos) {
    const m = mesDe(l.data);
    porMes[m] = porMes[m] || { mes: m, entradas: 0, saidas: 0 };
    porMes[m][l.tipo === 'entrada' ? 'entradas' : 'saidas'] += l.valor;
  }
  return {
    mes, entradas, saidas, saldo: r2(entradas - saidas), porCategoria, dizimo, fixos, fixosPendentes, fixosTotal, saidasPrevistas,
    saldoPrevisto: r2(entradas - saidasPrevistas),
    porMes: Object.values(porMes).sort((a, b) => a.mes.localeCompare(b.mes)),
    combustivel: estatisticasCombustivel(dados),
    combustivelMes: r2(doMes.filter((l) => l.combustivel).reduce((s, l) => s + l.valor, 0)),
    lancamentos: doMes,
  };
}

// ---------- aplicar o que veio do WhatsApp ----------
function mesParaFixa(dados, f, data) {
  // pagamento no fim do mês com o mês já pago = adiantou o do mês seguinte
  const mes = mesDe(data);
  if (pagamentoDaFixa(dados, f, mes) && Number(data.slice(8, 10)) >= 15 && !pagamentoDaFixa(dados, f, proximoMes(mes))) return proximoMes(mes);
  return mes;
}

export function aplicar(dados, item, meta) {
  const data = meta.data || dataLocal();
  const base = { data, autor: meta.autor || null, nome: meta.nome || null, msg: meta.msg || null };
  const novoId = () => dados.seq++;

  if (item.acao === 'lancamento') {
    const fixa = item.tipo === 'saida' ? acharFixa(dados, item.descricao) : null;
    const mesFixa = fixa ? mesParaFixa(dados, fixa, data) : null;
    let valor = item.valor;
    if (valor == null && fixa) valor = fixa.previsto?.[mesFixa] ?? estimativa(fixa);
    if (valor == null) return `❓ Faltou o valor de "${item.descricao}". Ex.: ${item.descricao.toLowerCase()} 187,40`;
    const l = { id: novoId(), ...base, tipo: item.tipo, valor, categoria: item.categoria, descricao: item.descricao };
    if (fixa) {
      Object.assign(l, { fixa: fixa.id, mesFixa });
      if (l.categoria === 'Outros') l.categoria = 'Casa';
      fixa.historico = fixa.historico || {};
      fixa.historico[mesFixa] = valor;
      if (fixa.previsto) delete fixa.previsto[mesFixa];
    }
    dados.lancamentos.push(l);
    let extra = '';
    if (l.tipo === 'entrada') extra = `
   🙏 Dízimo desta entrada: ${dinheiro(r2(valor * DIZIMO))}`;
    if (l.categoria === 'Dízimo') {
      const d = resumoDoMes(dados, mesDe(data)).dizimo;
      extra = d.falta > 0 ? `
   🙏 Deus abençoe! Falta ${dinheiro(d.falta)} para os 10% de ${nomeMes(mesDe(data))}` : `
   🙏 Dízimo de ${nomeMes(mesDe(data))} completo. Deus abençoe a sua fidelidade!`;
    }
    return `${l.tipo === 'entrada' ? '🟢 +' : '🔴 −'}${dinheiro(valor)} ${l.descricao}${l.categoria !== l.descricao ? ` · ${l.categoria}` : ""}${fixa ? ` · fixo de ${nomeMes(mesFixa)} ✓` : ''}${extra}`;
  }
  if (item.acao === 'abastecimento') {
    const l = { id: novoId(), ...base, tipo: 'saida', valor: item.valor, categoria: 'Carro', descricao: item.descricao || 'Combustível', combustivel: true };
    dados.lancamentos.push(l);
    const litros = item.litros ?? (item.preco ? r2(item.valor / item.preco) : null);
    dados.combustivel.push({ id: l.id, data, km: item.km, valor: item.valor, litros, lancamento: l.id });
    const c = estatisticasCombustivel(dados);
    let t = `⛽ −${dinheiro(item.valor)} ${l.descricao} · km ${item.km.toLocaleString('pt-BR')}`;
    if (c.ultimo?.data === data) t += `\n   ${c.ultimo.kmRodados} km desde o último tanque · ${dinheiro(c.ultimo.custoKm)}/km${c.ultimo.kmPorLitro ? ` · ${c.ultimo.kmPorLitro.toLocaleString('pt-BR')} km/l` : ''}`;
    if (c.mediaCustoKm) t += `\n   Média: ${dinheiro(c.mediaCustoKm)}/km${c.mediaKmL ? ` · ${c.mediaKmL.toLocaleString('pt-BR')} km/l` : ''}`;
    return t;
  }
  if (item.acao === 'valor_conta') {
    // "luz veio 187,40": a conta chegou mas ainda não foi paga (só ajusta a previsão)
    const f = acharFixa(dados, item.texto);
    if (!f) return `❓ "${item.texto}" não está nos fixos. Cadastre: fixo ${item.texto} ${item.valor} dia 10`;
    const mes = mesParaFixa(dados, f, data);
    f.previsto = f.previsto || {};
    f.previsto[mes] = item.valor;
    const media = estimativa(f);
    return `📨 ${f.nome} de ${nomeMes(mes)}: veio ${dinheiro(item.valor)}${media ? ` (média ${dinheiro(media)})` : ''}${f.dia ? ` · vence dia ${f.dia}` : ''}`;
  }
  if (item.acao === 'fixa') {
    let f = acharFixa(dados, item.descricao);
    if (!f) {
      f = { id: normalizarTexto(item.descricao).replace(/[^a-z0-9]+/g, '-'), nome: item.descricao, apelidos: [normalizarTexto(item.descricao)], dia: null, varia: false, historico: {} };
      dados.fixas.push(f);
    }
    if (item.dia) f.dia = item.dia;
    if (item.varia != null) f.varia = item.varia;
    if (item.valor) {
      f.historico = f.historico || {};
      if (!f.varia || !Object.keys(f.historico).length) f.historico[mesAnterior(mesDe(data))] = item.valor; // referência para a previsão
    }
    return `📌 Fixo: ${f.nome}${item.valor ? ` ${dinheiro(item.valor)}` : ''}${f.dia ? ` · dia ${f.dia}` : ''}${f.varia ? ' (varia: uso a média)' : ''}`;
  }
  if (item.acao === 'remover_fixa') {
    const f = acharFixa(dados, item.texto);
    if (!f) return `❓ Não achei o fixo "${item.texto}"`;
    dados.fixas = dados.fixas.filter((x) => x !== f);
    return `🗑️ ${f.nome} saiu dos fixos`;
  }
  if (item.acao === 'apagar') {
    for (let i = dados.lancamentos.length - 1; i >= 0; i--) {
      const l = dados.lancamentos[i];
      if (meta.autor && l.autor !== meta.autor) continue;
      dados.lancamentos.splice(i, 1);
      dados.combustivel = dados.combustivel.filter((c) => c.lancamento !== l.id);
      if (l.fixa) { const f = dados.fixas.find((x) => x.id === l.fixa); if (f?.historico) delete f.historico[l.mesFixa]; }
      return `🗑️ Apaguei: ${l.descricao} (${dinheiro(l.valor)})`;
    }
    return '🗑️ Não achei lançamento seu para apagar';
  }
  return null;
}

// ---------- lembretes dos fixos (cada aviso no máximo 1 vez por dia) ----------
export function rotina(dados, hoje = hojeISO()) {
  dados.avisos = dados.avisos || {};
  const mes = mesDe(hoje);
  const avisos = [];
  const avisar = (chave, texto) => { if (dados.avisos[chave] === hoje) return; dados.avisos[chave] = hoje; avisos.push(texto); };
  const dia = Number(hoje.slice(8, 10));
  if (dia >= 25) {
    const d = resumoDoMes(dados, mes).dizimo;
    if (d.falta > 0 && !dados.avisos[`dizimo-${mes}`]) avisar(`dizimo-${mes}`, `🙏 Lembrete com carinho: o dízimo de ${nomeMes(mes)} é ${dinheiro(d.devido)} (10% das entradas) e falta ${dinheiro(d.falta)}. Quando entregar, mande: *dízimo 0,00*`);
  }
  for (const f of dados.fixas || []) {
    for (const m of [mes, proximoMes(mes)]) {
      if (pagamentoDaFixa(dados, f, m)) continue;
      const esperado = f.previsto?.[m] ?? estimativa(f);
      const venc = f.dia ? `${m}-${p2(Math.min(f.dia, diasNoMes(m)))}` : null;
      if (f.varia && f.lembrar && f.previsto?.[m] == null) {
        const desde = `${f.lembrar.mesAnterior ? mesAnterior(m) : m}-${p2(f.lembrar.dia)}`;
        if (hoje >= desde && (!venc || hoje <= venc)) avisar(`chegou-${f.id}-${m}`, `📨 A conta de ${f.nome.toLowerCase()} de ${nomeMes(m)} já deve ter chegado${esperado ? ` (média ${dinheiro(esperado)})` : ''}. Mande: *${f.nome.toLowerCase()} veio 0,00*`);
      }
      if (venc) {
        const falta = Math.round((new Date(venc + 'T12:00:00Z') - new Date(hoje + 'T12:00:00Z')) / 86400000);
        if (falta === 0 || falta === 1) avisar(`vence-${f.id}-${m}`, `⏰ ${f.nome} vence ${falta ? 'amanhã' : 'hoje'}${esperado ? ` (~${dinheiro(esperado)})` : ''}. Quando pagar, mande: *${f.nome.toLowerCase()} 0,00*`);
      }
    }
  }
  return avisos;
}
