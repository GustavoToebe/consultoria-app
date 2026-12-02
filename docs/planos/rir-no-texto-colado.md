# RIR no texto colado ("Colar treino")

Situação: Planejando (plano, aguarda a conversa do Gustavo com o Saraiva) · Onde: main · Atualizado: 02/12/2026

## Objetivo
Hoje o leitor do "Colar treino" só entende o RIR com o número depois da palavra ("RIR 2"). Se o treinador escreve "2 RIR", o leitor não entende e põe o esforço padrão do tipo em silêncio. Na WS esse padrão é RIR 0, então o aluno recebe "até a falha". O leitor passa a aceitar os jeitos comuns de escrever. Quando o texto fala de esforço e o leitor não entende, a prévia mostra um aviso em vez de aplicar o padrão calada.

Código: `app/src/dominio/importarTreinoDeTexto.ts`.
- `lerSegmento`, l. 209 a 241: as regex do RIR e do RPE estão nas l. 213 e 214, a faixa válida nas l. 235 e 236.
- `montarSeries`, l. 433 a 435: põe o `esforcoInicial(tipo)` quando não há nada lido.
- `descreverSeries`, l. 850: escreve o "(RIR n)" da prévia.

O leitor só olha o trecho que vem depois do bloco `NxM`, até o próximo bloco (l. 709). Por isso o esforço vale por bloco.

## (a) O que o leitor aceita hoje
Os resultados vêm de um jest de teste avulso, rodado em 02/12 fora do repositório, com a metodologia padrão e a linha "1x8 WS <texto>". "Padrão do tipo" quer dizer: WS, Top set e Back off ficam com RIR 0; FS fica sem esforço.

| Texto | Resultado | Situação |
| --- | --- | --- |
| `RIR 2`, `RIR: 2`, `RIR=2`, `rir2`, `(RIR 1)`, `RIR 1 90s` | RIR 2 (ou 1) | aceito |
| `RPE 8`, `RPE 8,5`, `RPE 8.5` | RPE 8 / 8,5 | aceito |
| `RIR 2-3`, `RIR 2 a 3` | RIR 2 (primeiro número), sem aviso | parcial, calado |
| `RPE 7,25` | RPE 7 (trunca) | parcial, calado |
| `RIR 2 RPE 8`, `RPE 8 RIR 2` | só o RIR 2; o RPE some | parcial, calado |
| `0 RIR`, `falha`, `até a falha` | padrão do tipo | não reconhecido (na WS coincide com o padrão) |
| `2 RIR`, `2RIR`, `2 RIR 90s`, `1-2 RIR` | padrão do tipo (WS: RIR 0; `FS 2 RIR`: sem esforço) | **não aceito: o defeito** |
| `RIR - 2`, `RIR` sozinho | padrão do tipo | não aceito |
| `@8`, `@ 8` | padrão do tipo | não aceito |
| `RIR 11`, `RIR 12`, `RIR 90s` (lê 90), `RPE 0`, `RPE 11` | padrão do tipo (fora de 0 a 10 / 1 a 10) | não aceito, calado |
| `3x8 - 10 RIR` | repetições 8 a 10; o RIR some | não aceito: o bloco come o número |
| `2x4 FS RIR 2 + 2x6 WS` | FS RIR 2, WS RIR 0 | aceito, por bloco |

Os testes que existem hoje para isso estão em `importarTreinoDeTexto.test.ts`, l. 275 a 280.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Número antes da palavra | `N RIR` e `NRIR` (0 a 10) valem como `RIR N`; o mesmo para `RPE N` e `@N` (1 a 10, meio ponto) | proposta |
| D2 | Faixa (`1-2 RIR`, `RIR 2-3`, `RIR 2 a 3`) | Uma regra só para as duas ordens. Recomendado: usa o primeiro número **e** mostra um aviso ("RIR 1-2 lido como RIR 1"). Alternativa: não aplica nada e avisa. O `Esforco` só guarda um número | **aberta, Saraiva** |
| D3 | `falha` / `até a falha` | Vira RIR 0 explícito. Não vale para "sem falhar", "não falhar" e "longe da falha" | proposta |
| D4 | Esforço escrito e não entendido (`RIR` sozinho, `RIR 12`, `RIR 90s`, `RPE 11`, `RIR - 2`) | Aviso na prévia sempre. Recomendado: o esforço fica **vazio**. Alternativa: fica o padrão do tipo, com o aviso. O `validacaoDoTreino` não acusa WS sem RIR, então vazio publica sem RIR e sem alerta no editor | **aberta, Saraiva** |
| D5 | RIR e RPE juntos | Fica o RIR e aparece um aviso de que o RPE foi ignorado | proposta |

