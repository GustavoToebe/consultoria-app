# Formato da hora na Agenda

Situação: Em andamento · Onde: branch agenda-hora-01-12 (saída da main be46ab01), sem commit · Atualizado: 01/12/2026

## Objetivo
O intervalo do compromisso e do evento aparecia como "02:00–03:00", em Geist Mono, no Início, na agenda completa e no balão. Agora aparece "02:00 – 03:00" na fonte normal da linha, com algarismos tabulares, igual em todo lugar. O leitor de tela diz "das 2h às 3h".

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| H1 | Separador do intervalo | Espaço, travessão de intervalo (U+2013), espaço. O projeto não tinha espaço fino em uso | Gustavo, 01/12 |
| H2 | Fonte | A da linha (sem mono), `fontVariant: ['tabular-nums']`. Contraria `docs/design-e-front.md` (Geist Mono em "12:30" e no horário do bloco), que o integrador atualiza | Gustavo, 01/12 |
| H3 | Sem fim | Só o início ("02:00"). Falado: "às 2h" ("à 1h") | Executor, pelo pedido |
| H4 | Passa da meia-noite | Escrito: só o texto ("23:00 – 00:30"; saiu o "(termina no dia seguinte)" da lista e do cartão do aluno). Falado: continua dizendo "do dia seguinte" (D18, 03/11) | Gustavo, 01/12 (escrito); D18 (falado) |
| H5 | Função única | `dominio/horarioDaAgenda.ts` (`textoDoIntervalo`, `intervaloPorExtenso`, `SEPARADOR_DO_INTERVALO`); `horarioNoRotuloDoCompromisso` saiu do `agendaLegivel` | Executor |

## Passos
- [x] 1. Função única e teste jest (`horarioDaAgenda.test.ts`). Todos os lugares com intervalo passam por ela — commit/run: —
- [x] 2. Fonte normal e tabular no bloco (Início e grade), na linha "quando" do balão e no cartão do aluno; nome acessível "das 2h às 3h" no balão e no cartão do aluno — commit/run: —
- [x] 3. Specs e2e com o formato antigo ajustados; `capturas-agenda-hora-01-12.spec.ts` (só com `CAPTURAS_PASTA`). Em 01/12, os 6 specs e as capturas passaram: 119 de 119. Capturas em `Documents\capturas\agenda-hora-01-12\antes` e `\depois` — commit/run: —
- [ ] 4. Integração: atualizar `docs/design-e-front.md` (linhas 132 e 1149) e a regra de tipografia do `AGENTS.md` sobre a hora da agenda — commit/run: —

## Fora do escopo
- Outros formatos de hora (aniversário, histórico "Hoje, 30/11 · 14:05", atualização, avisos "05/11 às 09:00") não mudam.
- O lembrete local não leva hora (P7). O push do servidor não monta intervalo. Não há PDF de agenda.

## O que ficou para trás
- A linha da agenda completa (`ui/LinhaDaLista`, peça compartilhada) não tem algarismos tabulares nem nome acessível próprio no título. O botão "Abrir" já diz o horário por extenso.
