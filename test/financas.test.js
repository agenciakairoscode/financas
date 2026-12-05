import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dadosNovos as novos, aplicar, calcular, panorama } from '../docs/financas.js';

// valores fictícios só para os testes
const EXEMPLO = {
  conta: { saldo: -1000, limite: 2000 },
  credito: { usado: 500, limite: 5000 },
  banricompras: { usado: 300, limite: 3000 },
  alimentacao: { usado: 0, limite: 600 },
  mercadopago: { saldo: 1000 },
};
const dadosNovos = (h) => novos(h, EXEMPLO);
import { interpretarMensagem } from '../src/parser.js';

function mandar(dados, texto, data, autor = 'eu') {
  return interpretarMensagem(texto, data.slice(0, 7)).map((it) => aplicar(dados, it, { data, autor, nome: autor }));
}

test('saldos iniciais', () => {
  const d = dadosNovos('2026-12-05T10:00:00');
  const { contas } = calcular(d, '2026-12-05');
  assert.equal(contas.conta.saldo, -1000);
  assert.equal(contas.conta.disponivel, 1000);
  assert.equal(contas.credito.disponivel, 4500);
  assert.equal(contas.banricompras.disponivel, 2700);
  assert.equal(contas.mercadopago.saldo, 1000);
});

test('gastos em cada conta', () => {
  const d = dadosNovos('2026-12-05T10:00:00');
  mandar(d, 'mercado 100\nxis 40 no crédito\nfarmácia 80 pra 30\nrancho 200 alimentação\npadaria 10 pix', '2026-12-05T12:00:00');
  let c = calcular(d, '2026-12-05').contas;
  assert.equal(c.conta.saldo, -1100);
  assert.equal(c.credito.usado, 540);
  assert.equal(c.banricompras.usado, 380);
  assert.equal(c.alimentacao.usado, 200);
  assert.equal(c.mercadopago.saldo, 990);
  // 30 dias depois a BanriCompras sai da conta e libera o limite
  c = calcular(d, '2027-01-04').contas;
  assert.equal(c.banricompras.usado, 300);
  assert.equal(c.conta.saldo, -1180);
});

test('contas a pagar, pagamento e previsão', () => {
  const d = dadosNovos('2026-12-05T10:00:00');
  mandar(d, 'a pagar\nluz 180 dia 10\nágua 95 dia 12\nfatura cartão 500 dia 10', '2026-12-05T10:00:00');
  assert.equal(d.apagar.length, 3);
  let p = panorama(d, '2026-12', '2026-12-05');
  assert.equal(p.previsao.totalPendente, 775);
  assert.equal(p.previsao.saldoConta, -1775);
  assert.equal(p.previsao.estoura, false);

  mandar(d, 'paguei luz', '2026-12-08T09:00:00', 'esposa');
  mandar(d, 'paguei fatura', '2026-12-09T09:00:00');
  const c = calcular(d, '2026-12-09').contas;
  assert.equal(c.conta.saldo, -1680);
  assert.equal(c.credito.usado, 0);
  p = panorama(d, '2026-12', '2026-12-09');
  assert.equal(p.pendentes.length, 1);
  assert.equal(p.despesas, 180); // fatura não conta como gasto de novo
});

test('ajuste e apagar', () => {
  const d = dadosNovos('2026-12-05T10:00:00');
  mandar(d, 'ajustar conta -3000', '2026-12-06T10:00:00');
  assert.equal(calcular(d).contas.conta.saldo, -3000);
  mandar(d, 'mercado 50', '2026-12-06T11:00:00', 'esposa');
  mandar(d, 'uber 20', '2026-12-06T11:05:00', 'eu');
  mandar(d, 'apagar', '2026-12-06T11:06:00', 'esposa');
  assert.deepEqual(d.lancamentos.map((l) => l.descricao), ['Ajuste de Conta', 'Uber']);
});

import { rotina, estatisticasCombustivel } from '../docs/financas.js';

test('média de combustível', () => {
  const d = dadosNovos('2026-12-01T10:00:00');
  mandar(d, 'gasolina 250 km 45000', '2026-12-01T10:00:00');
  mandar(d, 'gasolina 200 km 45400 40 litros', '2026-12-10T10:00:00');
  const r = mandar(d, 'gasolina 300 km 46000 50 litros', '2026-12-20T10:00:00');
  const c = estatisticasCombustivel(d);
  assert.equal(c.trechos.length, 2);
  assert.equal(c.trechos[0].kmPorLitro, 10);
  assert.equal(c.trechos[1].kmPorLitro, 12);
  assert.equal(c.mediaKmL, 11.1); // 1000 km / 90 l
  assert.equal(c.mediaCustoKm, 0.5); // 500 / 1000
  assert.match(r[0], /600 km/);
});

test('fixas: média, expectativa e lembrete', () => {
  const d = dadosNovos('2026-10-01T10:00:00');
  d.fixas.find((f) => f.id === 'luz').historico = { '2026-10': 170, '2026-11': 190 };
  d.fixas.find((f) => f.id === 'agua').historico = { '2026-11': 90 };
  mandar(d, 'fixa internet 120 dia 10', '2026-12-02T10:00:00');
  let lemb = rotina(d, '2026-12-05');
  const luzDez = d.apagar.find((c) => c.fixa === 'luz' && c.mes === '2026-12');
  assert.equal(luzDez.valor, 180);
  assert.equal(luzDez.estimado, true);
  assert.ok(lemb.some((l) => /luz de dezembro/.test(l)), lemb.join('\n')); // leitura em 11/nov, já devia ter chegado
  assert.ok(!lemb.some((l) => /água/.test(l))); // água só a partir do dia 9
  assert.equal(rotina(d, '2026-12-05').filter((l) => /luz de dezembro/.test(l)).length, 0); // 1 aviso por dia
  mandar(d, 'luz veio 187,40', '2026-12-05T11:00:00');
  assert.equal(luzDez.valor, 187.4);
  assert.equal(luzDez.estimado, false);
  lemb = rotina(d, '2026-12-09');
  assert.ok(lemb.some((l) => /água de dezembro/.test(l)));
  // luz de janeiro abre depois da leitura (11/dez) com a média nova
  rotina(d, '2026-12-14');
  const luzJan = d.apagar.find((c) => c.fixa === 'luz' && c.mes === '2027-01');
  assert.equal(luzJan.valor, 182.47);
  assert.equal(d.apagar.filter((c) => c.fixa === 'internet' && c.mes === '2026-12').length, 1);
});
