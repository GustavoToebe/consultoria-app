# Aniversários no cartão Agenda até o fim do mês (API de 0 a 38 dias, 03/12)

Situação: Em andamento (CI e subida com o ok do Gustavo, "sobe com o mesmo ok", 03/12) · Onde: branch `aniversarios-ate-o-fim-do-mes` (worktree `consultoria-app-agenda-mes`, saída da `origin/main` e7763275) · Atualizado: 03/12/2026

Fonte: pedido do Gustavo na conversa (03/12): o cartão Agenda mostra o mês, mas os aniversários paravam em 15 dias porque `AniversariantesService.JANELAS` só aceitava 0, 3, 7 ou 15. Continuação de `agenda-mes-03-12.md`. Validade: vale enquanto `AniversariantesService.DIAS_MAXIMOS` e `dominio/agendaDoInicio.diasDosAniversariosDaAgenda` não mudarem.

## Decisões
| # | Decisão | Valor |
| --- | --- | --- |
| D1 | API | `GET /alunos/aniversariantes?dias=` aceita qualquer inteiro de 0 a 38; fora disso (negativo, 39, texto, vazio) 400 `DIAS_INVALIDOS`, "Escolha de 0 a 38 dias." Sem migration, sem mudança de permissão (`ALUNO_LER`) nem de resposta (só nome, dia e mês, nunca o ano) |
| D2 | Cartão Agenda | pede `diasDosAniversariosDaAgenda(hoje)`: dias de hoje ao fim da janela do cartão (no máximo 37, nos 7 últimos dias do mês); a chave do cache leva os dias |
| D3 | Teto | 38 (pedido do Gustavo, 03/12, depois de começar em 31): cobre a maior janela do cartão (25/12 a 31/01 = 37 dias); `AniversariantesService.DIAS_MAXIMOS` e `MAXIMO_DE_DIAS_DOS_ANIVERSARIOS` mudam juntos |
| D4 | Bloco Aniversários do Início | não muda: segue oferecendo 0, 3, 7 e 15 dias (`OPCOES_DIAS_ANIVERSARIO`) |

## Evidência
Preenchida na entrega (testes, CI, deploy e OTA).
