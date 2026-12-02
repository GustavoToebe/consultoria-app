# Agenda do Início mostra o mês (lote-03-12)

Situação: Pronto para subir junto do PR da soma parcial (ver `soma-parcial-lista-e-inicio-03-12.md`) · Onde: branch `agenda-mes-03-12` (worktree `consultoria-app-agenda-mes`, saída da `origin/main` 20fc691b, rebaseada em 03/12 na `origin/main` 1ed1b0d3 sem conflitos) · Atualizado: 01/12/2026

Fonte: pedido do Gustavo em 01/12/2026 (conversa, "LOTE-03-12"). Validade: vale enquanto `dominio/agendaDoInicio.ts`, `treinador/painel/CartaoAgendaDoInicio.tsx` e `useAgendaDoInicio.ts` não mudarem; confira o commit da base. **Nada sobe sem o ok do Gustavo.**

## Objetivo
O cartão "Agenda" da página inicial do treinador deixa de mostrar "Próximos 14 dias" e passa a mostrar o MÊS, no estilo do widget de agenda do celular.

## Decisões (pedido do Gustavo, 01/12)
| # | Decisão | Valor |
| --- | --- | --- |
| D1 | Janela | cabeçalho com o nome do mês ("Dezembro") e todos os dias com compromisso de hoje até o fim do mês |
| D2 | Hoje | o dia de hoje sempre aparece; vazio mostra "Nada agendado" |
| D3 | Virada do mês | nos últimos 7 dias do mês, continua no mês seguinte com o cabeçalho dele ("Janeiro"), como o widget |
| D4 | Tela | rolagem dentro do cartão (altura máxima); mesma estética de hoje (coluna do dia à esquerda, barra colorida do tipo, horário com o formato do lote-01-12); "Ver agenda completa" continua |
| D5 | Aparelhos | celular e PC, claro e escuro, com e2e e capturas |
| D6 | Fuso | conferir se a hora mostrada é a de Brasília (America/Sao_Paulo) no cartão do Início, na Agenda completa e no app do aluno: no print do Gustavo os compromissos apareciam às 02:00–03:00 e 04:30–05:30. Se estiver 3 h adiantada, é defeito de fuso (corrigir com teste), não de formato |

## Passos
- [ ] 1. Plano e README (coordenador) — commit: —
- [ ] 2. T-001 fuso: auditoria da hora mostrada (API e app, treinador e aluno) e correção com teste, se houver defeito — commit: —
- [ ] 3. T-002 cartão do mês: regra pura em `dominio/agendaDoInicio.ts` com teste, janela em `useAgendaDoInicio.ts`, cartão em `CartaoAgendaDoInicio.tsx`, e2e e capturas (claro/escuro, celular e PC) — commit: —
- [ ] 4. Verificação (tsc, lint, jest, e2e das telas tocadas; `mvn` só se a API mudar) e relatório — commit: —

## T-002: limite exato da janela e decisões da tela (executor-front, 01/12, base 219ae55a, sem commit)
- **Janela** (`periodoDaAgendaDoInicio`, `dominio/agendaDoInicio.ts`): de hoje (Brasília) ao último dia do mês. Nos **7 últimos dias do mês** (do último − 6 ao último, inclusive: 25 a 31/12, 24 a 30/11, 23 a 29/02/2028, 22 a 28/02/2027), vai ao **último dia do mês seguinte** (25/12 → 31/01/2027). Maior janela: 38 dias (25/12 → 31/01), dentro do teto de 62 dias de `/agenda/compromissos` e `/agenda/eventos` (`AgendaService.JANELA_MAXIMA_DIAS`). As chaves de cache levam `de` e `ate`.
- **Meses:** o mês de hoje sempre aparece (com hoje, mesmo vazio: "Nada agendado"); o mês seguinte só aparece com algo. Mês de outro ano leva o ano ("Janeiro de 2027", regra que já existia). Sem corte em 8 e sem total escondido.
- **Vazio:** hoje com "Nada agendado" e, abaixo da lista, "Nada mais até 31 de dezembro", a nota do filtro e o "Marcar na agenda" (como antes).
- **Rolagem:** só a lista rola (altura máxima de 440 px, `ScrollView` com `nestedScrollEnabled`; na web `role="region"` "Agenda de hoje a 31 de dezembro", entra no Tab e rola pelo teclado, `overscroll-behavior: contain`). O aviso de falha parcial fica acima e o "Ver agenda completa" (nome acessível "Ver agenda completa: N itens até 31 de dezembro") abaixo, sempre à vista.
- **Faixa:** sem frase de período (`PERIODO_DA_AGENDA_DO_INICIO = null`); com "Só os meus", a faixa diz só "Só os meus alunos".
- **Limite conhecido (resolvido em 03/12 por `aniversarios-ate-o-fim-do-mes-03-12.md`: a API passou a aceitar 0 a 38 dias e o cartão pede até o fim da janela, no máximo 31):** `GET /alunos/aniversariantes` só aceitava 0, 3, 7 ou 15 dias. O cartão continua pedindo 15 e mostra os aniversários até hoje + 14 (como antes); o aniversário depois disso só aparece quando entra nos 15 dias. Para mostrar o mês inteiro, a API precisa aceitar o período da janela (muda o contrato).
- **Para o coordenador (arquivos fora da T-002):**
  - `app/src/dominio/painelDoInicio.test.ts:564`: `periodo: 'Próximos 14 dias'` passa a `periodo: null` (o teste falha até a troca).
  - `app/src/dominio/painelDoInicio.ts:62` (descrição do bloco na edição) e o comentário da linha 811: "dos próximos 14 dias" → "de hoje ao fim do mês".
  - Ajuda (`app/src/ajuda/conteudo.ts:132`, "Agenda no Início"), texto proposto: "O bloco **Agenda** mostra o mês, como o widget de agenda do celular: de hoje até o fim do mês, agrupado por dia (hoje fica marcado num círculo e aparece sempre, com "Nada agendado" quando não há nada). Nos últimos 7 dias do mês, a lista continua no mês seguinte. Entram os compromissos com alunos (com o nome do aluno, ou "3 alunos", e a situação), os seus eventos pessoais e os aniversários dos próximos 15 dias; cada item tem a cor da sua agenda, e os aniversários têm o bolo. Os outros dias sem nada não aparecem; a lista rola dentro do cartão, e **Ver agenda completa** abre a Agenda.\n\nTocar num item abre o mesmo resumo da tela Agenda (veja "Abrir um item" em Agenda presencial). O **+** da faixa cria um compromisso ou um evento, e o funil escolhe de quem são os compromissos e quais agendas aparecem."
  - `docs/design-e-front.md` 4.17, "Cartão Agenda do Início em lista": trocar "próximos 14 dias, até 8 itens, … dia sem nada some, sem rolagem dentro do cartão" e "Sem nada: Nada marcado nos próximos 14 dias" pela regra acima (mês no cabeçalho, hoje sempre, virada nos 7 últimos dias, rolagem interna de 440 px).

