# Modo do editor: padrão da consultoria e preferência na conta

Situação: **Plano, sem código** (aguarda o ok do Gustavo) · Onde: branch `modo-simples-do-editor` (continuação de `modo-simples-do-editor.md`; sem push) · Atualizado: 02/12/2026

Origem: revisão do Gustavo sobre o relatório do Simples × Avançado (02/12), itens 3.1 e 3.2. Base: `origin/main` `1ed1b0d3` (última migration no main: V131).

## Objetivo
1. **Padrão da consultoria** ("Modo padrão do editor de treino"): hoje, para quem nunca escolheu, o editor aberto direto e o treino importado caem no Avançado (D6 do plano principal), e o treinador iniciante abre um treino existente e vê a tabela completa. Passa a existir uma opção da consultoria.
2. **Preferência na conta**: hoje `modoDoEditor` mora no aparelho (AsyncStorage `treinos:<usuarioId>:preferencias`), então quem escolhe Simples no computador abre Avançado no celular. Passa a morar na conta.

O modo continua **fora do JSON do treino**: nada de "este treino é simples".

## Regra nova (substitui a ordem de `useModoDoEditor`)
1. `?modo=simples|avancado` no endereço
2. preferência da pessoa (da conta; nula = nunca escolheu)
3. padrão da consultoria
4. Avançado (quando a API não traz o padrão)

Regra pura `modoDoEditorEfetivo({ url, pessoa, consultoria })` em `app/src/dominio/preferencias.ts` (ou `modoSimples.ts`), com jest nos quatro níveis e nos valores inválidos. A Saraiva Team fica com o padrão **Avançado**: nada muda para ela.

## Decisões a confirmar (com a proposta)
| # | Decisão | Proposta |
| --- | --- | --- |
| P1 | Consultorias **novas** nascem com qual padrão? | **Simples** (é o iniciante o motivo do pedido). Existentes e a Saraiva ficam Avançado pela migration. |
| P2 | "Novo treino" para quem nunca escolheu | Pré-marca o **padrão da consultoria** (hoje é Simples fixo); o selo "Recomendado" continua no Simples. Na Saraiva abriria Avançado pré-marcado. |
| P3 | Quem altera o padrão da consultoria | Quem já altera a marca: administrador com `PERM_MARCA_ALTERAR` (a regra do `PUT /consultoria/marca`). Quem edita treino só lê. |
| P4 | Aluno | Não tem modo do editor; a coluna só vale para `TREINADOR`. |
| P5 | "Restaurar padrão" em Aparência e preferências | Limpa também a preferência na conta (volta a nula). |
| P6 | Migration | **Uma só**, com as duas colunas. |

