# Cartão sem sair do app (item 29)

Situação: Em andamento · Onde: branch cartao-sem-sair-29 · Atualizado: 02/01/2027

## Objetivo
A página de pagamento do Asaas abre por cima do app e volta sozinha; o número do cartão continua sem passar por nós.

## Antes de codar
- **Muda:** a cobrança criada no checkout leva `callback`, nasce a rota pública de volta e a folha abre o Asaas por cima do app.
- **Não pode mudar:** valor, split, uma cobrança por `cobranca_aluno`, baixa só pelo conciliador, nenhum dado de cartão, os
  outros usos de `abrirPagamento`.
- **Pode quebrar:** o Asaas recusar o endereço (domínio) e derrubar Pix e cartão; fechar a janela no meio da renovação da sessão.
- **Casos:** retorno forjado (rota não lê nem grava nada), sem sessão na volta (rota pública), janela bloqueada (aba de
  sempre), duplo toque (trava na tela e compare-and-set), cobrança já paga (409 que já existe).
- **Fechar sem pagar:** nada muda no servidor.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Endereço de volta | `APP_URL` + `/pagamento-conferindo`, montado na API; nunca vem do cliente; sem id nem parâmetro | Pedido |
| 2 | Quem dá baixa | Só o conciliador; a rota de volta não lê o endereço nem chama a API | Pedido |
| 3 | Asaas recusa o `callback` (400, domínio não cadastrado na conta) | Cria a cobrança sem ele; 5xx, 429 e rede não repetem | Claude, a confirmar |
| 4 | Web | Janela por cima (`window.open` com medidas); sem `expo-web-browser`, que abriria depois do `await` e seria bloqueado | Claude, a confirmar |
| 5 | Chave | Nasce ligada, dentro de `TREINOS_PAGAMENTOS_ASAAS_HABILITADO`; sem chave nova | Claude, a confirmar |
| 6 | `site` da subconta | Nova: o do treinador (campo opcional na homologação) ou, em branco, `APP_URL` (só https). Existente: nunca alterada (o Asaas pode reanalisar e bloquear) | Gustavo; campo na homologação, sem gravar no banco: Claude |
| 7 | Quem fecha a janela | O app, com `situacao = PAGA` da nossa API, na trava da renovação de sessão; `/pagamento-conferindo` não se fecha mais sozinha. Se o `close()` não fecha: "Pagamento confirmado, pode fechar a janela" | Gustavo |
| 8 | `opener` | Só a janela da fatura (`www.asaas.com` e `sandbox.asaas.com`) fica com ele: sem ele o navegador ignora o `close()` numa janela em outro site (medido no Chromium) | Claude, **a confirmar na revisão** |

## Passos
- [ ] 1. API manda `callback` na cobrança do aluno — commit/run: —
- [ ] 2. App abre por cima e rota de volta, ajuda e novidade — commit/run: —
- [ ] 3. Revisão independente (dinheiro) — commit/run: —

## Fora do escopo
- Link de pagamento do interessado (antes do aceite), Pix de teste da homologação e fatura da consultoria (Central).
- Cobrança criada antes desta entrega fica sem `callback` (a tela confere sozinha do mesmo jeito).

## O que ficou para trás
- O Asaas só aceita `successUrl` do domínio cadastrado nos dados comerciais da conta que emite. Subconta criada antes (sem
  `site`) ou com site próprio não tem a volta automática; nelas o app fecha a janela quando a API confirma.
- Conferir no sandbox do Asaas: recusa por domínio responde 400 e a fatura volta depois de pagar com cartão.
- Celular nativo: o navegador só fecha sozinho no iOS (`dismissBrowser`); no Android a pessoa fecha.
