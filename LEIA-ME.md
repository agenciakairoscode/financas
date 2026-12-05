# Nossas Finanças — controle pelo WhatsApp

Vocês mandam mensagens num grupo do WhatsApp e um robô no GitHub lê o grupo a cada ~30 minutos, anota tudo, responde no grupo e atualiza o painel no celular. **O computador não precisa ficar ligado.**

## Como funciona
- **Robô:** GitHub Actions (`.github/workflows/sincronizar.yml`) roda `src/sync.js` a cada 30 min. Ele conecta no WhatsApp como um *aparelho conectado*, recebe as mensagens que chegaram enquanto estava desligado e responde tudo de uma vez.
- **Painel:** GitHub Pages (pasta `docs/`). Abre com senha; os dados ficam em `docs/dados.enc`, **criptografados** (AES-256). Sem a senha ninguém lê.
- **Login do WhatsApp:** `estado/sessao.enc`, também criptografado (chave `CHAVE_SESSAO`).
- Senha e chave ficam só nos *Secrets* do GitHub e no seu `config.local.json` (que nunca sobe).

## Contas
Conta Banrisul (com cheque especial), Cartão de crédito, BanriCompras, BanriAlimentação e Mercado Pago (Pix).
Os saldos e limites iniciais ficam em `contas.local.json` (só no seu computador) e depois só existem criptografados.

| Conta | Como citar na mensagem |
|---|---|
| Conta Banrisul | (padrão, não precisa dizer nada) · `débito` · `conta` |
| Cartão de crédito | `no crédito` · `cartão` |
| BanriCompras | `pra 30` · `banricompras` (sai da conta 30 dias depois) |
| BanriAlimentação | `alimentação` · `vale` |
| Mercado Pago | `pix` · `mercado pago` · `mp` |

## O que mandar no grupo
| Mensagem | O que acontece |
|---|---|
| `mercado 150` | gasto na conta Banrisul |
| `xis 45 no crédito` | gasto no cartão |
| `farmácia 80 pra 30` | BanriCompras: usa o limite agora e sai da conta em 30 dias |
| `rancho 210 alimentação` | BanriAlimentação |
| `padaria 12 pix` | Mercado Pago |
| `+3000 salário` | entrada na conta |
| `gasolina 250 km 45320` | combustível + quilometragem (tanque cheio). Opcional: `40 litros` ou `a 6,19` |
| `a pagar` + linhas `luz 180 dia 8` | contas do mês (lista mandada depois do dia 25 vale para o mês seguinte; ou `a pagar janeiro`) |
| `luz veio 187,40` | valor real de uma conta que estava só estimada |
| `paguei luz` / `paguei fatura 900` | marca como paga (fatura = conta paga o cartão) |
| `fixa internet 120 dia 10` | conta que se repete todo mês |
| `ajustar conta -1500` / `ajustar crédito 900` / `saldo pix 800` | acerta com o que o banco mostra |
| `transferi 500 do pix pra conta` | transferência entre contas |
| `saldo` · `pendentes` · `extrato` · `categorias` · `apagar` · `ajuda` | perguntas e desfazer |

Várias linhas numa mensagem = vários lançamentos. Conversa normal é ignorada.

## Contas fixas e lembretes
- **Luz:** vence dia 8; leitura por volta do dia 11 do mês anterior. Do dia 14 em diante o robô cobra o valor real.
- **Água:** vence dia 16; leitura entre os dias 1 e 8. Do dia 9 em diante o robô cobra o valor real.
- **Internet e Casa:** valor fixo. Mande uma vez `fixa internet 120 dia 10` e `fixa casa 1200 dia 5`.
- Todo mês o robô já coloca essas contas na lista com a **média** (luz e água) ou o último valor (fixas), marcado como *estimado*, e avisa no grupo um dia antes do vencimento.

## Combustível
Sempre que encher o tanque, mande o valor e o km do painel. A partir do 2º tanque aparece a média em **R$/km**; se mandar os litros, também em **km/l**.

## Instalação (uma vez só)
1. Crie um repositório no GitHub (ex.: `financas`), **público**: o GitHub Pages grátis só funciona em repositório público, e por isso tudo é criptografado.
2. Dê dois cliques em **CONECTAR.bat**. Escolha a senha do painel, escaneie o QR no celular (WhatsApp › Aparelhos conectados) e espere ele achar o grupo **CONTAS CASAL 2026** (só esse grupo é lido, e só as mensagens novas).
3. Suba os arquivos para o repositório.
4. No GitHub, em **Settings › Secrets and variables › Actions**, crie `SENHA_PAINEL` (a senha que você escolheu) e `CHAVE_SESSAO` (está em `config.local.json`).
5. Em **Settings › Pages**, escolha *Deploy from a branch*, depois `main` e `/docs`.
6. O painel fica em `https://SEU-USUARIO.github.io/financas/`. No celular, use "Adicionar à tela inicial".

Para atualizar na hora: no GitHub, em **Actions › Sincronizar WhatsApp › Run workflow** (dá para fazer pelo app do GitHub).

## Cuidados
- A conexão usa o WhatsApp Web **não oficial** (biblioteca Baileys). Para uso pessoal costuma funcionar, mas o WhatsApp não garante.
- Não rode o `CONECTAR.bat` com o robô do GitHub ativo ao mesmo tempo. Se o WhatsApp desconectar o aparelho, a execução no GitHub falha com aviso: rode o `CONECTAR.bat` de novo e suba o `estado/sessao.enc`.
- Se você esquecer a senha do painel, os dados não podem ser recuperados. Guarde a senha.
- No computador: `npm run painel` abre o painel local e `npm test` roda os testes.
