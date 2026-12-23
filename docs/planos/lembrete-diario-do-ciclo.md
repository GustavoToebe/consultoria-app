# Lembrete diário de registro (ciclo)

Situação: Em andamento (implementado, sem commit) · Onde: branch lembrete-ciclo-22-12 · Atualizado: 22/12/2026

Fonte: decisão do Gustavo de 27/11 ("Ciclo menstrual: pode ficar ligado, mas o push para a aluna é genérico ('Lembrete: registre seu dia no app'), sem mencionar ciclo. A aluna desliga em Conta › Notificações.") e aprovação de 22/12 (o congelamento até 01/12 venceu). Base conferida em 22/12 sobre `cba44c28a`.

## Objetivo
A aluna que usa o acompanhamento do ciclo e ainda não registrou o dia recebe às 20h de Brasília um único push genérico, "Lembrete: registre seu dia no app". O push não diz nada sobre ciclo nem sobre saúde. Ela pode desligar o lembrete sem perder o aviso de compromisso.

## O que mudou de 28/11 a 22/12 (conferido no código)
- `ck_push_envio_tipo` já tem seis tipos (V122 `NOTA_NO_TREINO`, V141 `COBRANCA_ATRASADA` e `ACESSO_PAUSADO`); o `PENDENTE` é único por `(consultoria, usuário, tipo, referencia)` com `reservado_por IS NULL`.
- Todo gancho de push grava também o item do sino (V173): o lembrete **não** grava (L9).
- A tela "Conta › Notificações" continua sem existir; o lugar segue sendo o cartão "Avisos no celular" (só no app do celular).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| L1 | Texto do push | título "Lembrete diário", corpo exato "Lembrete: registre seu dia no app", `data.tipo = "registro"` | Gustavo (texto), coordenação (título e código) |
| L2 | Nome do tipo na fila | `LEMBRETE_DIARIO` (genérico: a linha da fila e o log nunca dizem do que é o registro) | coordenação, 28/11 |
| L3 | Preferência da aluna | coluna nova `usuario.push_lembrete_diario boolean NOT NULL DEFAULT false` (opt-in da própria aluna); `push_atencao` não é reaproveitada | coordenação, 22/12 (substitui o padrão ligado de 28/11) |
| L4 | Horário | 20:00 de Brasília, fixo, numa constante única com `shortcut:` | pedido da coordenação |
| L5 | Onde fica o interruptor | segundo interruptor, "Lembrete diário de registro", no cartão "Avisos no celular" (Conta › Aparência e preferências), porque "Notificações" não existe | coordenação |
| L6 | Migration | número provisório **V320**, renumerado no merge para o próximo livre | coordenação |
| L7 | Auditoria da preferência | não audita. Como no registro do token, a linha diria "usa o ciclo" | proposta, a confirmar |
| L8 | Desligar o acompanhamento (desativar, apagar tudo, trocar o sexo) ou anonimizar | desliga também o lembrete; ligar o acompanhamento de novo não o traz de volta | execução, 22/12 (mais conservador), a confirmar |
| L9 | Item no sino | não grava: não deixa registro diário além da fila (que some em 7 dias) | execução, 22/12 (mais conservador), a confirmar |
| L10 | Consultoria suspensa | não recebe (como no reengajamento) | execução, 22/12 |

## Desenho (como ficou)
- **Migration `V320__lembrete_diario.sql`:** a coluna e o CHECK refeito (`DROP` + `ADD ... NOT VALID` + `VALIDATE`). Sai `quebra` no classificador: o deploy para a API (cerca de 1 min).
- **API (`push/`):** `TipoDePush.LEMBRETE_DIARIO`; `LembreteDiario` (rotina das 20h e a preferência); `PushRepositorio.enfileirarLembretes`/`lembreteAindaVale` (mesma condição); reconferência em `PushDoExpo`; `GET|PUT /aluno/preferencias-de-push` no `AlunoPushTokenController` (o `PUT` com `@ExigePush`).
- **App:** segundo interruptor no cartão "Avisos no celular" (com o aviso ligado e `lembreteDisponivel`), texto na Ajuda do aluno (sai com o ciclo desligado).
- **Testes:** `LembreteDiarioIntegrationTest`, `PushUnitarioTest.lembreteDiarioEhGenericoDoNomeAoCodigo`, jest do interruptor e da Ajuda. A regra está em `docs/regras/api-integracoes-e-plataforma.md`.

## Passos
- [x] 0. Teste do lado da aluna do interruptor de hoje (`InterruptorDeAvisoNoCelular.test.tsx`, 5 casos): commit/run: — (sem commit, leva 3)
- [x] 1. Migration V320 (provisória) + contagens: commit/run: — (sem commit)
- [x] 2. API: tipo, rotina, rota da preferência, conferência no envio e testes: commit/run: — (sem commit)
- [x] 3. App: interruptor "Lembrete diário de registro" e jest: commit/run: — (sem commit)
- [x] 4. Ajuda (aluno) e `docs/regras/`: commit/run: — (sem commit)
- [ ] 5. Gerar os guias em PDF na integração (`node scripts/guias/gerar.mjs`) e conferir o interruptor num aparelho: commit/run: —

## Fora do escopo
- Horário escolhido pela aluna, lembrete por tipo de registro e tela "Notificações" própria.

## O que ficou para trás
- Passo 5. A entrada em "Pendências soltas" do README de planos é do coordenador.
