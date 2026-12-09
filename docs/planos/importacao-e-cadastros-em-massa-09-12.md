# Importação de alimentos e cadastro em massa (e-mails e acesso) — plano de 09/12/2026

**Situação (09/12, noite):** os 4 itens feitos no app e na API, sem push (branch `claude/wonderful-meitner-vc1vm6`).
Decisões do Gustavo: fazer 1 → 2 → 3 → 4; "Colar lista" casa só pelo nome (nome repetido fica de fora); nunca cria aluno nem
troca e-mail/telefone existente. Tudo ligado por padrão, sem chave nova. Veja "Entregue" no fim.

## O problema (Saraiva, 09/12)

- Cerca de 160 alunos, e ele está fazendo um por um.
- **Dieta:** ao importar pela importação assistida, o alimento quase nunca "casa" sozinho com a biblioteca; ele
  precisa responder termo por termo, e na importação seguinte responde tudo de novo.
- **E-mail e acesso:** muitos alunos estão cadastrados sem e-mail; sem e-mail não há acesso ao app. Preencher e
  liberar o acesso é ficha por ficha.

## Como é hoje (conferido no código)

**Alimentos na importação assistida** (`api/.../importacao/assistida/ia/InterpretadorPorRegras.ligarAlimentos`):

1. Só liga sozinho quando o nome do documento é **igual** ao de um alimento ativo da biblioteca, ou a um
   apelido do dicionário da consultoria.
2. Fora isso vira dúvida `ALIMENTO_NAO_RECONHECIDO`, com até 5 sugestões da biblioteca (por palavras em
   comum) e, só se a biblioteca não tiver nenhuma, do catálogo TACO.
3. O dicionário quase não aprende: o toque em "Usar" e o "Aceitar todas as sugestões" **não gravam** apelido
   (`PainelImportacaoAssistida.responderDaLinha` manda `salvarNoDicionario=false`; `aceitarSugestoes` na API
   nunca grava). Só aprende quando o treinador abre "Corrigir" e deixa a caixa marcada.

**E-mail e acesso em massa:** já dá para fazer, mas em dois lugares que ninguém liga um ao outro:
importar a planilha de alunos com chave **nome** e "Completar" (preenche e-mail e telefone vazios) e depois
Alunos › Selecionar › Manutenção coletiva › Liberar acesso. A importação só libera acesso de aluno **novo**.

**Não conferido:** se a leitura por IA está ligada em produção (`TREINOS_IA_ENVIAR_DADOS_AO_PROVEDOR` no
`consultoria.env`) e o que a tela do convite pede ao aluno.

## O que proponho (em ordem)

| # | Mudança | Onde | Risco | Resolve |
|---|---|---|---|---|
| 1 | **Colar lista de alunos**: botão na tela Alunos; cola nome + e-mail (+ telefone) do WhatsApp ou planilha, o app mostra quem casou com qual aluno, e um botão preenche o cadastro e libera o acesso | Só app (usa a importação de alunos e o "Liberar acesso" em lote que já existem) | Baixo | E-mails e acesso dos 160 de uma vez |
| 2 | **Dicionário aprende sozinho**: "Usar" numa sugestão da biblioteca grava o apelido; "Aceitar todas" também | App (1 linha) + API (`aceitarSugestoes`) | Baixo | Não responder o mesmo alimento duas vezes |
| 3 | **Ligar sozinho quando há um único candidato forte** (biblioteca ou catálogo TACO; do catálogo, copia o alimento para a biblioteca) | API | Médio: ligar errado muda a dieta. Só com candidato único e aviso "ligado automaticamente, confira" | Menos dúvidas por dieta |
| 4 | **Aluno informa o próprio e-mail** por link (para quem o treinador nem tem o e-mail) | API + app; antes, conferir o convite que já existe (links em lote na Manutenção coletiva) | Médio (rota pública) | Alunos sem e-mail conhecido |

Recomendo 1 e 2 primeiro: resolvem as duas queixas e mexem pouco. 3 e 4 só depois de ver se ainda fazem falta.

## Passo 1 em detalhe (Colar lista)

- Web apenas (o arquivo é montado na memória do navegador). Permissão `ALUNO_ALTERAR`; liberar acesso só com
  `ALUNO_CONVITE` (sem ela, só atualiza os cadastros).
- Fluxo: colar → **Conferir** (o app lê todos os alunos e casa pelo nome, sem acento, caixa nem pontuação) →
  tabela com a situação de cada linha → **Atualizar e liberar acesso (N)** → resultado.
- Situações: Pronto · Já tem acesso · Não é aluno · Nome repetido nos alunos · Nome repetido na lista ·
  Inativo · Sem e-mail · E-mail inválido · E-mail repetido na lista. Só "Pronto" é gravado.
- **Nunca cria aluno** (se a prévia do servidor disser que criaria algum, nada é gravado) e **nunca troca**
  e-mail ou telefone que o aluno já tem (modo Completar).
- No fim, "Copiar quem ficou de fora" para resolver na mão. Até 500 linhas por vez.
- A lista colada fica só na memória da tela (LGPD: nada no aparelho, nada em log).

Arquivos do rascunho: `app/src/dominio/colarListaDeAlunos.ts` (+ teste, 7 casos passando quando foi escrito),
`app/src/treinador/alunos/FolhaColarLista.tsx` (escrita, **typecheck não concluído, nunca aberta na tela**),
botão em `app/src/app/treinador/alunos/index.tsx` e `export` de `resultadoDaLiberacao` em
`dominio/manutencaoColetiva.ts`.

