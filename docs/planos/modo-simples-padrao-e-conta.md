# Modo do editor: padrão da consultoria e preferência na conta

Situação: **Implementado em 02/12, só local** (API `3dd2a578`, regra e sincronização `c1545850`, telas `af93db68`; sem push; aguarda o ok escrito do Gustavo para o PR) · Onde: branch `modo-simples-do-editor` (continuação de `modo-simples-do-editor.md`; sem push) · Atualizado: 02/12/2026

Origem: revisão do Gustavo sobre o relatório do Simples × Avançado (02/12), itens 3.1 e 3.2, e as decisões P1 a P6 e os pontos 3.1 a 3.3 da segunda revisão do mesmo dia. Base: `origin/main` `1ed1b0d3` (última migration no main: V131).

## O que mudou nesta revisão
- **P1 a P6 decididas** (tabela abaixo). P2 mudou: o selo "Recomendado" depende só do padrão da consultoria.
- **P5 ganhou texto obrigatório**: o botão e a confirmação de "Restaurar padrão" dizem que a pessoa volta a seguir o padrão da consultoria.
- **3.1** (app antigo salvando a Marca) e **3.2** (mudança feita offline) viraram garantias com teste (seções "Garantias").
- **3.3**: o padrão da consultoria **não** fica em Marca › Metodologia; proposta de cartão próprio em Configurações › Consultoria ("Editor de treino").
- Fora deste plano, já feito no código em 02/12: a regra do que é simples mudou (D19 do plano principal): RIR, RPE e observação da série em qualquer série tornam o exercício Avançado.

## Objetivo
1. **Padrão da consultoria** ("Modo padrão do editor de treino"): hoje, para quem nunca escolheu, o editor aberto direto e o treino importado caem no Avançado (D6 do plano principal), e o treinador iniciante abre um treino existente e vê a tabela completa. Passa a existir uma opção da consultoria.
2. **Preferência na conta**: hoje `modoDoEditor` mora no aparelho (AsyncStorage `treinos:<usuarioId>:preferencias`), então quem escolhe Simples no computador abre Avançado no celular. Passa a morar na conta.

O modo continua **fora do JSON do treino**: nada de "este treino é simples".

## Regra (substitui a ordem de `useModoDoEditor`)
1. `?modo=simples|avancado` no endereço
2. preferência da pessoa (da conta; nula = nunca escolheu)
3. padrão da consultoria
4. Avançado (quando a API não traz o padrão)

Regra pura `modoDoEditorEfetivo({ url, pessoa, consultoria })` em `app/src/dominio/preferencias.ts`, com jest nos quatro níveis e nos valores inválidos. A Saraiva Team fica com o padrão **Avançado**: nada muda para ela.

## Decisões (Gustavo, 02/12)
| # | Decisão | Valor |
| --- | --- | --- |
| P1 | Consultoria **nova** nasce com qual padrão | **Simples**. As existentes ficam **Avançado** pela migration (inclui a Saraiva Team). |
| P2 | "Novo treino" | Pré-marca o modo que o editor abriria: **preferência da conta, depois padrão da consultoria** (e Avançado sem nenhum dos dois). O selo "Recomendado" só aparece no cartão Simples e **só quando o padrão da consultoria é Simples** (hoje o selo depende de a pessoa nunca ter escolhido; muda). |
| P3 | Quem altera o padrão | Só administrador com `PERM_MARCA_ALTERAR`. |
| P4 | Aluno | Não tem modo do editor; a coluna só vale para `TREINADOR`. |
| P5 | "Restaurar padrão" em Aparência e preferências | Limpa também a preferência **na conta**. A pessoa volta a seguir o padrão da consultoria, e o texto do botão ou da confirmação diz isso (ver abaixo). |
| P6 | Migration | **Uma só**, com as duas colunas. |

**Texto de P5**: a confirmação de `RestaurarPreferencias` passa a dizer, além do que já diz (preferências deste aparelho voltam ao padrão): "O modo do editor de treino volta a seguir o padrão da consultoria (Simples ou Avançado, conforme está agora)." O texto mostra o valor atual do padrão. O `PUT /eu/modo-do-editor` com `null` roda junto; se falhar offline, entra na mesma fila pendente da seção 3.2.

