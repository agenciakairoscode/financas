// Guarda um recado (criptografado, junto com os dados) para o robô mandar no grupo
// na próxima sincronização. Uso: node src/recado.js caminho/do/recado.txt
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, carregarDados, salvarDados } from './armazem.js';
import { MARCA } from './whatsapp.js';

const arq = process.argv[2];
if (!arq) { console.error('Uso: node src/recado.js recado.txt'); process.exit(1); }
let texto = readFileSync(arq, 'utf8').trim();
if (!texto.startsWith(MARCA)) texto = `${MARCA} ${texto}`; // o robô não relê as próprias mensagens
const { senhaPainel } = JSON.parse(readFileSync(join(RAIZ, 'config.local.json'), 'utf8'));
const dados = carregarDados(senhaPainel);
dados.anuncios = [...(dados.anuncios || []), texto];
salvarDados(dados, senhaPainel);
console.log(`Recado guardado (${dados.anuncios.length} na fila). Ele sai na próxima sincronização.`);
