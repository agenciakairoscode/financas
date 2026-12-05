// AES-256-GCM com chave derivada da senha (PBKDF2-SHA256).
// O painel (docs/app.js) abre o mesmo formato com a WebCrypto do navegador.
import { pbkdf2Sync, randomBytes, createCipheriv, createDecipheriv } from 'node:crypto';

export const ITERACOES = 310000;

export function cifrar(obj, senha, iteracoes = ITERACOES) {
  if (!senha) throw new Error('Senha vazia');
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const chave = pbkdf2Sync(senha, salt, iteracoes, 32, 'sha256');
  const c = createCipheriv('aes-256-gcm', chave, iv);
  const ct = Buffer.concat([c.update(JSON.stringify(obj), 'utf8'), c.final(), c.getAuthTag()]);
  return JSON.stringify({ v: 1, it: iteracoes, salt: salt.toString('base64'), iv: iv.toString('base64'), ct: ct.toString('base64') });
}

export function decifrar(texto, senha) {
  const { it, salt, iv, ct } = JSON.parse(texto);
  const chave = pbkdf2Sync(senha, Buffer.from(salt, 'base64'), it, 32, 'sha256');
  const bruto = Buffer.from(ct, 'base64');
  const d = createDecipheriv('aes-256-gcm', chave, Buffer.from(iv, 'base64'));
  d.setAuthTag(bruto.subarray(bruto.length - 16));
  try {
    return JSON.parse(Buffer.concat([d.update(bruto.subarray(0, bruto.length - 16)), d.final()]).toString('utf8'));
  } catch {
    throw new Error('Senha errada ou arquivo corrompido');
  }
}
