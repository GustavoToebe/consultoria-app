# Água do dia configurável (recipientes, lista do dia e meta)

Situação: Em andamento (backend pronto; tela e app pendentes) · Onde: branch `feat/agua-recipientes` · Atualizado: 18/12/2026

## Objetivo
O aluno configura as quantidades que marca: até 3 recipientes (nome e ml, padrão "Copo · 250 ml" e "Garrafa · 500 ml"), vê a lista dos registros de hoje (hora + quantidade) e remove um tocando nele, e define a própria meta quando o treinador não definiu. Tudo por aluno no servidor (vale em qualquer aparelho), com o mesmo padrão offline da `agua_do_dia`.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde guardar recipientes e meta | Tabela nova `preferencia_de_agua` (V165), uma linha por aluno e só quando ele mexe; sem linha = padrão de fábrica montado no código (mudar o padrão não pede migration). Mesmo padrão da `preferencia_de_marcacao` (V163) | Claude |
| 2 | Onde guardar a lista do dia | Coluna aditiva `agua_do_dia.registros jsonb NOT NULL DEFAULT '[]'` (V165), `[{id, hora, ml}]`; `agua_ml` segue sendo o total do dia | Claude (sugestão do pedido) |
| 3 | Total x marcações | Com `registros` no envio, o total gravado é a SOMA deles; `aguaMl` pode vir omitido e, vindo, tem de bater (senão `RECUSADO`). Sem `registros` (aparelho antigo), vale o `aguaMl` e as marcações já guardadas NÃO são tocadas (podem ficar com soma diferente do total: o app trata `aguaMl` como o total e a lista como "o que foi detalhado") | Claude |
| 4 | Remover uma marcação | O app reenvia o dia inteiro sem ela (mesmo id do dia, `alteradoNoAparelhoEm` novo); o último a chegar vence. Não há rota de DELETE | Claude |
| 5 | Meta | O backend só guarda `metaMl` do aluno (nulo = sem meta). Quem vale (treinador > aluno) e o texto "Meta definida pelo seu treinador" são do app, que compara | Gustavo (pedido) |
| 6 | Remover todos os recipientes | Permitido (lista vazia gravada; sobra "Outro valor") e NÃO volta ao padrão de fábrica | Claude (a confirmar) |
| 7 | Rotas | `GET` e `PUT /aluno/agua/preferencia` (mesmo prefixo da água; `PUT` devolve 204, como `/aluno/marcacoes-da-dieta/preferencia`) | Claude |
| 8 | Privacidade | Nome do recipiente é texto do aluno: toString mascarado, motivos de recusa fixos (nunca repetem o que veio), nada em log; entra na exportação (seção `preferenciaDeAgua`, só se o aluno gravou) e sai na anonimização e em "Excluir minha conta" (`apagarDoAluno` apaga as duas tabelas) | Claude |
| 9 | Migration compatível | `CREATE TABLE` sem FK, FKs em `ALTER` no fim, `ADD COLUMN ... NOT NULL DEFAULT '[]'`: classificada `compativel` (sem CHECK em tabela existente) | Claude |

## CONTRATO JSON (para a tela e o offline do app)

Todas as rotas: `hasRole('ALUNO')`, sempre o aluno da sessão. Campos desconhecidos são ignorados.

### 1. Recipientes e meta do aluno
`GET /aluno/agua/preferencia` -> 200
```json
{ "recipientes": [ { "id": "padrao-copo", "nome": "Copo", "ml": 250 },
                   { "id": "padrao-garrafa", "nome": "Garrafa", "ml": 500 } ],
  "metaMl": null }
```
- Sem linha gravada: exatamente o exemplo acima (ids fixos `padrao-copo` e `padrao-garrafa`; o aparelho os devolve ao editar). O app deve ter o MESMO padrão de fábrica local para funcionar offline antes do primeiro GET.
- `metaMl`: inteiro 500..10000 ou `null` (aluno sem meta própria).

`PUT /aluno/agua/preferencia` -> 204 (sem corpo)
```json
{ "recipientes": [ { "id": "c1", "nome": "Copo grande", "ml": 300 } ],
  "metaMl": 3000,
  "alteradoNoAparelhoEm": "2026-12-18T20:00:00Z" }
```
- É a lista INTEIRA, na ordem da tela (reordenar = regravar na nova ordem; editar/remover idem). Idempotente: o último a chegar vence pelo `alteradoNoAparelhoEm`; envio mais antigo que o gravado é ignorado em silêncio (também 204; o app pode reler com o GET).
- Limites (400 com mensagem fixa, sem eco do valor): `recipientes` obrigatório (pode ser `[]`), no máximo **3**; `id` 1..64 caracteres e único na lista; `nome` 1..30 caracteres depois de aparar os espaços (sem caractere de controle; o servidor devolve o nome já aparado); `ml` inteiro **1..5000**; `metaMl` nulo ou **500..10000**; `alteradoNoAparelhoEm` obrigatório e não mais de 2 dias no futuro.
- Sem fila própria: enfileirar no depósito offline como a preferência da marcação (`/aluno/marcacoes-da-dieta/preferencia`) e reenviar até 204.

