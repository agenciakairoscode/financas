import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dadosNovos, aplicar, resumoDoMes, rotina, estatisticasCombustivel, migrar } from '../docs/financas.js';
import { interpretarMensagem } from '../src/parser.js';

const mandar = (d, texto, data, autor = 'eu') => interpretarMensagem(texto).map((it) => aplicar(d, it, { data, autor, nome: autor }));

test('resumo do mês com fixos na previsão', () => {
  const d = dadosNovos('2026-12-01T08:00:00');
  mandar(d, 'fixo aluguel 1200 dia 5\nfixo internet 120 dia 10', '2026-12-01T08:00:00');
  d.fixas.find((f) => f.id === 'luz').historico = { '2026-10': 170, '2026-11': 190 };
  mandar(d, '+3500 salário\nmercado 400\npizza 80 #alimentação', '2026-12-02T10:00:00');
  mandar(d, 'aluguel 1200', '2026-12-05T10:00:00', 'esposa');
  const r = resumoDoMes(d, '2026-12');
  assert.equal(r.entradas, 3500);
  assert.equal(r.saidas, 1680);
  assert.deepEqual(r.porCategoria.map((c) => c.categoria), ['Casa', 'Mercado', 'Alimentação']);
  const nomes = Object.fromEntries(r.fixos.map((f) => [f.nome, f]));
  assert.equal(nomes.Casa.pago, true);
  assert.equal(nomes.Luz.valor, 180); // média
  assert.equal(nomes.Internet.valor, 120);
  assert.equal(r.fixosPendentes, 300 + (nomes['Água'] ? nomes['Água'].valor || 0 : 0));
  assert.equal(r.dizimo.devido, 350);
  assert.equal(r.dizimo.falta, 350);
  assert.equal(r.saldoPrevisto, Math.round((3500 - 1680 - r.fixosPendentes - 350) * 100) / 100);
});

test('luz veio e depois paguei', () => {
  const d = dadosNovos('2026-12-01T08:00:00');
  d.fixas.find((f) => f.id === 'luz').historico = { '2026-11': 190 };
  mandar(d, 'luz veio 201,50', '2026-12-03T10:00:00');
  let luz = resumoDoMes(d, '2026-12').fixos.find((f) => f.id === 'luz');
  assert.equal(luz.valor, 201.5);
  assert.equal(luz.pago, false);
  assert.equal(resumoDoMes(d, '2026-12').saidas, 0);
  mandar(d, 'paguei luz', '2026-12-07T10:00:00');
  luz = resumoDoMes(d, '2026-12').fixos.find((f) => f.id === 'luz');
  assert.equal(luz.pago, true);
  assert.equal(resumoDoMes(d, '2026-12').saidas, 201.5);
  assert.equal(d.fixas.find((f) => f.id === 'luz').historico['2026-12'], 201.5);
});

test('lembretes dos fixos', () => {
  const d = dadosNovos('2026-11-01T08:00:00');
  d.fixas.find((f) => f.id === 'luz').historico = { '2026-11': 190 };
  const a = rotina(d, '2026-12-07');
  assert.ok(a.some((x) => /luz de dezembro já deve ter chegado/.test(x)), a.join('\n'));
  assert.ok(a.some((x) => /Luz vence amanhã/.test(x)));
  assert.equal(rotina(d, '2026-12-07').length, 0); // 1 vez por dia
  assert.ok(rotina(d, '2026-12-09').some((x) => /água de dezembro/.test(x)));
});

test('média de combustível', () => {
  const d = dadosNovos('2026-12-01T10:00:00');
  mandar(d, 'gasolina 250 km 45000', '2026-12-01T10:00:00');
  mandar(d, 'gasolina 200 km 45400 40 litros', '2026-12-10T10:00:00');
  const r = mandar(d, 'gasolina 300 km 46000 50 litros', '2026-12-20T10:00:00');
  const c = estatisticasCombustivel(d);
  assert.equal(c.mediaKmL, 11.1);
  assert.equal(c.mediaCustoKm, 0.5);
  assert.match(r[0], /600 km/);
  assert.equal(resumoDoMes(d, '2026-12').combustivelMes, 750);
});

test('apagar desfaz só o seu', () => {
  const d = dadosNovos();
  mandar(d, 'mercado 50', '2026-12-06T11:00:00', 'esposa');
  mandar(d, 'uber 20', '2026-12-06T11:05:00', 'eu');
  mandar(d, 'apagar', '2026-12-06T11:06:00', 'esposa');
  assert.deepEqual(d.lancamentos.map((l) => l.descricao), ['Uber']);
});

test('migra os dados da versão com cartões', () => {
  const antigo = { versao: 1, inicio: '2026-12-05T10:00:00', contas: {}, apagar: [], config: { grupo: 'g@g.us', ativadoEm: 1 }, processadas: ['x'], seq: 5, fixas: [{ id: 'luz', nome: 'Luz', apelidos: ['luz'], historico: {} }], combustivel: [],
    lancamentos: [{ id: 1, data: '2026-12-05T11:00:00', tipo: 'despesa', valor: 10, categoria: 'Transporte', descricao: 'Uber' }, { id: 2, data: '2026-12-05T11:00:00', tipo: 'ajuste', valor: 5, delta: 5, categoria: 'Ajuste', descricao: 'x' }] };
  const n = migrar(antigo);
  assert.equal(n.versao, 2);
  assert.deepEqual(n.lancamentos.map((l) => [l.tipo, l.categoria]), [['saida', 'Carro']]);
  assert.equal(n.config.grupo, 'g@g.us');
  assert.equal(n.contas, undefined);
});

test('fixo pelo nome não duplica (casa)', () => {
  const d = dadosNovos('2026-12-01T08:00:00');
  mandar(d, 'fixo casa 1200 dia 5', '2026-12-01T08:00:00');
  assert.equal(d.fixas.filter((f) => f.nome === 'Casa').length, 1);
  mandar(d, 'Casa 1200 #casa', '2026-12-05T08:00:00');
  assert.equal(resumoDoMes(d, '2026-12').fixos.find((f) => f.id === 'casa').pago, true);
  mandar(d, 'mercado pra casa 50', '2026-12-06T08:00:00');
  assert.equal(d.lancamentos.at(-1).fixa, undefined);
});

test('dízimo: 10% das entradas, entrega e lembrete', () => {
  const d = dadosNovos('2026-12-01T08:00:00');
  const [r1] = mandar(d, '+3000 salário', '2026-12-05T09:00:00');
  assert.match(r1, /Dízimo desta entrada: R[$].300,00/);
  const [r2] = mandar(d, 'dízimo 200', '2026-12-06T09:00:00');
  assert.equal(d.lancamentos.at(-1).categoria, 'Dízimo');
  assert.match(r2, /Falta R[$].100,00/);
  assert.ok(rotina(d, '2026-12-25').some((x) => /dízimo de dezembro/.test(x)));
  assert.equal(rotina(d, '2026-12-26').filter((x) => /dízimo/.test(x)).length, 0); // só 1 vez no mês
  const [r3] = mandar(d, 'oferta 100', '2026-12-27T09:00:00');
  assert.match(r3, /completo/);
  assert.equal(resumoDoMes(d, '2026-12').dizimo.falta, 0);
});
