# Agenda: etapa 4 (mais completa)

Situação: Em andamento · Onde: branch `agenda-etapa4-22-12`, empilhada na etapa 3 · Atualizado: 22/12/2026

## Objetivo
A agenda passa a mostrar o que mais tem data na consultoria (cobrança, fim de contrato, aniversário, feriado), o
compromisso online ganha "Entrar", o aluno confirma presença e a equipe se vê por cor.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Agendas extras | Desligadas por padrão; preferência por aparelho | Gustavo (pedido) |
| 2 | Fim de contrato | Último dia do período atual do contrato ou plano; mensal que renova sozinho não aparece | Claude, a confirmar |
| 3 | Feriados | Só os nacionais; sem Carnaval, Corpus Christi, estaduais ou municipais | Claude, a confirmar |
| 4 | "Vou" / "Não posso" | Não muda a situação, não avisa o treinador, zera quando o início muda; vale até o horário começar | Claude, a confirmar |
| 5 | Agenda da equipe | `EQUIPE_LER` e sem a trava de "só os próprios alunos"; 8 cores, repetem acima de 8 pessoas | Claude, a confirmar |
| 6 | Migration | V220 provisória (renumerar no merge; acertar as duas contagens) | convenção do projeto |

## Passos
- [x] 1. API (V220, extras, link, confirmação) e app, com as correções da revisão · commit/run: — (sem commit). Verificado em 22/12: tsc e lint limpos, jest relacionado 13.298, e2e da agenda 249, mvn da área 221 (a única falha, a lista de migrations, corrigida e a classe rodada de novo).
- [ ] 2. Google Agenda: esperar a decisão sobre a proposta abaixo · commit/run: —

## Proposta: Google Agenda (nada implementado)

**Opção A, assinatura de calendário (.ics), só ida.** Cada membro gera um endereço secreto e o cola no Google Agenda
("De URL"). Não exige conta de desenvolvedor, credencial nem custo; serve também para Apple e Outlook. Limites: só
leitura, o Google atualiza quando quer (pode levar horas), e quem tiver o endereço lê (precisa poder revogar).

**Opção B, sincronização pela API do Google Calendar.** Cada membro conecta a própria conta (OAuth). O app cria uma
agenda separada ("Overtraining", escopo `calendar.app.created`) e grava nela criar, remarcar e cancelar, na hora. Só ida
na primeira versão (mudança feita no Google não volta). Exige: projeto no Google Cloud, tela de consentimento com
domínio e política de privacidade, client id e secret em variável de ambiente, token de renovação cifrado no banco e fila
de reenvio. App público que acessa dado de usuário passa pela verificação do Google (prazo dele; conferir no console se
o escopo é tratado como sensível). Custo da API: nenhum no plano padrão (limite de 600 pedidos por minuto por usuário;
o Google anunciou cobrança só no plano ampliado, acima de 1 milhão por dia, a partir de 01/04/2027).

**Dados de aluno que sairiam do app** (para o Google, nas duas opções). Proposta mínima: título "Compromisso" com o
tipo e o primeiro nome do aluno, data, hora, local e link da chamada. **Nunca**: observação, e-mail, telefone, saúde,
cobrança. Alternativa sem nenhum dado de aluno: título só com o tipo ("Consulta"). Nas duas opções a política de
privacidade do app precisa citar o envio.

**Sugestão:** começar pela A, sem nome de aluno; passar para a B só se o atraso da atualização incomodar.

Fontes (22/12/2026): developers.google.com/workspace/calendar/api/auth e .../guides/quota.

## Fora do escopo
- Volta de mudanças feitas no Google; aviso ao treinador quando o aluno responde; extras na busca.

## O que ficou para trás
- Fim de contrato mostra só o ciclo atual (`shortcut:` em `PagamentosDoAluno`).