### 2. Água do dia com a lista dos registros
`POST /aluno/agua` (lote, MESMA fila e resposta de hoje: `{ "resultados": [ { "id", "situacao": "ACEITO|IGNORADO_ANTIGO|RECUSADO", "motivo" } ] }`, até 300 dias (um registro por dia) por lote)
```json
{ "registros": [ {
    "id": "<uuid do dia, gerado no aparelho>",
    "data": "2026-12-18",
    "aguaMl": 750,
    "registros": [ { "id": "m1", "hora": "2026-12-18T14:03:00Z", "ml": 250 },
                   { "id": "m2", "hora": "2026-12-18T16:40:00Z", "ml": 500 } ],
    "alteradoNoAparelhoEm": "2026-12-18T16:40:01Z" } ] }
```
- `registros` (as marcações do dia) é OPCIONAL e substitui a lista inteira do dia. `hora` é um instante ISO-8601 em UTC (o app mostra em America/Sao_Paulo; o dia é a `data`, que vira à meia-noite de America/Sao_Paulo como hoje).
- Com `registros`: o total gravado é a soma de `ml`; `aguaMl` pode ser omitido e, se vier, tem de ser igual à soma (senão `RECUSADO`: "O total do dia não bate com a soma das marcações."). Remover uma marcação = reenviar o dia sem ela; zerar = `"registros": []`.
- Sem `registros` (formato antigo, `aguaMl` obrigatório): grava só o total e NÃO mexe nas marcações guardadas.
- Limites por registro do lote (viram `RECUSADO` com motivo fixo, sem derrubar o lote): até **100** marcações por dia; cada `ml` inteiro **1..5000**; `id` da marcação 1..64 caracteres, único no dia; `hora` obrigatória; total do dia 0..20000 (limite já existente); `data` não futura e até 60 dias para trás; `alteradoNoAparelhoEm` até 2 dias no futuro. Sem `registros`, `aguaMl` 0..20000 como antes.

`GET /aluno/agua?de=&ate=` (sem parâmetros: últimos 7 dias) -> 200, lista por data decrescente:
```json
[ { "data": "2026-12-18", "aguaMl": 750,
    "registros": [ { "id": "m1", "hora": "2026-12-18T14:03:00Z", "ml": 250 }, ... ] } ]
```
- `registros` SEMPRE vem (vazio para dia que só teve total). Aparelho antigo ignora o campo novo. Se a soma dos `registros` for menor que `aguaMl` (dia mexido por aparelho antigo), `aguaMl` é o total; a lista mostra só o detalhado.
- A leitura da equipe (`GET /alunos/{id}/agua`) e a exportação do aluno trazem o mesmo formato.

### 3. Onde fica hoje a meta do treinador (sem mudança no backend)
`aguaLitros` dentro do conteúdo da dieta publicada (`ConteudoDieta.aguaLitros`, 0,1 a 20 L com uma casa; o treinador escreve no cartão "Total do dia" do editor). No app: `app/src/app/aluno/dieta.tsx:29-32` lê `dados.dieta.conteudo.aguaLitros` e só monta o `CartaoAguaDoDia` quando ela existe (`meta ? <CartaoAguaDoDia metaLitros={meta} .../> : null`); no Início, `app/src/app/aluno/index.tsx:126` (`case 'agua'`) faz o mesmo com `dietaDoPlano.conteudo.aguaLitros`. Ou seja, hoje o cartão da água SÓ aparece com meta do treinador. Para a meta do aluno funcionar, a tela precisa mostrar o cartão também sem `aguaLitros` (usando `metaMl` da preferência) e comparar: treinador definiu -> vale a dele + "Meta definida pelo seu treinador"; senão vale `metaMl`; sem nenhuma, o cartão aparece sem barra de meta. Conversão: `metaMl = aguaLitros * 1000`.

