# Caça às intermitências do e2e (noite de 29→30/11)

Situação: Em andamento · Onde: branch `e2e-intermitencias-30-11` (PR sem merge) · Atualizado: 30/11/2026

## Objetivo
A CI não roda e2e, então ninguém mais pega falha intermitente. Rodar a bateria inteira e uma repetição de 30x, achar a causa de cada falha pelo `trace.zip` e corrigir só o que é defeito do **teste**; defeito do app é descrito, não corrigido.

## Método
- Base: `origin/main` em `07ec9d43`, build limpo, `CI=1`, porta própria (8610 e 8611), `TEMP` próprio, 8 workers. Evidência fora do git em `Documents\e2e-30-11-saida\` (logs, `trace.zip` de cada falha).
- Completa: 4266 passaram, 3 falharam, 427 ignoradas (37 min).
- Repetição (`--repeat-each=30`, 6 specs, 1410 execuções): 22 falhas. `aluno-layout-treino.spec.ts:183` não falhou em nenhuma das 30.

## Causas (todas do teste, nenhuma do app)
| Spec | Falha | Causa (pelo trace) | Correção no teste |
| --- | --- | --- | --- |
| `aluno-cardio-timer.spec.ts:156` | timer parado em "2:00" por 10 s (o `:64`, 1 falha em 4.400 execuções sob carga, ficou sem correção: ver abaixo) | `page.clock` solto: o laço de tempo real do relógio falso pode voltar o `Date.now` depois de um `fastForward` (inferido, não observado) | `page.clock.pauseAt` antes de iniciar o timer do bloco 2 (só neste teste) |
| `ficha-dados.spec.ts:102` | vão Acesso → Anamnese com 16 px de erro | medida das caixas enquanto a `ListaDeDados` da coluna estreita troca de "em linha" para empilhado no `onLayout` (`ui/ListaDeDados.tsx:69`, `dominio/listaDeDados.ts:21-24`) | medidas dentro de `expect(...).toPass` |
| `filtros-laterais-fase-b.spec.ts:231` | `comFiltro()` não vazio depois do Cancelar | o "Mostrar N" conta o rascunho com um `GET` igual ao da lista depois de 300 ms (`ui/BarraDeFiltros.tsx:140-147`); o teste contava essa contagem como "com filtro" | espera a contagem sair antes do Cancelar e confere que nenhum pedido novo sai depois |
| `lista-alunos-filtros.spec.ts:76` (linha 103) | `toEqual` do último pedido com o rascunho pela metade | mesma contagem do "Mostrar N", lida antes de o rascunho final ser contado | espera o botão mostrar `Mostrar <número>` (contagem do rascunho final) antes de conferir |
| `financeiro-visao-geral-19-11.spec.ts:60` e `:90` | alturas diferentes na linha; cabeçalho da tabela vazio | medida antes do primeiro `onLayout`: a `Grade` nasce em 1 coluna e a `Tabela` vazia (`ui/Grade.tsx:26`, `ui/Tabela.tsx:97`), comportamento documentado | blocos de medida em `toPass` (10 s) |

## Sem causa
- `aluno-layout-treino.spec.ts:183`: 0 falhas em 30 execuções com o mesmo desenho da bateria; a hipótese antiga do README segue sem prova e o `caixa()` de 28/11 já espera duas leituras iguais. Nada foi alterado.

## Defeito do app (descrito, não corrigido)
- Nenhum. Observação de projeto: em 1280 px a coluna direita da Ficha mostra um salto de layout visível (a `ListaDeDados` começa em linha e vira empilhada depois do `onLayout`). Decisão de design, fica registrada.

## Passos
- [x] 1. Completa e repetição, traces guardados — evidência: `Documents\e2e-30-11-saida\`
- [x] 2. Causa de cada falha pelo trace
- [x] 3. Correções só em `app/e2e/` (5 specs)
- [x] 4. Repetição 30x das specs corrigidas — resultado: ver abaixo
- [ ] 5. PR com CI verde, sem merge — commit/PR: —

## Resultado da repetição depois das correções
- 6 specs, `--repeat-each=30`, 8 workers, porta 8621, build limpo: 2.730 execuções, **1 falha** (`aluno-cardio-timer.spec.ts:64`, o teste do bloco 1: o tempo andou com o timer pausado). As outras 5 specs (inclusive `aluno-layout-treino:183`) zeraram as falhas (antes: 22 em 1.410).
- Tentativa de corrigir o `:64` com `page.clock.pauseAt` antes de iniciar o timer: **piorou** (10 de 10 falhas, o registro do bloco não era enviado, porque o envio depende de timer do relógio, que parado não corre). Revertida: o `:64` e o teste escuro ficam como estavam (70/70 e depois 210/210 em isolado, 8 workers). O `:64` fica como **intermitência conhecida sem causa provada** (1 em 4.400 sob carga de 8 workers); o `pauseAt` só vale no teste do bloco 2 (`:156`).
- Lição: nunca parar o relógio falso quando o app precisa de timer para sincronizar.

## Fora do escopo
- Varrer outras specs com `columnheader.all()` logo depois de `toBeVisible` (mesma corrida possível).

## O que ficou para trás
- Mesmo padrão de corrida (medir antes do primeiro `onLayout`) pode existir em outras specs de layout: varredura anotada em Pendências soltas.