## Migration
- **Número V137** (era a V134 provisória; renumerada no merge de 03/12 por decisão do Gustavo, depois do rebase na `main`, que terminava na V131). A frente `restricoes-do-aluno` (lote-02) tinha V132 e V133 no worktree dela: como a CI recusa migration com número menor ou igual ao da `main`, essa frente renumera para depois da V137 quando entrar. Contagens acertadas em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest` (130).
- SQL (sem migration em Java, sem backfill, sem id da Saraiva):
  - `consultoria.modo_do_editor varchar(10) NOT NULL DEFAULT 'AVANCADO'` com `ck_consultoria_modo_do_editor` (`SIMPLES` ou `AVANCADO`). Toda consultoria existente fica Avançado.
  - `usuario.modo_do_editor varchar(10) NULL` com `ck_usuario_modo_do_editor` (nulo ou um dos dois). Nulo = nunca escolheu.
- Consultoria nova nasce **Simples** (P1): `CriacaoDeConta.criarTreinador` grava `SIMPLES` explicitamente; o `DEFAULT` da coluna continua `AVANCADO`, para a migration não mudar ninguém.

## API
**Padrão da consultoria**
- `Consultoria.modoDoEditor` (campo, leitura, `definirModoDoEditor`) e `ConsultoriaResponse.modoDoEditor` (vai em `GET /consultoria`, que treino, dieta, modelo e marca já podem ler).
- `PUT /consultoria/marca` ganha `modoDoEditor` opcional, no padrão parcial de `alunoTrocaLivre`: **ausente ou `null` mantém** (a coluna é `NOT NULL`, não há "limpar"); valor fora de `SIMPLES`/`AVANCADO` = 422 `MARCA_INVALIDA` no campo, sem repetir o valor. `MarcaService.alterarMarca` grava e audita `CONSULTORIA_MODO_DO_EDITOR_ALTERADO` (resumo fixo; espelho em `acoesAuditoria.ts`) só quando muda.
- Permissão: `PERM_MARCA_ALTERAR` + `exigirAdministrador`, a de hoje do `PUT /marca` (P3). Nenhuma permissão nova no catálogo.

**Preferência da conta**
- `GET /eu` ganha `modoDoEditor` (só treinador; aluno recebe nulo).
- `PUT /eu/modo-do-editor {modoDoEditor: "SIMPLES"|"AVANCADO"|null}` (`hasRole('TREINADOR')`, só o próprio usuário, sem permissão extra), no molde de `/eu/preferencias-de-push`. Sem auditoria (preferência pessoal, sem dado sensível). Anonimizar ou excluir o usuário leva a coluna junto.

## Garantias pedidas (3.1 e 3.2)

### 3.1 App antigo salvando a Marca não devolve o padrão para Avançado
O app instalado manda `PUT /consultoria/marca` sem `modoDoEditor`. Garantia no servidor, não no app:
- `MarcaService.alterarMarca` só toca `modoDoEditor` se o campo veio preenchido (mesmo padrão de `r.alunoTrocaLivre() != null`).
- Nenhum outro caminho reescreve a coluna: `PUT /consultoria/documentos-pdf`, `/financeiro/*`, `/inscricoes/configuracao` e demais gravações da `Consultoria` carregam a entidade e não passam por `definirModoDoEditor`.
- **Testes de API** (`ModoDoEditorDaConsultoriaIntegrationTest`):
  1. consultoria com padrão `SIMPLES` salva a marca com o corpo que o app instalado manda hoje (sem o campo): continua `SIMPLES` em `GET /consultoria`;
  2. o mesmo com `"modoDoEditor": null` explícito: continua `SIMPLES`;
  3. consultoria `AVANCADO` idem (o inverso);
  4. `PUT /documentos-pdf` e uma gravação financeira não mudam o padrão;
  5. com o campo válido, muda e audita uma vez; reenviar o mesmo valor não audita;
  6. valor inválido = 422 e nada muda; sem `PERM_MARCA_ALTERAR` = 403; outra consultoria não vê nem altera (isolamento).

### 3.2 A escolha feita offline não se perde
Regra de ordem, no app (módulo novo `app/src/offline/modoDoEditorDaConta.ts`, função pura de decisão + efeitos injetados, testável sem rede):
1. A escolha local grava na hora no AsyncStorage **e** marca `modoDoEditorPendente = { valor }` (inclui `null` do "Restaurar padrão").
2. Ao entrar e a cada boot, **antes** de aplicar o valor que veio no `GET /eu`, o app roda `enviarPendente()`: se há pendência, faz o `PUT /eu/modo-do-editor` e espera.
   - **Sucesso:** limpa a pendência; o valor local é o enviado.
   - **Falha** (offline, 5xx): a pendência fica, e o valor do servidor é **ignorado** nesse boot; o local segue valendo. Nenhuma tentativa derruba a tela (uma tentativa por boot e uma ao voltar a ter rede).
3. Só **sem pendência** o valor do servidor entra no cache local (o servidor vence).
4. Mudança durante um envio em andamento: um contador de versão local; o envio que termina com versão antiga não limpa a pendência nova nem sobrescreve o local.
5. Subida única: sem pendência, com o servidor nulo e o aparelho com escolha antiga (de antes desta frente), o app sobe a do aparelho uma vez; servidor não nulo vence.
- **Testes** (jest, `modoDoEditorDaConta.test.ts`): (a) pendência + rede ok: `PUT` acontece **antes** da leitura aplicada, o local final é o pendente e o do servidor é descartado; (b) pendência + `PUT` falha: local mantido, pendência mantida, servidor ignorado; (c) sem pendência: servidor vence; (d) servidor nulo + local antigo: sobe uma vez; (e) mudança durante o envio: vence a mais nova; (f) "Restaurar padrão" offline vira pendência `null` e o `PUT` sai no próximo boot.
- **e2e** (`modo-do-editor-na-conta.spec.ts`): troca de modo com a API simulada fora do ar (`PUT` falha) → recarrega ainda offline: mantém o escolhido → volta a rede e recarrega: o `PUT` sai **antes** de qualquer aplicação do valor do servidor (a API simulada responde `GET /eu` com o modo antigo, e a tela termina com o novo e o servidor termina com o novo).
- Limite aceito (`shortcut:` sem relógio de conflito): dois aparelhos mudando offline ao mesmo tempo ficam com o último a sincronizar; trocar para relógio por campo se isso incomodar.

### 3.3 Onde fica a configuração do padrão (proposta)
**Não** em Marca › Metodologia. Proposta: um **cartão próprio no hub de Configurações, grupo "Consultoria"**, ao lado de Marca, Contato e Documentos (PDF):
- id `editor-de-treino`, título **"Editor de treino"**, descrição "Como o editor de treino abre para quem ainda não escolheu o próprio modo.", `palavras: ['simples', 'avancado', 'modo', 'editor', 'treino', 'padrao']`, `permissao: 'MARCA_ALTERAR'` (só quem pode alterar vê o cartão; os demais têm a preferência pessoal em Aparência e preferências).
- Abre embutido na coluna da direita, como os outros itens (`/treinador/configuracoes/editor-de-treino`; `rotasDasConfiguracoes`), com a linha "Modo padrão do editor de treino" (Simples · Avançado) e a frase "Vale para quem ainda não escolheu o próprio modo."
- Por que aí: o padrão é decisão da consultoria (não do aparelho nem da marca visual), não depende de a aba Metodologias existir, e é o lugar natural para o que vier depois do Simples (esconder "Receitas de séries" e "Metodologias" quando o padrão for Simples) sem espalhar a opção.
- Arquivos: `dominio/configuracoes.ts` (+ teste de catálogo e a contagem do hub), `dominio/rotasDasConfiguracoes.ts`, `treinador/configuracoes/` (tela nova), `dominio/ajudaDaTela.ts` (sem seção própria de Ajuda: só o texto do ⓘ), e2e `configuracoes-*`.
- Se preferir outro lugar, a alternativa mais barata é uma linha em "Padrões do acompanhamento" (Alunos e atendimento), mas ela fala de atualização e peso, não de editor.

## App (resumo)
- `ui/PreferenciasDoApp`: a linha "Modo do editor de treino" grava na conta; "Escolher a cada treino novo" vira **"Usar o padrão da consultoria (Simples)"**, mostrando o valor atual; "Restaurar padrão" com o texto de P5.
- `useModoDoEditor` usa a regra nova; `FolhaNovoPlano` pré-marca pela mesma regra (P2) e mostra o selo "Recomendado" só se o padrão da consultoria for Simples.
- O AsyncStorage continua como cache (o app abre sem internet). O resto das preferências (tema, leitura, layout) continua por aparelho.

## Risco para o app já instalado
- **App antigo + API nova**: ignora o campo novo em `GET /consultoria` e em `GET /eu`; nunca manda `modoDoEditor` no `PUT /marca` (ausente = mantém, **coberto por teste, 3.1**); continua com a preferência local. Sem quebra.
- **App novo + API antiga** (OTA antes do deploy da API): o campo vem ausente e o app trata como Avançado; o `PUT /eu/modo-do-editor` dá erro, que vira pendência (3.2) e some quando a API nova chegar. Ordem: **API primeiro, OTA depois**. A conferir ao implementar: se a API antiga recusa campo desconhecido em `MarcaRequest` (o app só manda `modoDoEditor` quando a pessoa mexe nessa linha).
- Nada nativo muda: entrega por OTA.
- Dado: sem tabela nova, sem dado sensível; adicionar coluna com `DEFAULT` constante é leve.

## Passos (ondas) — estado em 02/12
1. ✅ `3dd2a578` **API** (`executor`): migration provisória, `Consultoria`/`Usuario`, DTOs, `MarcaService`, `EuController`, `CriacaoDeConta`, auditoria e espelho `acoesAuditoria.ts`, contagens de migration. Testes: os do 3.1, `ModoDoEditorDaContaIntegrationTest` (nulo, troca, `null` limpa, inválido 422, aluno 403, só o próprio usuário), `ArquiteturaTest`/`ChavesPadrao…` se tocados. `mvn verify`.
2. ✅ `c1545850` **Regra pura e sincronização** (`executor`): `modoDoEditorEfetivo` + `modoDoEditorDaConta` com os testes do 3.2.
3. ✅ `af93db68` **Telas** (`executor-front`; montagem em `TemaProvider`/`SessaoProvider`; capturas `padrao-*` em `capturas/modo-simples-01-12`): cartão "Editor de treino" (3.3), Aparência e preferências (P5), Novo treino (P2), `useModoDoEditor`. Capturas em 1366 e 390, claro, escuro e Areia.
4. ✅ 02/12 (commit abaixo): **"Nova semana de treino" e "Novo dia de treino"** do Planejamento também perguntam o modo (mesma escolha do "Novo treino" da pasta: `treinador/EscolhaDoModo.tsx`, pré-marcação pela mesma regra; o `?modo=` vai ao editor do modelo). Pedido do Gustavo ao ver a folha sem a escolha. "Receitas de séries" e metodologias não têm o editor de treino e ficam sem. E2e em `planejamento-novo-modelo.spec.ts`.
4. ✅ **Integração** (árvore final: tsc, lint, jest 674 suítes/17.248 testes, `mvn verify` 4.326 testes; e2e completa 4.773 passed e 5 falhas fora da frente: 4 de dieta já falham em `origin/main`, 1 de inscrição intermitente): tsc, lint, jest, e2e das telas (`editor-modo-simples`, `novo-treino-modo`, `aparencia-e-preferencias`, `configuracoes-*`) e a suíte inteira (toca `TemaProvider`/preferências e o hub), no máximo 2 builds ao mesmo tempo.

## Fora do escopo (continua para depois)
- Selo e filtro Simples/Avançado nas listas de Semanas de treino e Dias de treino.
- Esconder "Receitas de séries" e "Metodologias" quando o padrão da consultoria for Simples (o cartão do 3.3 já é o lugar).
- Modo simples na dieta.
- Arrastar a aba da sessão e "Mover para…" (D8 do plano principal).

## Pendências
- ~~Ok do Gustavo para implementar~~ (dado em 02/12).
- Cartão "Editor de treino" herda o "Saiba mais" da Marca (o plano dizia só o texto do ⓘ): decidir se corta o link.
- Demonstração local (`SeedDemo`) nasce Simples; se quiser Avançado, uma chamada a `definirModoDoEditor(AVANCADO)`.
- Confirmar com a gusta-ec a ordem das migrations (V132 e V133 da frente de lesões e alergias) antes de fixar o número (V134 provisória, hoje V137; o teste de migrations passa de 129 para 130 e depois para 132).