## Decisões da tela (app, 18/12)
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| T1 | Volume do aluno | `dominio/aguaDoDia.volumeDeAgua`: abaixo de 1.000 ml em ml ("750 ml"), a partir dele litros com 2 casas ("1,00 L", "1,75 L"); algarismos tabulares na fonte do app (sem a mono). `litrosParaTela` (ficha do treinador) não mudou | Gustavo (pedido) / Claude |
| T2 | Onde o cartão aparece | Sempre no Início (compacto) e na aba Dieta, mas só depois de a dieta ser lida (do servidor ou a salva); com erro ao ler a dieta, não aparece (a meta não troca na tela). "Ver como o aluno" também mostra sempre | Claude |
| T3 | Botões | Um por recipiente ("Copo 250 ml", nome acessível "Somar Copo, 250 ml"); "Outro valor" (campo + ml/L, Enter soma) só no cartão inteiro, numa linha própria. Os −/+ de copo saíram | Gustavo (pedido) |
| T4 | Lista do dia | Mais recente primeiro, hora de Brasília + quantidade; tocar troca a linha por "Remover 250 ml das 14:03?" com Cancelar/Remover (sem janela, sem desfazer). Só no cartão inteiro | Gustavo (pedido) |
| T5 | Dia mexido por aparelho antigo | O que o total tem a mais que a soma da lista aparece como "Sem horário"; ao somar ou remover, vira marcação(ões) à 00:00 de Brasília (até 5 L cada) para não sumir ao regravar a lista | Claude |
| T6 | Teto | 20 L e 100 marcações por dia: os botões apagam com o motivo numa linha embaixo | Claude |
| T7 | Bloco "Água" da Conta | Peça `aluno/conta/PreferenciasDaAgua` nos `extras` da folha (não mexe em `ui/PreferenciasDoApp`): lista com ↑/↓, editar (inline, erro por campo, foco no primeiro), remover com `PainelConfirmacao`, "Adicionar recipiente" apagado em 3 com "Limite de 3 recipientes."; a meta em litros ("2,5"; número ≥ 100 sem unidade é lido em ml), "Salvar meta" e "Tirar minha meta" | Claude |
| T8 | Meta do treinador na Conta | Lida da dieta salva no aparelho (`repositorio.lerDieta`, sem GET daqui): quem nunca abriu a dieta vê o campo da própria meta, e o cartão continua usando a do treinador | Claude |
| T9 | Link do cartão para as preferências | `/aluno/conta?secao=aparencia` abre a folha (também sem internet) | Claude |
| T10 | Offline | Recipientes e meta num documento local (`preferenciaDeAgua`, kv/SQLite), LOCAL até o PUT dar 204; o GET guarda a do servidor como ENVIADO sem pisar na LOCAL; a resposta de um GET que começou antes de uma mudança é descartada. SQLite esquema 9 (`agua_do_dia.registros`, nula = dia de antes: vai sem o campo). LOCAL entra no `reterSoAFila` | Claude |

## Passos
- [x] 1. Backend: V165, entidade/DTOs/upsert/serviço/controller em `api/.../agua`, exportação, anonimização
- [x] 2. Testes de integração (`AguaDoDiaIntegrationTest`), contagens de migrations (`FlywayMigrationIntegrationTest`, `PapeisBancoIntegrationTest`), seções omitidas da exportação (`PrivacidadeIntegrationTest`)
- [x] 3. App: tipos em `api/tipos.ts`, depósito offline e regra pura em `dominio/` (formato ml/L, soma por recipiente), tela (agente da tela)
- [ ] 4. e2e: recipientes, somar, ml x L na virada de 1.000, remover registro, meta treinador x aluno, offline, 360/390/430 sem rolagem horizontal
- [ ] 5. PR com os 7 checks, merge

## Fora do escopo
- Rota de DELETE de marcação (remover é reenviar o dia).
- Decidir no servidor qual meta vale.
- Reaproveitar a preferência do treinador (a dele é a meta da dieta).
- Espelho do `aguaMl` de dias antigos em marcações (sem backfill: dias gravados antes da V165 ficam com `registros: []`).

## Evidências
- Backend: `mvn test` de AguaDoDiaIntegrationTest (20 testes, 11 novos), FlywayMigrationIntegrationTest, PapeisBancoIntegrationTest, ArquiteturaTest e PrivacidadeIntegrationTest: rc=0 (o V165 foi conferido pelo analisador do `classificar-migrations.sh` e sai `compativel`; `classificar-migrations.test.sh` ok). `mvn verify` completo: pela CI.
- Mudança de contrato para o app: `AguaRegistrada` ganha `registros`; a exportação ganha a seção `preferenciaDeAgua` (tipo espelhado no app, se houver).