## Fora do escopo
Agenda completa e editor (só o cartão do Início); paginação (lote-03-12 à parte).

## O que ficou para trás
(a preencher na entrega)

## Fuso (T-001)
Fonte: auditoria de 01/12/2026 na worktree (base 20fc691b, sem commit). Vale enquanto `AgendaService.inicioEmBrasilia`/`hora`, `agendaPresencial.horaEmBrasilia`/`instanteDeBrasilia` e o uso de `hora`/`horaFim` da API nas telas não mudarem.

**Veredito: não há defeito de fuso.** A hora mostrada é a de Brasília nos três lugares, com o aparelho em qualquer fuso.
- API: a entrada (data + hora de Brasília) vira `Instant` só por `AgendaService.inicioEmBrasilia` (`ZonedDateTime` com `Fuso.BRASILIA`), na criação, na série, na edição/remarcação e nos eventos (`EventoAgendaService`, dia inteiro = começo do dia em Brasília); a saída `data`/`hora`/`horaFim` sai de `atZone(Fuso.BRASILIA)`. Nenhuma rota aceita instante vindo do cliente. Colunas `timestamptz` (compromisso) e `date` + `time` (evento). O aviso ao aluno copia o `inicio` do compromisso. Nada fora de `agenda/` formata a hora do compromisso (WhatsApp sem hora; o único `to_char` é do contrato, já em São Paulo).
- App: o cartão do Início e a agenda completa escrevem `hora`/`horaFim` da API; a posição na grade, o dia e o aviso do aluno (`paraFazer.textoDoAviso`) usam `horaEmBrasilia`/`instanteDeBrasilia` (deslocamento fixo de -3 h; o Brasil não tem horário de verão desde 2019). O clique na grade dá a hora pela posição, sem `Date`. `formatos.dataHoraParaTela` usa o fuso do aparelho, mas não é chamado pela Agenda (só "Enviada em", "Válido até" etc.).
- Lacuna que escondia isto: o jest fixa `TZ=America/Sao_Paulo` (`jest.global.js`) e o Playwright `timezoneId: 'America/Sao_Paulo'`; nenhum teste do app rodava noutro fuso.

**De onde vieram 02:00–03:00 e 04:30–05:30 (hipótese):** o "Criar" sugere a próxima meia hora do relógio de Brasília (`agendaCriacao.horarioSugerido`) e a duração padrão é 60 min: quem abre "Novo compromisso" por volta de 01:3x e de 04:0x e salva sem mexer na hora grava exatamente esses horários (os dois prints têm 60 min começando em :00 e :30). Confirmação (coordenador ou Gustavo, no banco): comparar `compromisso.criado_em` (ou o `CRIADO` de `compromisso_historico`) com `inicio` desses compromissos; criado até ~30 min antes do início confirma.

**Testes de regressão (novos):**
- `app/src/dominio/agendaFuso.test.ts` (jest, ambiente `ambienteComFuso.apoioTeste.js`, que troca o `TZ` do processo de verdade; guarda confere que o aparelho não está em -3 h): compromisso das 05:00 de Brasília em UTC, Tóquio e Nova York: grade (minuto 300), dia, texto "05:00 – 06:00" da agenda, evento com horário e dia inteiro, aba do aluno e aviso "Novo compromisso: 10/12 às 05:00". 15 ✅.
- `app/e2e/agenda-fuso-03-12.spec.ts` (Playwright com `timezoneId: 'UTC'`): Início do treinador (só pelo nome acessível "das 5h às 6h", para valer com o cartão do mês da T-002), agenda completa (dia) em 1280 e 390, Início do aluno (aviso e "Seus compromissos"); "08:00" não aparece. 5 ✅.
- API sem teste novo: `AgendaFusoTest` (JVM em Tóquio) rodado nesta auditoria pela fila, 3 ✅; `AgendaPresencialIntegrationTest.horarioDeBrasiliaPertoDaMeiaNoiteEConflitoDoResponsavel` e `AvisosDeCompromissoIntegrationTest` já cobrem a ida e volta pelo banco, mas não foram rodados aqui.
- Não conferido: aparelho Android/iOS real e os dados de produção (a confirmação acima).
