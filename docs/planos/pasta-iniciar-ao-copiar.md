# Pasta: "Iniciar a pasta nova" ao copiar ou renovar

Situação: Em andamento (falta publicar) · Onde: PR #583 · Atualizado: 28/12/2026

## Objetivo
"Copiar para outro período" e "Renovar para o próximo ciclo" já podem publicar (ou agendar) a pasta nova no mesmo passo,
sem o treinador abrir a pasta e publicar depois.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Opção | "Iniciar a pasta nova" nasce desmarcada, sem lembrar; "Avisar o aluno" ligado; não entra em "Copiar de" nem em "Copiar pasta para outro aluno" | Gustavo (28/12) |
| D2 | Servidor | Campos opcionais em `POST /pastas/{id}/replicar`, uma transação, mesmo `publicarTudo`, hoje/futuro no dia de Brasília; sem migration | Gustavo (28/12) |
| D3 | Pasta sem plano | 409 `PASTA_SEM_PLANOS` (código novo): nunca finaliza a origem sem publicar nada | Claude |
| D4 | Toque duplo e reenvio | Travado na tela; no servidor, com "Finalizar" marcado, origem já concluída = 409 `PASTA_JA_FINALIZADA` (origem travada). Sem "Finalizar", a API não deduplica (pediria chave de idempotência e migration) | Claude e revisão |
| D5 | Renovar | O botão do painel vira "Renovar e iniciar" ou "Renovar e agendar" com a opção marcada; recusa e erro ficam dentro do painel | Claude |
| D6 | Lista | A linha da pasta ganha o selo "Vigente" (o pedido cita Vigente, Agendado ou Rascunho na lista; antes só a Folha mostrava) | Claude, a confirmar |
| D7 | Menu ⋯ | "Copiar para outro período" e "Renovar" deixam de prometer só rascunho (revê o texto de D1 de `pedidos-saraiva-01-12.md`) | Claude, a confirmar |
| D8 | Origem agendada | "Iniciar" com "Finalizar" cancela o `liberarEm` dos planos da origem | Revisão |

## Passos
- [x] 1. API, tela (`treinador/IniciarPastaNova.tsx`, `dominio/iniciarAoCopiar.ts`), Ajuda, regras e novidade: sem commit; verdes em 28/12: classes Java da área, jest relacionado, typecheck e eslint dos arquivos (as correções da revisão, D4 e D8, ainda sem rodar a classe Java: fila de testes sem vaga)
- [x] 2. e2e `folha-da-pasta`, `pasta-periodo` e `ficha-resumo-em-cartoes`: 123/123 em 28/12, depois que a CI do PR #583 achou 3 testes errados no spec (a tela não mudou); capturas a 390px conferidas
- [ ] 3. PR e publicação (lote)

## Fora do escopo
- Peso "Desde o começo" (parte 2 do mesmo pedido, outra frente).

## O que ficou para trás
- Aluno que treina sem internet antes da data da pasta agendada e só sincroniza depois da liberação: a origem já não é a
  atual e foi finalizada antes do treino, então a trava da pasta concluída (D6 de `pedidos-saraiva-01-12.md`) recusa o
  registro. Vale decidir se "Finalizar" junto com o agendamento deve valer pela data da liberação. Decisão do Gustavo.
