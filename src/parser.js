// Entende as mensagens do grupo. Uma mensagem pode ter várias linhas: cada linha é um item.
//   mercado 150                   saída, categoria Mercado
//   pizza 80 #alimentação         saída, categoria escolhida pela #
//   +3000 salário                 entrada
//   gasolina 250 km 45320         combustível (tanque cheio + km do painel)
//   luz 187,40                    paga o fixo "luz" do mês
//   luz veio 187,40               a conta chegou (só atualiza a previsão)
//   fixo internet 120 dia 10      cadastra um gasto fixo
import { categoriaDe, categoriaPorNome, normalizarTexto as normalizar } from '../docs/financas.js';

export { normalizar };

// "1.250,50", "1250.5", "45,9", "3k" -> número
export function lerValor(bruto) {
  let s = bruto.trim().toLowerCase().replace(/^r\$\s*/, '');
  let mult = 1;
  if (/k$/.test(s)) { mult = 1000; s = s.slice(0, -1); }
  s = s.trim();
  if (s.includes(',') && s.includes('.')) {
    if (s.lastIndexOf(',') > s.lastIndexOf('.')) s = s.replace(/\./g, '').replace(',', '.');
    else s = s.replace(/,/g, '');
  } else if (s.includes(',')) s = s.replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s) * mult;
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : NaN;
}

// formas de pagamento não importam aqui: só saem da descrição
const PAGAMENTO = /\b(no |na |pelo |pela |do |da )?(cartao de credito|credito|cartao|debito|pix|banri ?compras?|pra 30( dias)?|pre ?datado|mercado ?pago|vale alimentacao|vale refeicao|vale|dinheiro|parcelado)\b/g;
const RE_VALOR = /(^|[\s(])([+-])?\s*(?:r\$\s*)?(\d[\d.,]*k?)(?=$|[\s)])/i;
const RUIDO = new Set(['gastei', 'paguei', 'comprei', 'recebi', 'ganhei', 'entrou', 'caiu', 'no', 'na', 'nos', 'nas', 'de', 'do', 'da', 'dos', 'das', 'em', 'com', 'pra', 'para', 'pro', 'o', 'a', 'os', 'as', 'um', 'uma', 'reais', 'real', 'r$', 'rs', 'gasto', 'saida', 'entrada', 'pelo', 'pela', 'conta']);
const PALAVRAS_ENTRADA = ['recebi', 'entrou', 'ganhei', 'entrada', 'salario', 'caiu', 'reembolso'];

function extrairValor(norm) {
  const m = norm.match(RE_VALOR);
  if (!m) return null;
  const valor = lerValor(m[3]);
  if (!(valor > 0)) return null;
  return { valor, sinal: m[2] || null, resto: (norm.slice(0, m.index) + ' ' + norm.slice(m.index + m[0].length)).replace(/\s+/g, ' ').trim() };
}

// descrição com as palavras originais (com acento) que sobraram
function descricaoDe(original, sobrouNorm) {
  const sobrou = new Set(sobrouNorm.split(/\s+/));
  const s = original.split(/\s+/).filter((w) => {
    const n = normalizar(w).replace(/[^a-z0-9]/g, '');
    return n && sobrou.has(n) && !RUIDO.has(n) && !/^[+-]?\d/.test(w) && !w.startsWith('#');
  }).join(' ').trim();
  return s ? s[0].toUpperCase() + s.slice(1) : '';
}

const CABECALHO_FIXOS = /^(fixos|fixas|gastos fixos|contas fixas|a pagar|contas a pagar)\s*:?\s*$/;