## (c) Regra de segurança
Quando o trecho de uma série tem esforço escrito (as palavras `rir`, `rpe`, `@` com número, `falha`) e o leitor não chegou a um valor válido, `montarSeries` chama o `aviso(...)` que já existe e não põe o padrão do tipo em silêncio (D4). O aviso diz o exercício e o texto, por exemplo: "“Agachamento livre”: não entendi o esforço “RIR 12”; confira no editor".

Não precisa de tela nova: `leitura.avisos` já aparece como `Alerta` em `treinador/treino/FolhaImportarDeTexto.tsx:105`. Sem esforço escrito, segue o padrão do tipo como hoje.

## (d) Arquivos, testes e riscos
- Arquivos:
  - `app/src/dominio/importarTreinoDeTexto.ts`: as regex do `lerSegmento`, a marca "esforço escrito e não lido", o aviso no `montarSeries` e o lookahead do `BLOCO`.
  - `importarTreinoDeTexto.test.ts`.
  - `FolhaImportarDeTexto.tsx` só se for preciso marcar a linha na prévia (não é o caso hoje).
- Testes (jest do leitor):
  - Todas as linhas da tabela (a) com o resultado novo.
  - O caso na prévia: `leitura.avisos` e `descreverSeries` mostram "(RIR 2)" para `2 RIR`.
  - Continuam verdes sem mudar: `unico('1x8 WS')` dá RIR 0 (l. 278); o `PLANO_COLADO` dá exatamente 1 aviso (l. 535), mesmo com "Faça até a falha" (l. 513), "0 RIR - Alta intensidade" (l. 520) e "sem falhar" (l. 423) nas linhas de instrução.
  - Rodar `npm run typecheck`, `npm run lint` e `npm test` em `app/`. Não precisa de e2e (só domínio, regra do AGENTS.md).
- Riscos:
  - `3x8 - 10 RIR`: o `BLOCO` (l. 161) lê "8 - 10" como faixa de repetições. O lookahead que já exclui `s|seg|min|%|kg` passa a excluir `rir|rpe` também.
  - `3x8 a 12 - WS RIR 1` e `2 x 10 RIR` não correm risco: o `lerSegmento` só vê o texto depois do bloco, então um `N RIR` não pega as repetições (conferido no teste avulso).
  - `falha` dentro de técnica ("Rest pause até a falha") vira RIR 0. É aceitável, mas fica no teste.
  - O aviso novo não pode disparar nas linhas de instrução. Elas não são trecho de série, mas o teste da l. 535 é que garante.

## Passos
- [ ] 1. Conversa do Gustavo com o Saraiva: fechar D2 e D4 (e confirmar D1, D3 e D5) — commit/run: —
- [ ] 2. `executor` (Sonnet): regex e aviso no leitor, com os testes da seção (d). Aceitação: a tabela (a) vira teste; nenhum esforço escrito cai no padrão sem aviso; os testes das l. 278 e 535 seguem iguais; typecheck, lint e jest verdes — commit/run: —
- [ ] 3. Sessão principal: conferir na tela "Colar treino" (web, 390 e 1280) que o aviso aparece, e marcar o README — commit/run: —

## Fora do escopo
- O RIR 0 padrão da WS: é a metodologia do Saraiva desde 05/11/2026, commit 391db4ea (conferido no git). Não muda aqui.
- "Usar semana" e as receitas/modelos com RIR no JSON: não passam pelo leitor de texto.
- Importação por planilha e importação assistida por IA.

## O que ficou para trás
- (nada ainda)
