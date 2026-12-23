# Uma leitura só: Trazer pronto, Dicionário e exames com a IA da importação (22/12)

Situação: Em execução (L0 a L8 prontos, no merge com `lote5-23-12`; falta ligar a D2 e a revisão independente) · Onde: branch `lote5-23-12` · Atualizado: 23/12/2026

Fonte: leitura do código da `origin/main` em e036f3427 (22/12/2026). Nada foi executado e o valor das variáveis em produção não foi visto. Reconferir se `importacao/assistida/`, `exames/` ou `treinador/importacao/` mudarem.
Continua `trazer-pronto-22-12.md` (a janela de três passos fica) e `exames-de-sangue-21-12.md` (assume as pendências técnicas de lá). A janela e a tela de conferência são reaproveitadas; o que se refaz é o caminho por trás.

## Objetivo
Treino, dieta, mobilidade e exame passam pela mesma leitura: **o código lê o que reconhece, o Dicionário traduz os nomes, a IA completa o que faltou, a pessoa confere, e a correção volta para o Dicionário.** Nada é gravado antes da conferência.

"Ter um código e aí a IA leria" quer dizer (confirmado pelo Gustavo em 22/12): primeiro um leitor em código, sem IA; depois a IA. É como a importação já funciona (`LeitorDeFormatoConhecido` e, depois, o provedor).

## Como está hoje (conferido no código)
| | Treino | Dieta | Mobilidade | Exame |
| --- | --- | --- | --- | --- |
| Texto colado | só regras no app | só regras no app | só regras no app | não tem |
| Arquivo com texto | código e IA | código e IA, em dois caminhos | só regras, sem IA | só IA |
| Foto e escaneado | IA | IA | **não lê** | IA |
| Consulta o Dicionário | sim | sim | **não** | **não** |
| Ensina o Dicionário | sim | sim, menos item da TACO | **não** | **não** |

| # | Problema | Onde |
| --- | --- | --- |
| B1 | O Dicionário é carregado **sem o tipo**: o mesmo termo em exercício e alimento se sobrescreve. Com mobilidade e exame, piora | `ImportacaoAssistidaService.carregarDicionarioConsultoria` |
| B2 | O servidor guarda o termo com acento e pontuação; o app compara sem. "Supino máq." ensinado no app pode não valer para a IA | `salvarApelido` × `chaveDeNome` |
| B3 | O apelido guarda só o nome: renomear o exercício na biblioteca apaga a correção em silêncio | `ensinarApelido` grava `referencia_id` nulo |
| B4 | O app desiste em **90 s** e descarta a leitura; a API pode trabalhar até 15 min por arquivo | `dominio/arquivoNoEditor.ts` |
| B5 | O botão de arquivo aparece para quem não pode usar: o treino pede só `ALUNO_ALTERAR`, a dieta só `DIETA_ALTERAR`, e a API exige também `ALUNO_SENSIVEL_LER`, `TREINO_LER` e `DIETA_LER` | `EditorDeTreino.tsx:849`, `FolhasDaDieta.tsx:186`, `exigirPermissoesSessaoMista` |
| B6 | A tela do Dicionário só lista e remove | `DicionarioDaImportacao.tsx` |
| B7 | A resposta da IA não tem mobilidade | `DecodificadorDaProposta`, `EsquemaDaProposta` |
| B8 | **Exame: a IA já existe, mas nasce desligada** (`TREINOS_EXAMES_LEITURA_IA`, padrão `false`), e a variável não está no `.env.example` nem no compose. `docs/regras/api-aluno-ficha-e-dados.md` diz que é "até a revisão de LGPD"; o plano de exames diz "liberada" e "LGPD não bloqueia", e a regra de 28/11 manda nascer ligada | `application.yml:49` |
| B9 | Exame não tem leitor em código: até o PDF com texto vai inteiro ao provedor, com nome e CPF do aluno | `LeitorDeExameIa` |
| B10 | Exame só pode ser lido depois de salvo, e salvar exige digitar a data | `ItemDoExame.tsx` |
| B11 | A leitura do exame prende o servidor por até 3 min, não tenta de novo em falha passageira e não tem limite por aluno | `LeitorDeExameIa` |
| B12 | "TGO", "AST" e "AST (TGO)" viram três históricos diferentes | `RegrasDoExame.chaveDoNome` |
| B13 | A data lida pela IA **troca a data que a pessoa digitou**; o comentário do código promete o contrário | `dominio/exames.ts:96` |