export function interpretarMensagem(texto) {
  const linhas = String(texto || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (!linhas.length) return [];
  if (CABECALHO_FIXOS.test(normalizar(linhas[0]).replace(/[*_]/g, '').trim())) {
    if (linhas.length === 1) return [{ acao: 'comando', comando: 'fixos' }];
    return linhas.slice(1).map((l) => interpretarFixa(l)).filter(Boolean);
  }
  return linhas.map((l) => interpretarLinha(l)).filter(Boolean);
}

export function interpretarFixa(linha) {
  let norm = normalizar(linha).replace(/^(fixa|fixo)\s+/, '').replace(/^[-•*\d]+[.)]\s+/, '').replace(/[*_]/g, ' ').trim();
  let dia = null;
  const md = norm.match(/\b(?:dia|vence|venc|vencimento|todo dia)\s*(\d{1,2})\b/);
  if (md) { dia = Number(md[1]); norm = norm.replace(md[0], ' '); }
  const varia = /\b(varia|variavel)\b/.test(norm) ? true : null;
  norm = norm.replace(/\b(varia|variavel|todo mes|mensal)\b/g, ' ').replace(PAGAMENTO, ' ').replace(/\s+/g, ' ').trim();
  const v = extrairValor(norm);
  const descricao = descricaoDe(linha.replace(/^(fixa|fixo)\s+/i, ''), v ? v.resto : norm);
  if (!descricao) return null;
  return { acao: 'fixa', descricao, valor: v?.valor ?? null, dia: dia && dia <= 31 ? dia : null, varia };
}

const RE_COMBUSTIVEL = /\b(abasteci|abastecimento|enchi|tanque|gasolina|etanol|alcool|diesel|combustivel|posto|gnv)\b/;

