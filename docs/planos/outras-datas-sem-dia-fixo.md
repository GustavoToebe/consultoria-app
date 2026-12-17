# Outras datas também sem dia fixo

Situação: Entregue (aguardando CI/deploy) · Onde: PR da branch `feat/taco-e-outras-datas` · Atualizado: 17/12/2026

## Objetivo
O aluno com divisões "Sem dia fixo" (ex.: Dia 1 a Dia 6) passa a registrar, retomar e editar treino de outro dia: o cartão "Outras datas" aparece sempre na divisão, com as datas que já têm registro, "Hoje" e "Escolher data". Pedido do Saraiva (17/12).

## Diagnóstico (Fase 0)
- Causa: `datasDaSessao` (`dominio/semana.ts`) só gera datas do dia da semana fixo; sem `diaSemana` devolve `[]` e `OutrasDatas` só aparecia com mais de uma data.
- Regra que já existe (não inventada): o aluno registra até **60 dias para trás ou para frente** (`DIAS_PARA_TRAS`, `podeRegistrarEm`; API `SincronizacaoService`, recusa fora disso). A conclusão do treino recusa data futura e mais de 60 dias para trás (`SessaoConcluidaService`). "Escolher data" usa de hoje−60 até hoje (sem futuro).
- Pasta/período: o registro grava `planoVersaoId` do plano que o aluno está vendo; a API não confere a data contra o período do plano. Um registro de hoje num plano que terminou em 13/12 fica na versão desse plano (e na pasta dele), desde que esteja nos 60 dias. Não muda neste lote: o período do plano não bloqueia.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Datas do cartão | previstas (dia fixo) + datas com registro nesta versão + hoje; sem dia fixo: hoje primeiro e registros do mais recente ao mais antigo | Pedido do Saraiva |
| 2 | Situação do chip | ✓ verde = concluída por inteiro; ◐ âmbar "· em parte" = "Fiz em parte" ou série marcada sem conclusão | Pedido do Saraiva |
| 3 | Registro existente | tocar numa data abre a mesma divisão naquela data (rota por `uid` + `data`, chave única `aluno+versão+sessão+data`): nunca cria segundo registro | Código |
| 4 | Topo | selo âmbar "Registrando em qua. 16/12" quando a data não é hoje | Pedido do Saraiva |
| 5 | Calendário | `ui/Calendario` ganhou `minimo`/`maximo` e "Limpar" opcional | Executor |
| 6 | Histórico | "Continuar ou editar" em cada treino registrado (só se a divisão está no plano em uso e a data está nos 60 dias) | Pedido do Saraiva |

## Passos
- [x] 1. Domínio `dominio/datasDaDivisao.ts` + teste — commit: —
- [x] 2. `DatasDaDivisao`/`OutrasDatas`/`CartaoDoDia`, tela do dia, "Ver como aluno" — commit: —
- [x] 3. Histórico › Por dia: "Continuar ou editar" — commit: —

## Fora do escopo
- Bloquear registro por período do plano (a regra atual é a janela de 60 dias).
- E2e novo: roda só na CI.

## O que ficou para trás
- Chip de data futura prevista (dia fixo) continua habilitado até +60 dias, como antes; a conclusão do treino recusa futuro.