## Desenho novo

### 1. Dicionário único
- Tipos: `EXERCICIO`, `ALIMENTO`, `MOBILIDADE` e `MARCADOR`. O Dicionário passa a ser separado por tipo dentro do `ContextoIa`: o editor carrega só o dele e a importação de alunos carrega exercício e alimento juntos, sem misturar.
- A mesma comparação na API e no app (sem acento, caixa nem pontuação; alimento também ignora o plural, como o `chaveDoAlimento` já faz), com casos de teste compartilhados. A migration refaz os termos já gravados e, em repetidos, fica com o mais novo. Tipos que a importação gravou fora dos quatro (ela aceita qualquer tipo de dúvida) são contados antes: os que têm uso ganham lugar na lista, os demais saem.
- Guarda o id do item da biblioteca, além do nome: renomear não perde a correção. Item da TACO passa a ser lembrado.
- **Mobilidade** não tem biblioteca, então o termo aponta para um **nome padrão**. As sugestões vêm dos nomes já usados nos modelos de mobilidade da consultoria, trazendo junto o link do vídeo.
- **Marcador** tem uma lista de fábrica de sinônimos em código (TGO = AST, TGP = ALT, Hb = Hemoglobina); a consultoria acrescenta os dela. É só nome: nada de faixa, alto ou baixo.
- A tela ganha busca, filtro por tipo, "Novo termo" e editar.

### 2. Leitura única na API (pacote `leitura/`)
`POST /leituras` com `alvo` (`TREINO`, `DIETA`, `MOBILIDADE`) e texto **ou** arquivo responde na hora com um id. `GET /leituras/{id}` traz a etapa e, no fim, a proposta. `DELETE` cancela. O exame usa o mesmo motor por rotas próprias, porque o aluno também envia e as permissões são outras.

Ordem fixa para os quatro:
1. Extrair o texto (PDF e Word). Foto e escaneado não têm texto e vão direto para a IA.
2. Leitor em código, com o Dicionário do tipo.
3. IA só se sobrou algo sem reconhecer, com instrução e formato **só do alvo** (menor e mais certeira que a da importação inteira). Reusa provedor, chaves, nova tentativa, divisão de documento grande e registro de uso que já existem.
4. IA desligada, fora do ar ou sem limite: volta o que o código leu, com aviso. A resposta traz também o texto extraído: é com ele que o app usa o leitor de mobilidade que já existe (`lerMobilidadeDeTexto`, só no app), então PDF e Word de mobilidade continuam funcionando sem IA.

Cada item diz se veio do **código**, do **dicionário** ou da **IA**.

- **Permissão por alvo**, a mesma de quem edita: treino `TREINO_ALTERAR`, dieta `DIETA_ALTERAR`, mobilidade `TREINO_ALTERAR`; `MODELO_ALTERAR` também vale nos três. O botão usa a mesma regra.
- **Espera:** a janela mostra a etapa e o tempo. Fechar não perde: ao reabrir no mesmo dia, "Sua leitura ficou pronta".
- **Guarda:** o arquivo é apagado assim que a leitura termina, com ou sem sucesso. A proposta fica até ser usada ou por 24 h. Só quem pediu consegue abrir (404 para os demais).
- **Limite:** 30 leituras por hora por pessoa da equipe e 5 por hora por aluno nos exames. Valores ajustáveis por variável.
- Continua bloqueada no teste grátis. Nada de conteúdo em log.
- **Saem:** `ler-dieta`, `ler-texto` e o uso da sessão de importação pelos editores. A importação de alunos continua como está, usando o Dicionário novo.

### 3. Texto colado com IA (D1)
O app continua lendo na hora, sem internet. Se sobrar linha não reconhecida ou nome sem par, manda o texto para a leitura única e mostra "Completando com a IA…". Enquanto completa, a conferência espera (com "Seguir sem a IA"), para nenhuma correção ser apagada pelo resultado. Depois dá para voltar à leitura anterior. A aba de texto passa a mostrar o aviso de privacidade, que hoje só existe na de arquivo.

