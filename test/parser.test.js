import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarLinha, interpretarMensagem, lerValor } from '../src/parser.js';

const L = (t) => interpretarLinha(t);
const confere = (r, esperado, txt) => { for (const [k, v] of Object.entries(esperado)) assert.equal(r?.[k], v, `${k} em "${txt}"`); };

const casos = [
  ['mercado 150', { acao: 'lancamento', tipo: 'despesa', valor: 150, categoria: 'Mercado', conta: 'conta' }],
  ['gastei 45,90 no uber', { tipo: 'despesa', valor: 45.9, categoria: 'Transporte', descricao: 'Uber', conta: 'conta' }],
  ['xis 45 no crédito', { tipo: 'despesa', valor: 45, categoria: 'Alimentação', conta: 'credito', descricao: 'Xis' }],
  ['farmácia 80 pra 30', { valor: 80, categoria: 'Saúde', conta: 'banricompras', descricao: 'Farmácia' }],
  ['pra 30 farmácia 80', { valor: 80, conta: 'banricompras' }],
  ['roupa 120 pra 30 dias', { valor: 120, conta: 'banricompras', categoria: 'Compras' }],
  ['tênis 300 banricompras', { valor: 300, conta: 'banricompras' }],
  ['rancho 210 alimentação', { valor: 210, conta: 'alimentacao', categoria: 'Mercado' }],
  ['padaria 12 pix', { valor: 12, conta: 'mercadopago', categoria: 'Mercado' }],
  ['mercado 80 no mercado pago', { valor: 80, conta: 'mercadopago', categoria: 'Mercado' }],
  ['+3000 salário', { tipo: 'receita', valor: 3000, categoria: 'Salário', conta: 'conta' }],
  ['recebi 500 do freela no pix', { tipo: 'receita', valor: 500, conta: 'mercadopago' }],
  ['R$ 1.250,00 aluguel', { valor: 1250, categoria: 'Moradia' }],
  ['pizza 80 #lazer', { valor: 80, categoria: 'Lazer' }],
];
for (const [txt, esp] of casos) test(txt, () => confere(L(txt), esp, txt));

test('pagamentos', () => {
  confere(L('paguei luz'), { acao: 'pagamento', texto: 'luz', valor: null, conta: null }, 'paguei luz');
  confere(L('paguei a água 95,40 no pix'), { acao: 'pagamento', texto: 'agua', valor: 95.4, conta: 'mercadopago' }, 'agua');
  confere(L('paguei fatura 900'), { acao: 'pagamento', fatura: true, valor: 900 }, 'fatura');
  confere(L('paguei a fatura do cartão'), { acao: 'pagamento', fatura: true, valor: null }, 'fatura2');
});

test('transferência e ajuste', () => {
  confere(L('transferi 500 do pix pra conta'), { acao: 'transferencia', valor: 500, conta: 'mercadopago', para: 'conta' }, 't');
  confere(L('ajustar conta -1500'), { acao: 'ajuste', conta: 'conta', valor: -1500 }, 'a1');
  confere(L('ajustar crédito 2600'), { acao: 'ajuste', conta: 'credito', valor: 2600 }, 'a2');
  confere(L('saldo pix 800'), { acao: 'ajuste', conta: 'mercadopago', valor: 800 }, 'a3');
});

test('lista a pagar', () => {
  const r = interpretarMensagem('A pagar janeiro:\nluz 180 dia 10\nÁgua 95 dia 12\nnetflix 55,90 dia 15 no crédito\nfatura cartão 900 dia 10', '2026-12');
  assert.equal(r.length, 4);
  confere(r[0], { acao: 'conta_a_pagar', descricao: 'Luz', valor: 180, dia: 10, mes: '2027-01' }, 'luz');
  confere(r[1], { descricao: 'Água', valor: 95, dia: 12 }, 'agua');
  confere(r[2], { descricao: 'Netflix', valor: 55.9, conta: 'credito' }, 'netflix');
  confere(r[3], { fatura: true, valor: 900 }, 'fatura');
  const um = interpretarMensagem('a pagar internet 120 dia 20', '2026-12');
  confere(um[0], { acao: 'conta_a_pagar', descricao: 'Internet', valor: 120, dia: 20, mes: null }, 'linha única');
  assert.deepEqual(interpretarMensagem('a pagar', '2026-12'), [{ acao: 'comando', comando: 'pendentes' }]);
});

test('várias linhas viram vários lançamentos', () => {
  const r = interpretarMensagem('mercado 150\nuber 20\nbom dia', '2026-12');
  assert.equal(r.length, 2);
});

test('ignora conversa', () => {
  assert.equal(L('bom dia pessoal'), null);
  assert.equal(L('150'), null);
  assert.equal(L('chego às 18'), null);
});

test('comandos', () => {
  assert.equal(L('saldo').comando, 'resumo');
  assert.equal(L('Apagar').acao, 'apagar');
  assert.equal(L('!ativar').comando, 'ativar');
  assert.equal(L('pendentes').comando, 'pendentes');
});

test('valores', () => {
  assert.equal(lerValor('1.250,50'), 1250.5);
  assert.equal(lerValor('1,250.50'), 1250.5);
  assert.equal(lerValor('2.000'), 2000);
  assert.equal(lerValor('1234,56'), 1234.56);
});

test('combustível', () => {
  confere(L('gasolina 250 km 45320'), { acao: 'abastecimento', valor: 250, km: 45320, conta: 'conta' }, 'g1');
  confere(L('abasteci 200 no crédito 45.890 km 38,5 litros'), { acao: 'abastecimento', valor: 200, km: 45890, litros: 38.5, conta: 'credito' }, 'g2');
  confere(L('etanol 180 km 46100 a 4,19'), { acao: 'abastecimento', valor: 180, km: 46100, preco: 4.19, descricao: 'Etanol' }, 'g3');
  confere(L('gasolina 50'), { acao: 'lancamento', categoria: 'Transporte' }, 'sem km');
});

test('valor real das contas e fixas', () => {
  confere(L('luz veio 187,40'), { acao: 'valor_conta', texto: 'luz', valor: 187.4 }, 'v1');
  confere(L('chegou a água 95'), { acao: 'valor_conta', texto: 'agua', valor: 95 }, 'v2');
  confere(L('a conta de luz deu 201,10'), { acao: 'valor_conta', texto: 'luz', valor: 201.1 }, 'v3');
  confere(L('fixa internet 120 dia 10'), { acao: 'fixa', descricao: 'Internet', valor: 120, dia: 10 }, 'f1');
  const r = interpretarMensagem('Gastos fixos\ncasa 1200 dia 5\ninternet 120 dia 10\nluz dia 8 varia', '2026-12');
  assert.equal(r.length, 3);
  confere(r[2], { acao: 'fixa', descricao: 'Luz', valor: null, dia: 8, varia: true }, 'f2');
});