export function interpretarAbastecimento(original) {
  let norm = normalizar(original).replace(/#[a-z0-9_]+/g, ' ');
  if (!RE_COMBUSTIVEL.test(norm) && !/\bkm\b/.test(norm)) return null;
  let litros = null, preco = null;
  const ml = norm.match(/\b(\d+(?:[.,]\d+)?)\s*(l|lt|lts|litros?)\b/);
  if (ml) { litros = lerValor(ml[1]); norm = norm.replace(ml[0], ' '); }
  // "250 km 45320" é ambíguo: a quilometragem do painel é o número maior
  const cand = [norm.match(/\b(\d[\d.]*)\s*km\b/), norm.match(/\bkm\s*:?\s*(\d[\d.]*)\b/)].filter(Boolean);
  if (!cand.length) return null;
  const mk = cand.sort((a, b) => Number(b[1].replace(/\./g, '')) - Number(a[1].replace(/\./g, '')))[0];
  const km = Number(mk[1].replace(/\./g, ''));
  norm = norm.replace(mk[0], ' ');
  const mp = norm.match(/(?:\ba\s+|\blitro\s+(?:a\s+)?|\bpreco\s+)r?\$?\s*(\d+[.,]\d{2,3})\b/) || norm.match(/\b(\d+[.,]\d{2,3})\s*(?:\/|o|por)\s*(?:l|litro)\b/);
  if (mp) { preco = lerValor(mp[1]); norm = norm.replace(mp[0], ' '); }
  const v = extrairValor(norm.replace(PAGAMENTO, ' ').replace(/\s+/g, ' ').trim());
  if (!v || !km || km < 100) return null;
  const tipo = (norm.match(/\b(gasolina|etanol|alcool|diesel|gnv)\b/) || [])[1];
  return { acao: 'abastecimento', valor: v.valor, km, litros, preco, descricao: tipo ? tipo[0].toUpperCase() + tipo.slice(1) : 'Combustível' };
}

export function interpretarLinha(original) {
  const texto = original.trim();
  const norm = normalizar(texto);
  const cmd = norm.replace(/^[!/#]/, '').replace(/[?.!]+$/, '').trim();

  // ---- comandos ----
  if (/^(ajuda|help|comandos|como usa|como funciona|menu|novo|novo lancamento|lancar|opcoes|instrucoes|robo|robozinho|(oi|ola|ei) robo(zinho)?)$/.test(cmd)) return { acao: 'comando', comando: 'ajuda' };
  if (/^(saldo|resumo|total|como estamos|mes|resumo do mes)$/.test(cmd)) return { acao: 'comando', comando: 'resumo' };
  if (/^(extrato|ultimos|lista)$/.test(cmd)) return { acao: 'comando', comando: 'extrato' };
  if (/^(fixos|fixas|previsao|gastos fixos|pendentes|falta pagar)$/.test(cmd)) return { acao: 'comando', comando: 'fixos' };
  if (/^(apagar|desfazer|cancelar|apaga|excluir)( ultimo| ultima)?$/.test(cmd)) return { acao: 'apagar' };
  if (/^(painel|link|site|app)$/.test(cmd)) return { acao: 'comando', comando: 'painel' };
  if (/^(ativar|ativar grupo)$/.test(cmd)) return null;

  // ---- fixos ----
  const tira = cmd.match(/^(?:tirar|remover|apagar|excluir) (?:o )?fix[oa] (.+)$/);
  if (tira) return { acao: 'remover_fixa', texto: tira[1] };
  if (/^(fixa|fixo)\s+\S/.test(cmd)) return interpretarFixa(texto);

  // ---- "luz veio 187,40" ----
  const vc = cmd.match(/^(?:a |o )?(?:conta (?:de |da |do )?)?(.+?)\s+(?:veio|chegou|deu|ficou|vai ser|vai vir)\s+(?:em |de )?(?:r\$\s*)?(\d[\d.,]*)$/)
    || cmd.match(/^(?:chegou|veio)\s+(?:a |o )?(?:conta (?:de |da |do )?)?(.+?)\s+(?:de |em )?(?:r\$\s*)?(\d[\d.,]*)$/);
  if (vc && lerValor(vc[2]) > 0) return { acao: 'valor_conta', texto: vc[1].trim(), valor: lerValor(vc[2]) };

  // ---- combustível com km ----
  const ab = interpretarAbastecimento(texto);
  if (ab) return ab;

  // ---- lançamento ----
  const semPag = norm.replace(PAGAMENTO, ' ').replace(/\s+/g, ' ').trim();
  // números de conversa ("chego às 18", "20 min") não são dinheiro
  if (/\b(as|ate|daqui|uns|umas)\s+\d/.test(semPag) || /\d\s*(h|hs|hrs|horas?|min|minutos?|km|anos?|dias?|meses|semanas?|pessoas?|vezes)\b/.test(semPag)) return null;
  const hashtag = (texto.match(/#([\p{L}\d_]+)/u) || [])[1] || null;
  const v = extrairValor(semPag.replace(/#[a-z0-9_]+/g, ' '));
  const paguei = /^(paguei|pago|quitei)\b/.test(cmd);
  if (!v && !paguei) return null;
  const resto = v ? v.resto : semPag;
  const descricao = descricaoDe(texto, resto.replace(/#[a-z0-9_]+/g, ' '));
  if (!descricao && !hashtag) return null;

  let tipo = 'saida';
  if (v?.sinal === '+') tipo = 'entrada';
  else if (v?.sinal !== '-' && !paguei && PALAVRAS_ENTRADA.some((p) => new RegExp(`\\b${p}\\b`).test(norm))) tipo = 'entrada';

  let categoria = null;
  if (hashtag) {
    categoria = categoriaPorNome(hashtag, tipo);
    if (!categoria && tipo === 'saida' && categoriaPorNome(hashtag, 'entrada') && !paguei) { tipo = 'entrada'; categoria = categoriaPorNome(hashtag, 'entrada'); }
  }
  if (!categoria) categoria = categoriaDe(resto, tipo);
  if (categoria === 'Outros' && tipo === 'saida' && v?.sinal !== '-' && !paguei && !hashtag) {
    // "freela 500" sem + : se a palavra é de entrada, é entrada
    const comoEntrada = categoriaDe(resto, 'entrada');
    if (comoEntrada !== 'Outros') { tipo = 'entrada'; categoria = comoEntrada; }
  }
  return { acao: 'lancamento', tipo, valor: v?.valor ?? null, categoria, descricao: descricao || categoria };
}