### 4. Exames
- **Leitor em código para laudo com texto:** só aceita linha com nome conhecido, valor e unidade no formato esperado. Na dúvida, deixa para a IA. Valor errado é pior que valor faltando.
- **Menos dado para fora:** com texto disponível, vai ao provedor o texto **sem as linhas de identificação** (nome, CPF, nascimento, médico, convênio), e não o PDF inteiro. Parte do `RedatorLgpdImportacao`, que já acha CPF, e-mail, telefone e CEP; falta tratar os nomes. Foto e escaneado ainda vão inteiros, com o aviso.
- **Trava contra invenção:** quando há texto, o código confere se cada valor lido pela IA aparece mesmo no laudo. O que não aparece vem marcado "Confira no laudo".
- **Ler antes de salvar:** botão "Ler laudo" na folha Novo exame, logo após anexar. Continua sendo um toque, sem leitura automática (decisão 9 de 22/12). Data e laboratório digitados nunca são trocados; se o laudo trouxer outra data, a tela mostra e a pessoa escolhe.
- **Várias coletas no mesmo PDF:** a leitura separa por data e a pessoa escolhe qual entra neste exame.
- **Histórico unido:** o nome comum é resolvido **na hora de ler** (lista de fábrica + Dicionário), sem gravar no exame; assim, um sinônimo ensinado depois une também os exames antigos. O nome impresso no laudo continua aparecendo; só o agrupamento muda. Unidades diferentes nunca entram na mesma linha do gráfico, e nada é convertido.
- **Banco:** FK `(exame_id, aluno_id)` em `exame_marcador`; saem `exame.arquivo_tipo` e `arquivo_tamanho`.

## Contratos
**Banco** (número de migration escolhido na hora):
- `leitura`: `consultoria_id` (`@TenantId`), `usuario_id` (quem pediu), `aluno_id` (só exame), `alvo`, `estado` (`NA_FILA`, `LENDO`, `PRONTA`, `FALHOU`, `CANCELADA`), `etapa`, arquivo e texto de entrada, `resultado`, `erro_codigo`, `criada_em`, `expira_em`.
- **Dado novo guardado:** a proposta de dieta e de exame passa a existir no banco por até 24 h; hoje a de exame não é gravada. Entrada apagada ao terminar, com ou sem sucesso; a linha some quando a proposta é usada, cancelada ou vence (job de hora em hora). Anonimizar ou excluir o aluno apaga as leituras dele. Não entra na exportação por ser temporária.
- `importacao_apelido_consultoria`: tipos novos, termo refeito e `referencia_id` preenchido.

**Fila:** nasce da que já existe (`ProcessamentoAssincronoImportacao`): roda fora do pedido, no máximo 2 leituras por consultoria, confere de novo a permissão e não deixa uma leitura velha gravar por cima da nova. O L2 separa essa parte para as duas usarem.
**Servidor reiniciado no meio:** leitura parada além do tempo máximo vira `FALHOU`, com "Tentar de novo".
**Tamanho:** o de hoje em cada tela; exame mantém 10 MiB por arquivo e 20 MiB somados.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | IA no texto colado | Automática quando sobrar algo sem reconhecer. Vale também para PDF e Word com texto (fecha a pendência de `trazer-pronto-22-12.md`) | Gustavo (22/12) |
| D2 | Ligar a leitura de exames por padrão | Sim, no L6: PDF e foto, já sem nome e CPF no texto enviado e com limite por aluno. A foto vai inteira. A revisão de LGPD não bloqueia ("pode ignorar a LGPD por enquanto") | Gustavo (22/12) |
| D3 | Quem ensina o Dicionário no exame | Só a equipe; a correção do aluno vale só no exame dele | Proposta |
| D4 | Rotas novas em vez de emendar a sessão de importação | Resolve B4, B5 e os dois caminhos da dieta de uma vez | Proposta (Gustavo, 22/12: refazer se ficar melhor) |
| D5 | Mobilidade sem biblioteca própria | Nome padrão no Dicionário e sugestões dos modelos | Proposta |
| D7 | Créditos na leitura | A leitura com IA gasta os mesmos créditos do assistente; o saldo/franquia do mês é o teto; sem saldo, segue sem IA (23/12; regra em `docs/regras/app-pdf-e-migracao.md`) | Gustavo (23/12) |
| D6 | O que é o "código" dos exames | O próprio sistema lê o laudo primeiro; a IA entra depois, no que sobrar. L6 segue como está escrito | Gustavo (22/12) |

