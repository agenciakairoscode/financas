// Entende as mensagens do grupo. Uma mensagem pode ter várias linhas:
// cada linha vira um item. Exemplos:
//   mercado 150                      gasto na conta Banrisul
//   xis 45 no crédito                gasto no cartão de crédito
//   farmácia 80 pra 30               BanriCompras (sai da conta em 30 dias)
//   rancho 210 alimentação           BanriAlimentação
//   padaria 12 pix                   Mercado Pago
//   +3000 salário                    entrada na conta
//   a pagar                          (primeira linha) as linhas seguintes são contas do mês
//   luz 180 dia 10
//   paguei luz                       marca a conta "luz" como paga
//   paguei fatura 900                paga a fatura do crédito com a conta
//   transferi 500 do pix pra conta   transferência
//   ajustar conta -1500              acerta um saldo com o que o banco mostra
import { categoriaDe, normalizarTexto as normalizar, MESES, CATEGORIAS } from '../docs/financas.js';

export { normalizar };

// Converte "1.250,50", "1250.5", "45,9", "3k" em número
export function lerValor(bruto) {
  let s = bruto.trim().toLowerCase().replace(/^r\$\s*/, '');
  let mult = 1;
  if (/k$/.test(s)) { mult = 1000; s = s.slice(0, -1); }
  s = s.trim();
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (s.includes(',')) {
    s = s.replace(',', '.');
  } else if (/^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.replace(/\./g, '');
  }
  const n = Number(s) * mult;
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

// Como cada conta é chamada nas mensagens (texto já sem acento).
// A ordem importa: o primeiro que bater vence.
const APELIDOS = [
  ['banricompras', /\b(no |na |pelo |pela )?(banri ?compras?|pre ?datado|pra 30( dias)?|para 30( dias)?|30 dias)\b/],
  ['alimentacao', /\b(no |na |pelo |pela )?(banri ?alimentacao|vale alimentacao|vale refeicao|cartao alimentacao|no alimentacao|na alimentacao|alimentacao|no vale|vale|va)\b/],
  ['credito', /\b(no |na |pelo |pela )?(credito|cartao de credito|cartao|parcelado)\b/],
  ['mercadopago', /\b(no |na |pelo |pela |do |da |pro |pra |para )?(mercado ?pago|mp|pix)\b/],
  ['conta', /\b(no |na |pelo |pela |do |da |pra |para )?(debito|conta corrente|na conta|da conta|pra conta|para conta|conta|banrisul|cheque especial)\b/],
];
export const NOMES_CONTA = { conta: 'conta', credito: 'credito', banricompras: 'banricompras', alimentacao: 'alimentacao', mercadopago: 'mercadopago' };

// Acha a conta citada e devolve o texto sem o apelido
function tirarConta(norm, permitirConta = true) {
  for (const [id, re] of APELIDOS) {
    if (id === 'conta' && !permitirConta) continue;
    const m = norm.match(re);
    if (m) return { conta: id, resto: (norm.slice(0, m.index) + ' ' + norm.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() };
  }
  return { conta: null, resto: norm };
}

function contaPorNome(trecho) {
  for (const [id, re] of APELIDOS) if (re.test(trecho)) return id;
  return null;
}

const RE_VALOR = /(^|[\s(])([+-])?\s*(?:r\$\s*)?(\d[\d.,]*k?)(?=$|[\s)])/i;
const RUIDO = new Set(['gastei', 'paguei', 'comprei', 'recebi', 'ganhei', 'entrou', 'no', 'na', 'nos', 'nas', 'de', 'do', 'da', 'dos', 'das', 'em', 'com', 'pra', 'para', 'pro', 'o', 'a', 'os', 'as', 'um', 'uma', 'reais', 'real', 'r$', 'rs', 'gasto', 'despesa', 'receita', 'entrada', 'saida', 'caiu', 'pelo', 'pela']);
const PALAVRAS_RECEITA = ['recebi', 'receita', 'entrou', 'ganhei', 'entrada', 'salario', 'vendi', 'venda', 'rendimento', 'dividendo', 'caiu', 'deposito', 'reembolso', 'estorno'];

function limparDescricao(textoOriginal, normSemExtras) {
  // usa as palavras do original (com acento) que sobraram no texto normalizado
  const sobrou = new Set(normSemExtras.split(/\s+/));
  const palavras = textoOriginal.split(/\s+/).filter((w) => {
    const n = normalizar(w).replace(/[^a-z0-9]/g, '');
    return n && sobrou.has(n) && !RUIDO.has(n) && !/^[+-]?\d/.test(w);
  });
  const s = palavras.join(' ').replace(/[#]/g, '').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

function extrairValor(norm) {
  const m = norm.match(RE_VALOR);
  if (!m) return null;
  const valor = lerValor(m[3]);
  if (!(valor > 0)) return null;
  return { valor, sinal: m[2] || null, resto: (norm.slice(0, m.index) + ' ' + norm.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() };
}

function lerMes(norm) {
  const i = MESES.findIndex((m) => new RegExp(`\\b${normalizar(m)}\\b`).test(norm));
  return i >= 0 ? i + 1 : null;
}

// mesRef: "2026-12" da mensagem, para converter "janeiro" no ano certo
function mesAPartirDoNome(numMes, mesRef) {
  const [a, m] = mesRef.split('-').map(Number);
  const ano = numMes < m - 6 ? a + 1 : a; // dezembro -> janeiro = ano seguinte
  return `${ano}-${String(numMes).padStart(2, '0')}`;
}

const CABECALHO_APAGAR = /^(contas? (a|pra|para) pagar|a pagar|pagar|contas do mes)\b(.*)$/;
const CABECALHO_FIXAS = /^(fixos|fixas|gastos fixos|contas fixas)\s*$/;

// Interpreta uma mensagem inteira. Devolve uma lista de itens.
export function interpretarMensagem(texto, mesRef) {
  const linhas = String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!linhas.length) return [];
  const itens = [];
  let modoApagar = null; // { mes }

  const limpa0 = linhas[0].replace(/[:*_]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (CABECALHO_FIXAS.test(normalizar(limpa0)) && linhas.length > 1) {
    return linhas.slice(1).map((l) => interpretarFixa(l)).filter(Boolean);
  }
  const cab = normalizar(limpa0).match(CABECALHO_APAGAR);
  if (cab) {
    const numMes = lerMes(cab[3] || '');
    modoApagar = { mes: numMes ? mesAPartirDoNome(numMes, mesRef) : null };
    // "a pagar luz 180 dia 10" numa linha só: tira só as palavras do cabeçalho
    const palavrasOriginais = limpa0.split(' ').slice(cab[1].split(' ').length);
    if (numMes) {
      const i = palavrasOriginais.findIndex((w) => normalizar(w) === normalizar(MESES[numMes - 1]));
      if (i >= 0) palavrasOriginais.splice(i, 1);
    }
    linhas[0] = palavrasOriginais.join(' ').replace(/^(de|do|da)\s+/i, '').trim();
    if (linhas.length === 1 && !/\d/.test(linhas[0])) return [{ acao: 'comando', comando: 'pendentes' }];
  }

  for (const linha of linhas) {
    if (!linha) continue;
    const item = modoApagar ? interpretarContaAPagar(linha, modoApagar.mes) : interpretarLinha(linha);
    if (item) itens.push(item);
  }
  return itens;
}

export function interpretarContaAPagar(linha, mes) {
  let norm = normalizar(linha).replace(/^[-•*\d]+[.)]\s+/, '').replace(/[*_]/g, ' ').trim();
  let dia = null;
  const md = norm.match(/\b(?:dia|vence|venc|vencimento|todo dia)\s*(\d{1,2})\b/) || norm.match(/\b(\d{1,2})\/(\d{1,2})\b/);
  if (md) { dia = Number(md[1]); norm = norm.replace(md[0], ' ').replace(/\s+/g, ' ').trim(); }
  const fatura = /\b(fatura|cartao de credito)\b/.test(norm);
  let conta = null;
  if (!fatura) { const t = tirarConta(norm, false); conta = t.conta; if (conta) norm = t.resto; }
  const v = extrairValor(norm);
  if (!v) return null;
  const descricao = limparDescricao(linha, v.resto) || (fatura ? 'Fatura do cartão' : 'Conta');
  return { acao: 'conta_a_pagar', descricao, valor: v.valor, dia: dia && dia <= 31 ? dia : null, conta, fatura, mes };
}

export function interpretarFixa(linha) {
  let norm = normalizar(linha).replace(/^(fixa|fixo)\s+/, '').replace(/^[-•*\d]+[.)]\s+/, '').replace(/[*_]/g, ' ').trim();
  let dia = null;
  const md = norm.match(/\b(?:dia|vence|venc|vencimento|todo dia)\s*(\d{1,2})\b/);
  if (md) { dia = Number(md[1]); norm = norm.replace(md[0], ' ').replace(/\s+/g, ' ').trim(); }
  const varia = /\b(varia|variavel)\b/.test(norm) ? true : null;
  norm = norm.replace(/\b(varia|variavel|todo mes|mensal)\b/g, ' ').replace(/\s+/g, ' ').trim();
  const t = tirarConta(norm, false);
  const v = extrairValor(t.resto);
  const descricao = limparDescricao(linha, v ? v.resto : t.resto);
  if (!descricao) return null;
  return { acao: 'fixa', descricao, valor: v?.valor ?? null, dia: dia && dia <= 31 ? dia : null, varia, conta: t.conta };
}

const RE_COMBUSTIVEL = /\b(abasteci|abastecimento|abastecer|enchi|tanque|gasolina|etanol|alcool|diesel|combustivel|posto|gnv)\b/;

export function interpretarAbastecimento(textoOriginal) {
  let norm = normalizar(textoOriginal);
  if (!RE_COMBUSTIVEL.test(norm)) return null;
  let litros = null, preco = null;
  const ml = norm.match(/\b(\d+(?:[.,]\d+)?)\s*(l|lt|lts|litros?)\b/);
  if (ml) { litros = lerValor(ml[1]); norm = norm.replace(ml[0], ' '); }
  // "250 km 45320" é ambíguo: a quilometragem do painel é o número maior
  const candidatos = [norm.match(/\b(\d[\d.]*)\s*km\b/), norm.match(/\bkm\s*:?\s*(\d[\d.]*)\b/)].filter(Boolean);
  if (!candidatos.length) return null;
  const mk = candidatos.sort((a, b) => Number(b[1].replace(/\./g, '')) - Number(a[1].replace(/\./g, '')))[0];
  const km = Number(mk[1].replace(/\./g, ''));
  norm = norm.replace(mk[0], ' ');
  const mp = norm.match(/(?:\ba\s+|\blitro\s+(?:a\s+)?|\bpreco\s+)r?\$?\s*(\d+[.,]\d{2,3})\b/) || norm.match(/\b(\d+[.,]\d{2,3})\s*(?:\/|o|por)\s*(?:l|litro)\b/);
  if (mp) { preco = lerValor(mp[1]); norm = norm.replace(mp[0], ' '); }
  const t = tirarConta(norm.replace(/\s+/g, ' ').trim());
  const v = extrairValor(t.resto);
  if (!v || !km) return null;
  const tipoComb = (norm.match(/\b(gasolina|etanol|alcool|diesel|gnv)\b/) || [])[1];
  const descricao = tipoComb ? tipoComb[0].toUpperCase() + tipoComb.slice(1) : 'Combustível';
  return { acao: 'abastecimento', valor: v.valor, km, litros, preco, conta: t.conta || 'conta', descricao };
}

export function interpretarLinha(textoOriginal) {
  const texto = textoOriginal.trim();
  let norm = normalizar(texto);
  const cmd = norm.replace(/^[!/#]/, '').replace(/[?.!]+$/, '').trim();

  // ---- comandos ----
  if (/^(ajuda|help|comandos|como usa)$/.test(cmd)) return { acao: 'comando', comando: 'ajuda' };
  if (/^(saldo|saldos|resumo|total|como estamos|situacao)( do mes)?$/.test(cmd)) return { acao: 'comando', comando: 'resumo' };
  if (/^(extrato|ultimos|lista)$/.test(cmd)) return { acao: 'comando', comando: 'extrato' };
  if (/^(categorias|por categoria|gastos)$/.test(cmd)) return { acao: 'comando', comando: 'categorias' };
  if (/^(cartoes|limites|contas)$/.test(cmd)) return { acao: 'comando', comando: 'resumo' };
  if (/^(pendentes|falta pagar|o que falta|a pagar|contas a pagar)$/.test(cmd)) return { acao: 'comando', comando: 'pendentes' };
  if (/^(apagar|desfazer|cancelar|apaga|excluir)( ultimo| ultima)?$/.test(cmd)) return { acao: 'apagar' };
  if (/^(ativar|ativar grupo)$/.test(cmd)) return { acao: 'comando', comando: 'ativar' };
  if (/^(painel|link|site)$/.test(cmd)) return { acao: 'comando', comando: 'painel' };

  // ---- ajuste de saldo: "ajustar conta -1500" / "saldo pix 800" / "credito usado 900"
  const aj = cmd.match(/^(?:ajustar|ajuste|acertar|corrigir|saldo|usado)\s+(.+?)\s+(?:para |pra |em |usado |=\s*)?(-?\s*(?:r\$\s*)?\d[\d.,]*k?)$/);
  if (aj) {
    const conta = contaPorNome(aj[1]);
    if (conta) {
      const neg = /^-/.test(aj[2].trim());
      const valor = lerValor(aj[2].replace(/^-\s*/, ''));
      if (Number.isFinite(valor)) return { acao: 'ajuste', conta, valor: neg ? -valor : valor };
    }
  }

  // ---- transferência: "transferi 500 do pix pra conta"
  if (/^(transferi|transferencia|passei|mandei|movi)\b/.test(cmd)) {
    const v = extrairValor(norm);
    if (v) {
      const de = norm.match(/\b(?:do|da|de)\s+([a-z ]+?)(?=\s+(?:pra|para|pro)\b|$)/);
      const para = norm.match(/\b(?:pra|para|pro)\s+([a-z ]+)$/);
      const contaDe = de ? contaPorNome(de[0]) : null;
      const contaPara = para ? contaPorNome(para[0]) : null;
      if (contaPara || contaDe) {
        return { acao: 'transferencia', valor: v.valor, conta: contaDe || 'conta', para: contaPara || 'conta' };
      }
    }
  }

  // ---- pagamento de conta da lista: "paguei luz" / "paguei fatura 900"
  if (/^(paguei|pago|pagamento|quitei)\b/.test(cmd)) {
    let resto = cmd.replace(/^(paguei|pago|pagamento|quitei)\b/, '').trim();
    const fatura = /\b(fatura|cartao de credito)\b/.test(resto);
    let conta = null;
    if (!fatura) { const t = tirarConta(resto); conta = t.conta; resto = t.resto; }
    else { const t = tirarConta(resto.replace(/\b(fatura|do cartao|cartao de credito|credito|cartao)\b/g, ' '), true); conta = t.conta === 'credito' ? null : t.conta; resto = t.resto; }
    const v = extrairValor(resto);
    const descr = (v ? v.resto : resto).replace(/\b(a|o|da|do|de|conta)\b/g, ' ').replace(/\s+/g, ' ').trim();
    return { acao: 'pagamento', texto: fatura ? `fatura ${descr}`.trim() : descr, valor: v?.valor ?? null, conta, fatura };
  }

  // ---- abastecimento com quilometragem: "gasolina 250 km 45320"
  const ab = interpretarAbastecimento(texto);
  if (ab) return ab;

  // ---- fixa: "fixa internet 120 dia 10"
  if (/^(fixa|fixo)\s+\S/.test(cmd)) return interpretarFixa(texto);

  // ---- valor real de uma conta: "luz veio 187,40" / "chegou a água 95"
  const vc = cmd.match(/^(?:a |o )?(?:conta (?:de |da |do )?)?(.+?)\s+(?:veio|chegou|deu|ficou|vai ser|vai vir|e de)\s+(?:em |de )?(?:r\$\s*)?(\d[\d.,]*)$/)
    || cmd.match(/^(?:chegou|veio)\s+(?:a |o )?(?:conta (?:de |da |do )?)?(.+?)\s+(?:de |em )?(?:r\$\s*)?(\d[\d.,]*)$/);
  if (vc) {
    const valor = lerValor(vc[2]);
    if (valor > 0) return { acao: 'valor_conta', texto: vc[1].trim(), valor };
  }

  // ---- lançamento comum ----
  // números de conversa ("chego às 18", "daqui 20 min", "3 dias") não são dinheiro
  const { conta, resto } = tirarConta(norm);
  if (/\b(as|ate|daqui|uns|umas)\s+\d/.test(resto) || /\d\s*(h|hs|hrs|horas?|min|minutos?|km|anos?|dias?|meses|semanas?|pessoas?|vezes)\b/.test(resto)) return null;
  const v = extrairValor(resto);
  if (!v) return null;
  const hashtag = (texto.match(/#([\p{L}\d_]+)/u) || [])[1] || null;
  let semValor = v.resto.replace(/#[a-z0-9_]+/g, ' ').trim();
  const descricao = limparDescricao(texto, semValor);
  if (!descricao && !hashtag) return null; // número solto

  let tipo = 'despesa';
  if (v.sinal === '+') tipo = 'receita';
  else if (v.sinal !== '-' && PALAVRAS_RECEITA.some((p) => new RegExp(`\\b${p}\\b`).test(norm))) tipo = 'receita';

  let categoria;
  if (hashtag) {
    const h = normalizar(hashtag);
    categoria = Object.keys(CATEGORIAS).find((c) => normalizar(c) === h) || hashtag[0].toUpperCase() + hashtag.slice(1);
  } else {
    categoria = categoriaDe(semValor, tipo);
    // se não achou categoria de receita mas a palavra é de receita, tudo bem
    if (tipo === 'despesa' && categoria === 'Outros') {
      const comoReceita = categoriaDe(semValor, 'receita');
      if (comoReceita !== 'Outras receitas' && v.sinal !== '-') { tipo = 'receita'; categoria = comoReceita; }
    }
  }
  // BanriAlimentação sem categoria clara = Mercado
  if (conta === 'alimentacao' && categoria === 'Outros') categoria = 'Mercado';

  return { acao: 'lancamento', tipo, valor: v.valor, categoria, descricao: descricao || categoria, conta: conta || 'conta' };
}