## Migration
- **Número provisório V134.** A frente `restricoes-do-aluno` (lote-02) já tem V132 e V133 no worktree dela; o main termina na V131 (a V127 está livre, mas sem `outOfOrder` ela não serve). Renumerar no merge, conforme a ordem de entrada, e acertar as contagens em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`.
- SQL (sem migration em Java, sem backfill, sem id da Saraiva):
  - `consultoria.modo_do_editor varchar(10) NOT NULL DEFAULT 'AVANCADO'` com `ck_consultoria_modo_do_editor` (`SIMPLES` ou `AVANCADO`). Toda consultoria existente fica Avançado.
  - `usuario.modo_do_editor varchar(10) NULL` com `ck_usuario_modo_do_editor` (nulo ou um dos dois). Nulo = nunca escolheu.
- Consultoria nova com Simples (P1): `CriacaoDeConta.criarTreinador` grava `SIMPLES` explicitamente (o DEFAULT da coluna continua `AVANCADO`, para a migration não mudar ninguém).

## API
**3.1 Padrão da consultoria**
- `Consultoria.modoDoEditor` (campo, leitura, `definirModoDoEditor`) e `ConsultoriaResponse.modoDoEditor` (vai em `GET /consultoria`, que treino, dieta, modelo e marca já podem ler).
- `PUT /consultoria/marca` ganha `modoDoEditor` opcional, no mesmo padrão parcial de `alunoTrocaLivre` (ausente mantém; valor fora de `SIMPLES`/`AVANCADO` = 422 `MARCA_INVALIDA` no campo, sem repetir o valor). `MarcaService.alterarMarca` grava e audita `CONSULTORIA_MODO_DO_EDITOR_ALTERADO` (resumo fixo; espelho em `acoesAuditoria.ts`).
- Permissão: a de hoje do `PUT /marca` (`PERM_MARCA_ALTERAR` + `exigirAdministrador`). Nenhuma permissão nova no catálogo.

**3.2 Preferência da conta**
- `GET /eu` ganha `modoDoEditor` (só treinador; aluno recebe nulo), então o valor chega no login sem requisição a mais.
- `PUT /eu/modo-do-editor {modoDoEditor: "SIMPLES"|"AVANCADO"|null}` (`hasRole('TREINADOR')`, só o próprio usuário, sem permissão extra), no molde de `/eu/preferencias-de-push`. Sem auditoria (preferência pessoal, sem dado sensível). Anonimizar ou excluir o usuário leva a coluna junto.

## App
- `ui/PreferenciasDoApp`: a linha "Modo do editor de treino" passa a gravar na conta; "Escolher a cada treino novo" vira **"Usar o padrão da consultoria (Simples)"** (mostra o valor atual do padrão).
- Marca › Metodologia, ao lado de "Trocar por qualquer exercício" (`TrocaLivreDoAluno`): linha **"Modo padrão do editor de treino"** (Simples · Avançado) com a frase "Vale para quem ainda não escolheu o próprio modo." Só com a permissão de alterar a marca; sem ela, leitura.
- `useModoDoEditor` usa a regra nova; `FolhaNovoPlano` pré-marca conforme P2.
- **Sincronização da preferência**: o AsyncStorage continua como cache (o app abre sem internet). Ao entrar, o valor do servidor vence. Mudança local tenta o `PUT`; se falhar (offline), fica marcada como pendente e reenvia no próximo boot. **Subida única** do que já está nos aparelhos: se a conta está nula e o aparelho tem escolha, o app sobe a do aparelho uma vez. `shortcut:` sem relógio de conflito, o último `PUT` vence; dois aparelhos mudando offline ao mesmo tempo ficam com o último a sincronizar.
- O resto das preferências (tema, leitura, layout) continua por aparelho.

## Risco para o app já instalado
- **App antigo + API nova**: ignora o campo novo em `GET /consultoria` e em `GET /eu`; nunca manda `modoDoEditor` no `PUT /marca` (ausente = mantém); continua com a preferência local. Sem quebra.
- **App novo + API antiga** (OTA antes do deploy da API): o campo vem ausente e o app trata como Avançado; o `PUT /eu/modo-do-editor` daria erro, que o app engole e mantém o local. Por isso a ordem é **API primeiro, OTA depois**. A conferir ao implementar: se a API antiga recusa campo desconhecido em `MarcaRequest` (o app só manda `modoDoEditor` quando a pessoa mexe nessa linha).
- Nada nativo muda: entrega por OTA.
- Dado: sem tabela nova, sem dado sensível; a coluna da consultoria tem `DEFAULT`, então a migration é leve e idempotente na prática (adicionar coluna com default constante).

## Passos (ondas, quando aprovado)
1. **API** (`executor`): migration provisória, `Consultoria`/`Usuario`, DTOs, `MarcaService`, `EuController`, `CriacaoDeConta`, auditoria e espelho `acoesAuditoria.ts`, contagens de migration. Testes: `ModoDoEditorDaConsultoriaIntegrationTest` (default Avançado, `PUT` parcial ausente mantém, inválido 422, sem permissão 403, isolamento entre consultorias, auditoria, consultoria nova nasce Simples), `ModoDoEditorDaContaIntegrationTest` (nulo, troca, `null` limpa, inválido 422, aluno 403, só o próprio usuário), `ChavesPadrao…`/`ArquiteturaTest` se tocados. `mvn verify`.
2. **Regra pura** (`executor`): `modoDoEditorEfetivo` + jest nos quatro níveis.
3. **Telas** (`executor-front`): Marca, Aparência e preferências, Novo treino, `useModoDoEditor`, sincronização no `TemaProvider`. Capturas em 1366 e 390, claro e escuro.
4. **Integração**: tsc, lint, jest, e2e das telas (`editor-modo-simples`, `novo-treino-modo`, `aparencia-e-preferencias`, `marca-*`) e a suíte inteira (toca `TemaProvider`/preferências, peça compartilhada) com no máximo 2 builds ao mesmo tempo.

## Fora do escopo (continua para depois)
- Selo e filtro Simples/Avançado nas listas de Semanas de treino e Dias de treino.
- Esconder "Receitas de séries" e "Metodologias" quando o padrão da consultoria for Simples.
- Modo simples na dieta.
- Arrastar a aba da sessão e "Mover para…" (D8 do plano principal).

## Pendências
- Respostas de P1 a P6.
- Confirmar com a gusta-ec a ordem das migrations (V132 e V133 da frente de lesões e alergias) antes de fixar o número.
