# Nossos Gastos — controle pelo WhatsApp

Vocês mandam mensagens num grupo do WhatsApp e um robô no GitHub lê o grupo a cada ~30 minutos, anota tudo, responde no grupo e atualiza o painel no celular. **O computador não precisa ficar ligado.**

## Como funciona
- **Robô:** GitHub Actions (`.github/workflows/sincronizar.yml`) roda `src/sync.js` a cada 30 min. Ele conecta no WhatsApp como um *aparelho conectado*, recebe as mensagens que chegaram enquanto estava desligado e responde tudo de uma vez.
- **Painel:** GitHub Pages (pasta `docs/`). Abre com senha; os dados ficam em `docs/dados.enc`, **criptografados** (AES-256). Sem a senha ninguém lê.
- **Login do WhatsApp:** `estado/sessao.enc`, também criptografado (chave `CHAVE_SESSAO`).
- Senha e chave ficam só nos *Secrets* do GitHub e no seu `config.local.json` (que nunca sobe).

## A ideia
Só controle de gastos: vocês lançam tudo o que entra e sai e, no fim do mês, conferem. Sem saldos de banco nem cartões.

## Pelo app (jeito mais fácil)
Toque no **+** amarelo: **NOVO LANÇAMENTO** › Entrada ou Saída › categoria › valor. O app monta a mensagem e abre o WhatsApp; é só escolher o grupo e enviar.

- **Saídas:** Mercado · Alimentação · Casa · Carro · Saúde · Lazer · Compras · Outros
- **Entradas:** Salário · Extra · Outros
- Em **Carro**, marque *Enchi o tanque* e informe o km do painel (litros opcionais) para a média de combustível.
- Em **Casa**, os fixos (Luz, Água, Internet, Casa) aparecem como atalho. Sem valor, ele usa o valor da conta que chegou.

O app tem 2 abas: **Início** (saldo do mês, previsão com os fixos, para onde foi o dinheiro e combustível) e **Lançamentos** (lista do mês, com exportação para planilha).

## Direto no grupo
| Mensagem | O que acontece |
|---|---|
| `mercado 150` | saída (a categoria é deduzida pela palavra) |
| `pizza 80 #alimentação` | a `#` escolhe a categoria |
| `+3000 salário` | entrada |
| `gasolina 250 km 45320` | combustível com tanque cheio. Opcional: `40 litros` |
| `luz veio 187,40` | a conta chegou (atualiza a previsão) |
| `luz 187,40` ou `paguei luz` | pagou o fixo do mês |
| `fixo internet 120 dia 10` | cadastra um gasto fixo · `tirar fixo internet` remove |
| `resumo` · `fixos` · `extrato` · `apagar` · `ajuda` | perguntas e desfazer |

Várias linhas numa mensagem = vários lançamentos. Conversa normal é ignorada.

## Gastos fixos (previsão)
- **Luz:** vence dia 8; leitura por volta do dia 11 do mês anterior. Do dia 14 em diante o robô pede o valor real.
- **Água:** vence dia 16; leitura entre os dias 1 e 8. Do dia 9 em diante o robô pede o valor real.
- **Internet e Casa:** valor fixo. Mande uma vez `fixo internet 120 dia 10` e `fixo casa 1200 dia 5`.
- Cada mês a previsão mostra os fixos com a **média** (luz e água) ou o último valor, quanto falta pagar e o **saldo previsto** do fim do mês. O robô avisa no grupo um dia antes do vencimento.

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
