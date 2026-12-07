# Aniversários no Início do treinador (C08)

Situação: Em andamento (Onda 2F da sessão de 17/11/2026; botão "Dar parabéns" em 07/12/2026, já na main; linha inteira em 07/12/2026, branch `front/aniversarios-linha-inteira`) · Onde: main · Atualizado: 07/12/2026 · Base: `e6537dc3` (botão: `07479250`; linha inteira: `e0f550db`)

Fonte: decisões do Gustavo de 17/11/2026. Validade: vale enquanto `aluno.data_nascimento` (V070) existir e o Início do treinador for a tela de entrada.

## Objetivo
O treinador vê no Início quem faz aniversário nos próximos dias, para lembrar de cumprimentar. Não há envio ao aluno.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | O que aparece | nome e dia/mês; nunca a idade nem o ano | Gustavo, 17/11 |
| D2 | Quem vê | só com a permissão `ALUNO_LER`; fonte `aluno.data_nascimento` (V070) | Gustavo, 17/11 |
| D3 | Janela | N = 0, 3, 7 ou 15 dias; preferência do aparelho, como `diasSemRegistro` em `dominio/configuracoes.ts` | Gustavo, 17/11. **03/12: a API aceita qualquer N de 0 a 38** (o cartão Agenda do Início pede até o fim do mês; `aniversarios-ate-o-fim-do-mes-03-12.md`); o bloco Aniversários segue oferecendo 0, 3, 7 e 15 |
| D4 | Configuração | ~~item no hub de Configurações leva a essa escolha~~ · o item saiu em 26/11 (T-308 de [ajustes-de-26-11.md](ajustes-de-26-11.md)); a opção segue no bloco do Início | Gustavo, 17/11; item removido na sessão de 26/11 |
| D5 | Sem envio ao aluno | o app e a API nunca enviam mensagem, e-mail ou WhatsApp. **07/12 (D8):** o treinador pode abrir o WhatsApp com o texto pronto e enviar ele mesmo; abrir o link não quer dizer que foi enviado | Gustavo, 17/11 |
| D6 | LGPD | a data de nascimento nunca vai a log nem a auditoria | Gustavo, 17/11 |
| D7 | Sem compatibilidade | sem flag; é tela nova | regra do projeto |
| D8 | "Dar parabéns" (07/12) | cada linha do cartão e da lista "Ver todos" tem um botão que abre o WhatsApp com a mensagem pronta; o treinador é quem envia. A API passa a devolver o `telefone` (o mesmo que a ficha já dá com `ALUNO_LER`). Sem telefone válido o botão fica desabilitado com o motivo "Sem telefone cadastrado." | Gustavo, 07/12 |

## Contrato da API
`GET /alunos/aniversariantes?dias=<0|3|7|15>&meus=<true|false>` (`AniversariantesController`, `@PreAuthorize("hasAuthority('PERM_ALUNO_LER')")`).
- `dias` obrigatório; fora de 0, 3, 7 ou 15 (ou ausente, ou não numérico) = 400. `meus=true` = só os alunos do responsável autenticado, como "Meus alunos".
- Resposta: lista, do mais próximo ao mais distante (empate por nome), de `{alunoId, nome, dia, mes, diasAte, telefone}` (`diasAte` 0 = hoje, em Brasília; `telefone` é o do usuário do aluno ou, sem acesso, o guardado no cadastro, e `null` se não há: a mesma regra e a mesma permissão `ALUNO_LER` de `AlunoDetalhe.telefone`, então nenhum dado novo é aberto). Nunca ano nem idade: a consulta JPQL (`AlunoRepository.nascimentosSemAnoDoEscopo`) já extrai só dia e mês, o ano não sai do banco.
- Escopo: alunos ativos, não anonimizados e com data de nascimento, da consultoria da sessão (`@TenantId`). Outra consultoria não aparece (lista vazia, sem 404: a rota não recebe id).
- Não é auditado; `NascimentoSemAno` e `Aniversariante` escondem nome, telefone e data no `toString`; nada vai a log (D6).
- 29/02: em ano não bissexto comemora em 28/02 (`MonthDay.atYear` na API, a mesma regra em `dominio/aniversariosDosAlunos.ts`).

