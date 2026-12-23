# Google Agenda (só ida)

Situação: Em andamento · Onde: branch `google-agenda-23-12` (base `lote5`) · Atualizado: 23/12/2026

## Objetivo
Cada membro da equipe liga a própria conta do Google e passa a ver os compromissos em que é o responsável numa agenda
separada ("Overtraining") do Google Agenda, sem nome de aluno. É a opção B de `agenda-etapa4-22-12.md`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Caminho | API do Google Calendar, escopo `calendar.app.created`, só ida | Gustavo |
| 2 | Título do evento | Só o tipo (Consulta, Retorno, Avaliação, Compromisso); nunca nome de aluno, observação, e-mail, telefone, saúde ou cobrança | Gustavo |
| 3 | O que vai | Data, hora, local e link da chamada (mínimo da proposta); o local é texto livre da equipe | proposta aprovada |
| 4 | O que vai para a agenda | Só compromisso em que o membro é o responsável. Evento pessoal e retorno de interessado não vão (título é texto livre) | Claude, a confirmar |
| 5 | Ao ligar | Copia os compromissos futuros não cancelados | Claude, a confirmar |
| 6 | Cancelar, excluir, trocar de responsável | O evento sai do Google de quem não é mais o responsável | Claude |
| 7 | Desconectar | Apaga a agenda "Overtraining" no Google (senão ficaria parada no tempo), revoga e apaga o token | Claude, a confirmar |
| 8 | Onde conecta | Só na web (o Google só devolve para endereço https): o app do celular mostra a situação e desconecta | Claude, a confirmar |
| 9 | Retorno do Google | Tela web `{APP_URL}/treinador/google-agenda`, concluída por chamada **autenticada**: o `state` só vale para o mesmo usuário e consultoria, por 10 min, uma vez | Claude |
| 10 | Chave | `TREINOS_GOOGLE_AGENDA_HABILITADO` (desligada: depende de segredo); sem ela nada aparece e as rotas dão 503 | convenção |
| 11 | Fila | Gatilho em `compromisso` marca o que mudou; o job lê o estado atual e grava ou apaga (idempotente; id do evento = id do compromisso) | Claude |
| 12 | Migration | V700 provisória (renumerar no merge; acertar as duas contagens) | convenção |
| 13 | Termos | `Termos.VERSAO` = 2026-12-23, texto marcado [REVISAR COM ADVOGADO] (pede novo aceite de todos) | convenção do projeto |
| 14 | Suporte da Central | A sessão de suporte não conecta nem desconecta conta do Google | Claude |

## Passos
- [ ] 1. API (V700, OAuth, fila e job, privacidade, testes com Google de mentira) — commit/run: —; feito e testado local em 23/12 (classes das áreas com migration e arquitetura), sem commit
- [ ] 2. Tela `treinador/google-agenda`, cartão em Configurações, textos e e2e — commit/run: —; feito e testado local em 23/12 (typecheck, lint, jest, e2e da tela, agenda e configurações), sem commit
- [ ] 3. Gustavo: projeto no Google Cloud, tela de consentimento, verificação do Google e variáveis na VPS — commit/run: —

## Fora do escopo
- Volta das mudanças feitas no Google; eventos pessoais e retornos; conectar pelo app do celular.

## O que ficou para trás
- **Gustavo (passo 3):** no Google Cloud, criar o projeto, ativar a Google Calendar API, preencher a tela de consentimento
  (externa, app "Overtraining", política em `{APP_URL}/privacidade`, escopo `calendar.app.created`), pedir a verificação
  (em modo de teste o token vence em 7 dias: só usuários de teste) e criar o cliente OAuth "Aplicativo da Web" com o
  redirecionamento `{APP_URL}/treinador/google-agenda`. Na VPS: `TREINOS_GOOGLE_AGENDA_CLIENT_ID`, `_CLIENT_SECRET`,
  `_CHAVES` (`id:` + `openssl rand -base64 32`), `_CHAVE_ATIVA` e, por último, `_HABILITADO=true`; conferir se o compose da
  Central repassa as cinco variáveis.
- Texto de privacidade marcado [REVISAR COM ADVOGADO] (seção do Google Agenda).
- Confirmar as decisões 4, 5, 7 e 8.
- Nenhuma chamada real ao Google foi feita: falta um teste com conta real depois do passo 3.
- O local do compromisso é texto livre: se a equipe escrever um nome ali, ele vai ao Google.
