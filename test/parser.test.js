import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarLinha as L, interpretarMensagem, lerValor } from '../src/parser.js';

const confere = (r, esp, t) => { for (const [k, v] of Object.entries(esp)) assert.equal(r?.[k], v, `${k} em "${t}"`); };
const casos = [
  ['mercado 150', { acao: 'lancamento', tipo: 'saida', valor: 150, categoria: 'Mercado', descricao: 'Mercado' }],
  ['gastei 45,90 no uber', { tipo: 'saida', valor: 45.9, categoria: 'Carro', descricao: 'Uber' }],
  ['xis 45 no crédito', { valor: 45, categoria: 'Alimentação', descricao: 'Xis' }],
  ['Pizza 80 #alimentação', { valor: 80, categoria: 'Alimentação', descricao: 'Pizza' }],
  ['Presente 120 #lazer', { categoria: 'Lazer', descricao: 'Presente' }],
  ['Farmácia 35 #saúde', { categoria: 'Saúde' }],
  ['Outros 20 #outros', { categoria: 'Outros', tipo: 'saida' }],
  ['+3000 salário', { tipo: 'entrada', valor: 3000, categoria: 'Salário' }],
  ['+500 Freela #extra', { tipo: 'entrada', categoria: 'Extra', descricao: 'Freela' }],
  ['recebi 200 de reembolso', { tipo: 'entrada', categoria: 'Extra' }],
  ['freela 500', { tipo: 'entrada', categoria: 'Extra' }],
  ['luz 187,40', { tipo: 'saida', categoria: 'Casa', descricao: 'Luz', valor: 187.4 }],
  ['paguei luz', { acao: 'lancamento', valor: null, descricao: 'Luz' }],
  ['R$ 1.250,00 aluguel', { valor: 1250, categoria: 'Casa' }],
];
for (const [t, e] of casos) test(t, () => confere(L(t), e, t));

test('combustível', () => {
  confere(L('gasolina 250 km 45320'), { acao: 'abastecimento', valor: 250, km: 45320 }, 'g1');
  confere(L('Gasolina 200 km 45890 38,5 litros #carro'), { acao: 'abastecimento', valor: 200, km: 45890, litros: 38.5 }, 'g2');
  confere(L('etanol 180 km 46100 a 4,19'), { acao: 'abastecimento', preco: 4.19, descricao: 'Etanol' }, 'g3');
  confere(L('gasolina 50'), { acao: 'lancamento', categoria: 'Carro' }, 'sem km');
});

test('fixos', () => {
  confere(L('luz veio 187,40'), { acao: 'valor_conta', texto: 'luz', valor: 187.4 }, 'v');
  confere(L('fixo internet 120 dia 10'), { acao: 'fixa', descricao: 'Internet', valor: 120, dia: 10 }, 'f');
  confere(L('tirar fixo internet'), { acao: 'remover_fixa', texto: 'internet' }, 'r');
  const r = interpretarMensagem('Gastos fixos\naluguel 1200 dia 5\ninternet 120 dia 10\nluz dia 8 varia');
  assert.equal(r.length, 3);
  confere(r[2], { acao: 'fixa', descricao: 'Luz', valor: null, dia: 8, varia: true }, 'lista');
});

test('conversa e comandos', () => {
  assert.equal(L('bom dia pessoal'), null);
  assert.equal(L('chego às 18'), null);
  assert.equal(L('150'), null);
  assert.equal(L('ativar'), null);
  assert.equal(L('resumo').comando, 'resumo');
  assert.equal(L('fixos').comando, 'fixos');
  assert.equal(L('apagar').acao, 'apagar');
  assert.equal(interpretarMensagem('mercado 10\nuber 20\nok').length, 2);
});

test('valores', () => {
  assert.equal(lerValor('1.250,50'), 1250.5);
  assert.equal(lerValor('2.000'), 2000);
  assert.equal(lerValor('45,9'), 45.9);
});

test('menu, novo e robô mostram a ajuda (oi sozinho não)', () => {
  for (const t of ['menu', 'Novo', 'novo lançamento', 'Menu!', 'opções', 'robô', 'oi robô', 'Olá robozinho']) assert.equal(L(t)?.comando, 'ajuda', t);
  assert.equal(L('oi'), null);
});
