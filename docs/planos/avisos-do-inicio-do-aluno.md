# Avisos do Início do aluno: um cartão só

Situação: Em andamento · Onde: branch `avisos-do-inicio-aluno-23-12` · Atualizado: 23/12/2026

## Objetivo
"Contrato para assinar" e a atualização do aluno no mesmo cartão (ícone, título, selo, detalhe e botão embaixo), para o aluno reconhecer de imediato o que tem para fazer. Os próximos avisos entram na mesma lista.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Peça | `aluno/inicio/CartaoDeAviso` (já existia) vira a única; `aluno/inicio/AvisosDoInicio` monta a lista e a posição | Gustavo, 23/12 (peça única); Claude (qual) |
| 2 | Desenho | Superfície, contorno, raio e recuo do `Cartao`; ícone em círculo de 44 no topo; título; selo e detalhe; botão `acao` na largura toda embaixo | Gustavo, 23/12 |
| 3 | Cor do ícone | Pela situação: âmbar para assinar, vermelho atrasada (e contrato com o prazo terminado), cor de ação no prazo | Gustavo, 23/12 |
| 4 | Texto que não cabe | O detalhe desce para baixo do selo, até 2 linhas | Gustavo, 23/12 |
| 5 | Textos | "Enviar atualização" com "Hoje" ou "Atrasada" · "Era para 14/11"; futura "Próxima atualização" · "14/11, em 5 dias", sem botão, com a seta; contrato sem nome próprio "Enviado por <consultoria>" (sem "há N dias") | Gustavo, 23/12 |
| 6 | Computador | Avisos nas colunas dos blocos de baixo (principal e apoio, ou três iguais); um só não passa da primeira coluna | Claude, 23/12 (mantém a regra de 02/12) |
| 7 | Plano novo e atualização do app | Usam a mesma peça, então ganham o mesmo desenho | Claude, 23/12 (consequência da 1) |

## Passos
- [ ] 1. Textos e estados em `dominio/proximaAtualizacao` e `dominio/avisosDoInicio`, com teste — commit/run: — (local: jest ✅)
- [ ] 2. `CartaoDeAviso` e `AvisosDoInicio`; contrato, atualização, plano novo e atualização do app na mesma lista — commit/run: — (local: typecheck e lint ✅)
- [ ] 3. e2e `inicio-aluno-avisos`: só um, os dois, nenhum; nome curto e com 60 letras; texto em 100% e 140%; claro e escuro em 360, 390, 430, 768 e 1280 — commit/run: — (local ✅; suíte inteira na CI do PR)

## Fora do escopo
- Convite da pesquisa de satisfação (`CartaoSatisfacao`): tem duas ações e não é pendência; continua como está.

## O que ficou para trás
- Conferir no aparelho (nativo): a CI e os testes de tela só veem a web.