Para terminar: `git apply` do patch, `npm run typecheck && npm run lint && npm test` em `app/`, um e2e novo
(`e2e/colar-lista-de-alunos.spec.ts`, API falsa) mais `lista-alunos-*.spec.ts` e `manutencao-coletiva.spec.ts`,
texto na Ajuda (`ajuda/conteudo.ts` + `node scripts/guias/gerar.mjs`) e o item no `AGENTS.md`.

## Passo 2 em detalhe (dicionário)

- App: em `PainelImportacaoAssistida.responderDaLinha`, mandar `salvarNoDicionario=true` quando a sugestão tem
  `referenciaId` (é item da biblioteca). "Manter" como está no documento continua sem gravar.
- API: `ImportacaoAssistidaService.aceitarSugestoes` grava o apelido de cada dúvida aceita. Pede `mvn verify`
  (Docker) e o teste da importação assistida atualizado.
- Já existe a tela do dicionário (`/treinador/importacao/dicionario`) para apagar apelido errado.

## Decisões para o Gustavo

- D1: fazer 1 e 2 agora e deixar 3 e 4 para depois? (recomendo)
- D2: no passo 1, casar só por nome basta, ou aceitar também o telefone como desempate para nomes repetidos?
- D3: no passo 3, ligar sozinho também a partir do catálogo TACO (cria o alimento na biblioteca), ou só da
  biblioteca do treinador?

## Estado do rascunho (09/12, fim da sessão)

`importacao-e-cadastros-em-massa-09-12/rascunho-colar-lista.patch` foi regravado e agora traz, sem aplicar no app:

- App: folha "Colar lista" com o botão de links de convite para quem vier sem e-mail, o "Usar" ensinando o dicionário e o
  e2e `colar-lista-de-alunos.spec.ts`. Typecheck, lint e jest passaram; **o e2e foi escrito e nunca rodou**.
- API: `aceitarSugestoes` gravando o dicionário e o nome igual do catálogo como sugestão única. Compila; **dois testes
  unitários falham**: `ImportacaoAssistidaServiceTest.aceitarSugestoes…` (o tipo `EXERCICIO_NAO_RECONHECIDO` tem 25
  caracteres e `TIPO_DO_APELIDO` é 24: conferir se apelido de exercício é recusado hoje) e
  `AlimentosDaImportacaoTest.nomeIgual…` (criar os mocks `doCatalogo` antes do `when`).
- Achados: o convite já pede e-mail e senha ao aluno (item 4 já existe); nome igual já liga sozinho com a biblioteca.

## Entregue (09/12)

| # | O que ficou | Onde |
|---|---|---|
| 1 | Folha "Colar lista" (rascunho aplicado) com "Gerar links de convite (N)" para quem veio sem e-mail | `app/src/treinador/alunos/FolhaColarLista.tsx`, `app/src/dominio/colarListaDeAlunos.ts` (+ teste), botão em `app/src/app/treinador/alunos/index.tsx` |
| 2 | "Usar …" com `referenciaId` e "Aceitar todas as sugestões" gravam o apelido | `PainelImportacaoAssistida.responderDaLinha`, `ImportacaoAssistidaService.aceitarSugestoes` |
| 2b | **Bug confirmado e corrigido no código** (sem migration): o app manda o tipo da dúvida, e `EXERCICIO_NAO_RECONHECIDO` (25) não cabia em `TIPO_DO_APELIDO` (24): "Corrigir" com "lembrar" num exercício dava 400 `APELIDO_INVALIDO`. Agora grava "EXERCICIO"; `ALIMENTO_NAO_RECONHECIDO` (24) fica igual, para achar os apelidos já gravados | `ImportacaoAssistidaService.tipoDoApelido` (+ unitário e integração) |
| 3 | Nome inteiro igual ao de um único item do catálogo TACO vira a sugestão única (entra no "Aceitar todas") | `InterpretadorPorRegras.sugerirDoCatalogo`, `AlimentosDaImportacaoTest` |
| 4 | Já existia: o convite pede e-mail e senha ao aluno; o item 1 oferece os links | `ConviteService.aceitar`, `ConvitesEmLote` |

Ajuda (`ajuda/conteudo.ts`: "Colar lista de alunos" e o parágrafo da importação assistida) e guias regenerados; `AGENTS.md`
atualizado. Commits `a1f3340b` (API), `94037520` (app), `b3efcea5` (docs), sem push.

**Verificações (09/12, worktree local):** `mvn -o test` com `AlimentosDaImportacaoTest` 5/5 e `ImportacaoAssistidaServiceTest`
38/38; `ImportacaoAssistidaIntegrationTest` 26/26 (Testcontainers, com o teste novo do apelido de exercício); app: typecheck
ok, lint 0 erros, jest 728 suítes / 17.964 testes; e2e `colar-lista-de-alunos` 4/4 e `lista-alunos-*`, `manutencao-coletiva`,
`importacao-assistida` 125/125 (porta 8163).

**Não conferido:** `mvn verify` inteiro (JaCoCo e as outras suítes); a suíte e2e inteira; a leitura dos alunos em mais de
uma página (o e2e devolve todos numa página); o casamento `previa.erros.linha` → linha pronta (N − 2) com recusa real; o app
nativo (o botão é só web); `guia-aluno.pdf` não foi regravado (os textos mudados são só do treinador).