## Passos
| ID | Entrega | Depende | Executor | Arquivos de escrita (exclusivos) |
| --- | --- | --- | --- | --- |
| L0 | Correções curtas: data do exame (B13), permissão do botão (B5) e variável no `.env.example` e no compose, ainda desligada até o L6 (B8) | — | sessão principal | `dominio/exames.ts`, `EditorDeTreino.tsx`, `FolhasDaDieta.tsx`, configuração |
| L1 | Dicionário por tipo: regra única, migration, rotas de criar e editar, uso na importação | — | `executor` | `ImportacaoApelidoConsultoria*`, trechos de dicionário do `ImportacaoAssistidaService`, `ia/{ContextoIa,InterpretadorPorRegras,LeitorDeFormatoConhecido,InterpretadorClaude,InterpretadorGemini}`, migration; no app, só o nome do tipo: `dominio/{dicionarioDoColar,importacaoAssistida}.ts` e `servicos/importacaoAssistida.ts` |
| L2 | Motor `leitura/`: fila, etapas, guarda de 24 h, limites, permissões e instrução por alvo (treino e dieta) | L1 | `executor` | `leitura/**`, `ia/**`, `ProcessamentoAssincronoImportacao`, `privacidade/**`, migration |
| L3 | Mobilidade no formato, na instrução e no decodificador da IA, com amostras fictícias | L2 | `executor` | `ia/EsquemaDaProposta`, `ia/DecodificadorDaProposta`, `ia/InterpretadorClaude`, `ia/InterpretadorGemini`, testes |
| L4 | App: serviço da leitura única, Dicionário nos três editores e IA no texto colado | L2, L3, D1 | `executor` | `servicos/leitura.ts`, `dominio/{trazerPronto,dicionarioDoColar,arquivoNoEditor,conferir*}.ts`, `useDicionarioDoColar.ts` |
| L5 | Telas: espera por etapa, origem do item, sugestões da mobilidade e tela do Dicionário | L4 | `executor-front` | `importacao/trazerPronto/**`, `FolhaTrazer{Treino,Dieta,Mobilidade}.tsx`, `DicionarioDaImportacao.tsx`, e2e |
| L6 | Exame na API: leitor em código, retirada da identificação, trava, limite, sinônimos no histórico, dívidas do banco e chave ligada | L2, D2 | `executor` | `exames/**`, migration |
| L7 | Exame no app: "Ler laudo" antes de salvar, escolha da coleta, "Confira no laudo" e histórico unido | L6 | `executor-front` | `app/src/exames/**`, `dominio/exames.ts`, e2e |
| L8 | Retirar rotas antigas; atualizar `docs/regras/` (importação, editores, ficha), Ajuda e planos | L5, L7 | `executor-rapido` | rotas antigas, `docs/**` |

**Ondas:** L0 e L1 → L2 → L3 e L6 → L4 e L7 → L5 → L8. L6 não escreve em `ia/`: o que precisar de lá sai pronto do L2. L0 mexe em `dominio/exames.ts` antes do L7.

- [x] L0 — feito na branch `leitura-ia-22-12`, sem commit (23/12)
- [x] L1 — feito na branch `leitura-ia-22-12`, sem commit (23/12); migration `V227` (número definitivo no lote 5)
- [x] L2 — feito na branch `leitura-ia-22-12`, sem commit (23/12); migration `V228` (número definitivo no lote 5)
- [x] L3 — feito na branch `leitura-ia-22-12`, sem commit (23/12)
- [x] L4 — feito na branch `leitura-ia-22-12`, sem commit (23/12)
- [x] L5 — feito na branch `leitura-ia-22-12`, sem commit (23/12)
- [x] L6 — feito na branch `leitura-ia-22-12`, sem commit (23/12); a chave `TREINOS_EXAMES_LEITURA_IA` **continua desligada** (D2 pendente)
- [x] L7 — feito na branch `leitura-ia-22-12`, sem commit (23/12)
- [x] L8 — feito na branch `leitura-ia-22-12`, sem commit (23/12); `ler-dieta` e `ler-texto` removidas