## Passos
- [x] 1. API e regra pura em `dominio/` com teste: aniversariantes dos próximos N dias, virada de ano, 29/02 — feito em `b9a6c3bf`. `AniversariantesService`/`Controller`, `AniversariantesIntegrationTest`, `AniversariantesRegraTest`, `dominio/aniversariosDosAlunos.ts` (+ teste) · commit: `b9a6c3bf`
- [x] 2. Cartão "Aniversários" no Início do treinador, preferência `diasAniversario` (0, 3, 7 ou 15; padrão 7) escolhida em Ajustes e item "Aniversários dos alunos" no hub de Configurações (o item saiu em 26/11, ver D4) — feito em `b9a6c3bf`. Cartão fora da grade e do "Editar" (`shortcut` em `BlocoAniversarios.tsx`); e2e escrito em `app/e2e/aniversarios.spec.ts`, ainda não rodado (Onda 5) · commit: `b9a6c3bf`
- [x] 3. Revisão independente (data de nascimento, LGPD) — feita em 17/11: sem vazamento de ano ou idade nem quebra de autorização; ajustes pequenos aplicados (toString do record, espera da preferência no Início); lacunas de teste (sem responsável com `meus`, anonimizado isolado, espera do pedido no e2e) ficam para a Onda 5 · commit: `b9a6c3bf` e `8c35e28e`

- [x] 4. "Dar parabéns" (D8, 07/12): API com `telefone` (`left join Usuario` + `coalesce` com `telefoneSemAcesso`, sem migration), regra pura em `dominio/aniversariosDoInicio.ts` (`mensagemDeParabens`, `linkDeParabensNoWhatsApp`, `MOTIVO_SEM_TELEFONE_PARA_PARABENS`) com teste, botão por linha em `BlocoAniversarios` (irmão do link da ficha, rótulo acessível "Dar parabéns para {nome}", desabilitado com o motivo, sem `alert()`), `BlocoAniversarios.test.tsx` e `e2e/aniversarios.spec.ts` · commit: ver `git log` da branch `front/dar-parabens`

- [x] 5. Linha inteira (07/12, branch `front/aniversarios-linha-inteira`, base `e0f550db`): a linha de cada aniversariante virou uma só, como `LinhaDaLista` com `aoLado`. O link da ficha ocupa a linha (iniciais, nome, "quando", um lugar vazio com a medida do botão e a seta "›" na borda direita, mantida como nas outras listas do painel); o "Dar parabéns" é irmão do `<a>` (nunca dentro dele), por cima do lugar vazio, centrado na altura da linha; o realce (mouse em qualquer parte, inclusive o botão, ou o link apertado) mora no contêiner e cobre a linha toda com o mesmo raio. Tocar no botão abre só o WhatsApp; o resto da linha abre a ficha. Rótulo acessível "Dar parabéns a {nome} pelo WhatsApp". Lista com menos de 420 px (cartão e folha no celular, bloco Pequeno no PC): só o símbolo do WhatsApp (`IconeBotao moldura`, alvo de 44, mesmo rótulo; sem telefone, o motivo escrito sob o "quando" e lido no botão pela prop opcional nova `motivo` do `IconeBotao`). Texto do "quando": "Hoje", "Amanhã · seg 07/12", "Em 3 dias · sex 11/12" (sem o ponto da abreviação; `DIAS_DA_SEMANA_CURTOS` da Agenda não mudou). Idade: não aparece (D1; a API não traz ano). Evidência: typecheck e lint verdes; `jest --findRelatedTests` (80 suítes, 642 testes) verde, com `BlocoAniversarios.test.tsx` e `aniversariosDoInicio.test.ts`; `e2e/aniversarios.spec.ts` (casos novos com 1 e vários aniversariantes em 390 e 1280: botão dentro da caixa da linha, centro do botão = centro da linha, antes da seta, alvo de 44, realce cobrindo o botão, botão não abre a ficha) 32/32 no código final e `e2e/painel.spec.ts` (Início) 50/50, um spec por vez com `--workers=1` (07/12); foco visível por Tab conferido em 390 e 1280 (contorno de 2 px no link, que cobre a linha toda, e no botão, nessa ordem). Capturas conferidas em 390 e 1280, claro, escuro e areia (fora do repositório), já com o ajuste · commit: ver `git log` da branch `front/aniversarios-linha-inteira`

## Critérios de aceite
- Sem `ALUNO_LER` o bloco não aparece e a API não devolve data.
- Nenhum log, auditoria ou resposta de erro contém a data; a tela mostra só dia/mês.
- Teste cobre N = 0, 3, 7, 15, virada de ano e 29/02.

## Fora do escopo
- Envio automático de mensagem ao aluno (o "Dar parabéns" só abre o WhatsApp para o treinador enviar); mostrar a idade (depende da decisão D1); exportar a lista. O limite do cartão no tamanho Grande segue 10.

## O que ficou para trás
- (nada ainda)
