import { test } from 'node:test';
import assert from 'node:assert/strict';
import { processar } from '../src/whatsapp.js';
import { dadosNovos } from '../docs/financas.js';

const msg = (id, jid, texto, ts, fromMe = true) => ({ key: { id, remoteJid: jid, fromMe }, message: { conversation: texto }, messageTimestamp: ts, pushName: 'Teste' });

test('só o grupo liberado e só mensagens depois da conexão', () => {
  const d = dadosNovos('2026-12-05T10:00:00');
  const agora = Math.floor(new Date('2026-12-05T10:00:00-03:00') / 1000);
  Object.assign(d.config, { grupo: 'casal@g.us', ativadoEm: agora });
  const r = processar(d, [
    msg('1', 'casal@g.us', 'mercado 100', agora - 3600),   // histórico: não entra
    msg('2', 'outro@g.us', 'pizza 80', agora + 60),         // outro grupo: não entra
    msg('3', '5551@s.whatsapp.net', 'uber 20', agora + 60), // conversa: não entra
    msg('4', 'casal@g.us', 'ativar', agora + 60),           // não muda nada
    msg('5', 'casal@g.us', 'farmácia 50', agora + 120, false),
  ]);
  assert.deepEqual(d.lancamentos.map((l) => l.descricao), ['Farmácia']);
  assert.equal(d.config.grupo, 'casal@g.us');
  assert.equal(r.grupo, 'casal@g.us');
});