## Aceite
- Corrigir "Supino máq." no treino colado e, em seguida, importar um PDF com o mesmo termo: a IA já traz o exercício certo, sem perguntar.
- O mesmo termo em exercício e alimento guarda dois significados. Renomear o exercício na biblioteca não perde a correção.
- Foto de uma rotina de mobilidade vira seções e itens para conferir; a correção de um nome vale na próxima.
- Leitura de mais de 90 s termina e é aproveitada. Fechar a janela e voltar não perde.
- Laudo com texto e só marcadores conhecidos é lido **sem nenhuma chamada à IA**. Teste prova que o texto enviado não leva nome nem CPF.
- Valor que não está no laudo sai marcado. Data digitada nunca muda sozinha.
- "TGO" e "AST (TGO)" aparecem no mesmo histórico.
- Com a IA desligada, tudo continua funcionando com o leitor em código, inclusive PDF de mobilidade.
- Outra consultoria, outro usuário e outro aluno recebem 404. Nenhum conteúdo em log.
- `mvn verify`, typecheck, lint, jest e e2e completo (muda contrato da API). Avaliação com a IA real só com arquivos fictícios (`AvaliacaoDaIaRealTest` como modelo). Revisão independente no L1, L2 e L6.

## Riscos
- **Custo da IA:** o texto colado passa a gerar chamadas. O código lê antes, há limite por hora e o uso fica registrado; medir na primeira semana.
- **Laudos variam muito:** o leitor em código começa cobrindo poucos formatos. Precisa de amostras fictícias dos laboratórios mais usados.
- **Retirar a identificação do texto** depende de reconhecer as linhas. O que o filtro não reconhecer ainda pode sair.
- **L2 mexe no coração da importação:** os testes atuais dela têm de passar sem alteração.

## Fora do escopo
- Interpretar exame, sugerir conduta ou converter unidade; biblioteca de mobilidade com cadastro próprio; mobilidade na importação de alunos em lote; planilha (XLSX e CSV) no Trazer pronto; revisão jurídica de LGPD (passo 7 do plano de exames).

Verificações locais (23/12, sem commit): API — classes de exames, leitura, importação, migration, arquitetura, web, privacidade, trava dos próprios alunos, recursos fora do teste e limite de tentativas, verdes (796 testes na primeira rodada, com 9 falhas corrigidas e repetidas só nas classes afetadas); app — typecheck, lint (0 erros) e jest dos arquivos relacionados (443 testes); e2e das áreas tocadas na porta 8971 (252 passaram na primeira rodada; as 4 falhas de mobilidade, mock ausente, corrigidas e o spec repetido, 9/9).

Merge com `lote5-23-12` (23/12, sem commit): saiu o segundo caminho do texto colado (`POST /agente/interpretar-texto`); ficaram dele os conjugados, e a leitura única passou a mandar o texto sem CPF, e-mail, telefone e CEP. Corrigido no caminho: a mobilidade lida pela IA se perdia em `comTiposDaMetodologia` (`LeituraUnicaComIaTest`). Verificado: API 796 testes das áreas tocadas (4 pulados), typecheck, lint e jest relacionado (5826), e2e das áreas tocadas 451 na porta 8973.

Revisão do lote 5 (23/12, sem commit): teto e memória no `ExtratorPdf`, `DicionarioPorTipoMigrationTest`, identificação do laudo sem ":" ou em duas linhas, "texto + número" como sobra, IA vazia mantém a leitura do código, caractere nulo fora do jsonb, limite e trava do teste grátis no domínio de e-mail.

## O que ficou para trás
- Aviso de IA vazia usa o `IA_FALHOU` (texto do app: "não respondeu"); a tela do domínio de e-mail ainda não avisa antes que o teste grátis a fecha.
- `ExtratorPdf`: o teto de memória não cobre bomba de Flate (mesma frente do `ImportadorPdfContrato`).
- **D2 (ligar a leitura de exames por padrão):** não foi ligada (pedido da execução: nenhuma chave). São duas linhas: o padrão de `TREINOS_EXAMES_LEITURA_IA` no `application.yml` e no `docker-compose.yml`.
- Revisão independente do L1, L2 e L6; `mvn verify` e e2e inteiros (GitHub); avaliação com a IA real.
- Limite de exame continua 10 por hora por usuário (o feito antes), não 5 por hora por aluno.
- A migration `V227` apaga apelidos de tipo fora dos quatro (a contagem em produção não foi vista).
- Termo de alimento da TACO é ensinado, mas o leitor do app só liga sozinho nome que está na biblioteca da consultoria.
- Na tela do Dicionário, "Vira" é texto livre (sem escolher da biblioteca); o vínculo só se mantém se o nome não mudar.
- A conferência do treino não mostra que dois exercícios vieram conjugados; o grupo só aparece no editor.
- Leitura de exame em "Novo exame" não é retomada depois de fechar a folha (os anexos saem com ela).
