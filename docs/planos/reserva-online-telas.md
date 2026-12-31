# Reserva online: telas novas

Situação: Em andamento · Onde: branch `reserva-online-telas` · Atualizado: 29/12/2026

## Objetivo
Configurar a reserva online sem digitar formato em texto: cada dia da semana com interruptor e horários próprios, dias sem
atendimento num calendário e links em cartões, no computador e no celular. Só o app muda; a API e o banco são os da E6b.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Horários | Uma linha por dia: interruptor, trechos com início e fim, "+", total e copiar. Nada grava antes de "Salvar horários" | Gustavo, 29/12 (imagens aprovadas) |
| 2 | Ligar um dia vazio | Traz o horário do último dia editado; sem nenhum, 08:00 às 12:00 e 14:00 às 18:00. Desligar guarda os trechos até salvar | Gustavo, 29/12 |
| 3 | Dias sem atendimento | Gravam na hora, com os horários já salvos, sem tocar no que está sendo editado | Gustavo, 29/12 |
| 4 | Links | Folha com opções prontas e "Outra"; exemplo do dia pela mesma conta da API | Gustavo, 29/12 |
| 5 | Conflito de versão | Recarrega o que está salvo, avisa no cartão e mantém o que foi digitado | Gustavo, 29/12 |
| 6 | Colunas | Pela largura que a tela tem (não a da janela): três, duas ou abas | Execução |
| 6a | Altura em três colunas | Os cartões acabam na mesma base (`docs/design-e-front.md` 4.19, item 5); a imagem os mostrava com alturas diferentes | Execução |
| 7 | Dia no celular | Folha em tela cheia, não rota: o rascunho continua um só, com um só "Salvar horários" | Execução |
| 8 | Datas que já passaram | Somem da tela e saem do cadastro na próxima gravação de dias sem atendimento (o limite da API é de 100) | Execução |

## Passos
- [x] 1. Regra em `dominio/reservaOnline.ts` com teste — feito em 29/12, sem commit; prova local: `reservaOnline.test.ts`
- [x] 2. Tela em `treinador/reservaOnline/` (horários, dias sem atendimento, links, primeira vez) — feito em 29/12, sem commit; prova local: `reserva-online.spec.ts` inteira
- [x] 3. Atalho "Reserva online" na Agenda — feito em 29/12, sem commit; prova local: `reserva-online.spec.ts` inteira
- [x] 4. Ajuda, novidade, `docs/regras/app-agenda.md` e e2e `reserva-online.spec.ts` — feito em 29/12, sem commit; prova local: `reserva-online.spec.ts` inteira
- [ ] 5. Coordenação: gerar `novidades.ts`, `ajuda-do-assistente.json` e o PDF do guia; e2e ampla no GitHub — commit/run: —

## Fora do escopo
- API, banco e as páginas públicas (`/reservar/...`).

## O que ficou para trás
- Conferir no app nativo e com a API de verdade: só a web, com API simulada, foi conferida.
