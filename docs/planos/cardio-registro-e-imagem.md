# Cardio C1: registro, cardio avulso e imagem

Situação: Implementado na branch, falta revisão separada e fila de lotes · Onde: branch `cardio-registro` (worktree `consultoria-app-cardio`) · Atualizado: 28/12/2026

Base: `origin/main` em `13e0a7778` (24/12), migration máxima V296. Se `formatoDoPacote`, `dominio/cardio.ts`, a fila offline
(`VERSAO_ESQUEMA` 13) ou o cartão de compartilhar mudarem antes de começar, conferir de novo. Seguinte: [C2](cardio-evolucao.md).
C3 (só plano): [GPS e relógio](cardio-gps-e-relogio.md).

## Objetivo
O aluno registra o que fez no cardio (tempo e, se quiser, distância e o resto), cronometra o contínuo, registra cardio por conta
própria e gera imagem para compartilhar. O treinador vê o que foi feito, separado em "do plano" e "por conta própria". Sem APK novo.

## Onde o pedido não bate com o código

| Pedido | Código | Saída |
| --- | --- | --- |
| Unidade por tipo | O plano publicado não leva o tipo do cardio (D14 de [cardio-e-hiit](cardio-e-hiit.md)): só o rótulo da máquina em `equipamento`; corrida ao ar livre, natação e outro saem sem nada | Chave nova no **topo** do pacote, `tiposDeCardio` (`exercicioId` → tipo). `pacoteNoFormatoAtual` não confere chaves do topo, então o app instalado não recusa. Sem tipo (cardio manual, troca), o aluno escolhe no resumo |
| Caminhada (C3) | `TipoDeCardio` não tem | O registro tem lista própria, com `CAMINHADA`; a coluna sem CHECK (como a V203), para crescer só com migration aditiva. A biblioteca não muda |
| "Conta por horário, não por contador" | O timer do intervalado já usa o relógio, mas o estado é do componente: sair da tela descarta | Persistir o cronômetro em andamento, contínuo e intervalado |
| Tempo do intervalado | `pularFase` adianta `inicioEm`, então o decorrido inclui o que foi pulado | `TimerDoBloco` ganha `puladoMs`; tempo feito = decorrido menos pulado, no máximo a soma das fases |
| "Cai no mesmo resumo" | O fim do timer já grava o ✓ | O ✓ continua gravando; o resumo abre depois, e fechá-lo não perde o ✓ |
| Imagem para cardio avulso | A tela da imagem (`concluido.tsx`) depende de uma sessão do plano | Rota própria de imagem do cardio |
| "Mesmo prazo dos outros registros" | É 60 dias para trás, nada no futuro, e pasta concluída trava | Igual; a trava da pasta só vale no vinculado ao plano |

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | O que se grava | Segundos e metros inteiros. Ritmo e velocidade são sempre calculados, nunca gravados. Nada é estimado | Plano |
| D2 | Do plano x avulso | Do plano = tem versão, sessão, exercício e série (os quatro ou nenhum). Um registro por série (bloco) e dia. Avulso: só o `id`; pode haver vários no dia | Plano |
| D3 | XP, semana, ranking | O avulso nunca grava em `execucao_serie` nem `sessao_concluida`; é isso que o deixa fora de XP, semana cumprida, ranking e das contas do painel (menos o "sem registro", D12). O cardio do plano segue como hoje (✓ em `execucao_serie`); o registro detalhado não conta nada | Pedido |
| D4 | Desmarcar o ✓ | Com registro preenchido, um painel avisa "Desmarcar apaga o que você registrou"; confirmando, o registro vira `removido`. Sem registro, desmarca direto | Sugestão; dono confirma |
| D5 | Exclusão | Marca `removido` (nunca apaga a linha), para o reenvio offline não ressuscitar | Plano |
| D6 | "Começar" x digitar | Os dois levam ao mesmo resumo. O prescrito aparece como sugestão ("Pedido: 40 min") e um botão "Usar" preenche; salvar sem tocar não grava o prescrito | Pedido |
| D7 | Um cronômetro por vez | Começar outro pede, em painel, para finalizar ou descartar o atual. Faixa "Cardio em andamento" no Início e no Treino | Plano |
| D8 | Data | Do plano: a **data da sessão aberta na tela**, a mesma do ✓ em `execucao_serie` (inclusive sessão de ontem). Avulso: a do começo do cronômetro (virada do dia não muda); no digitado, a escolhida, com hoje de padrão | Plano |
| D9 | Unidade por tipo | Esteira, corrida e caminhada: min/km. Bike e outro: km/h. Remo: /500 m. Natação: /100 m (distância digitada em metros nesses dois). Escada: andares ou nível, sem ritmo. Elíptico: tempo e distância, sem ritmo. Sem distância: "—" | Pedido (elíptico e outro: plano) |
| D10 | Migration | `V368__registro_cardio.sql` (nasceu V390, renumerada no merge com a `main` de 28/12, que ia até a V367) | Plano |
| D11 | Dado de saúde | Batimento, calorias e esforço: o treinador só vê com `ALUNO_SENSIVEL_LER` (senão `restrito`), inclusive na exportação. Nunca em log, erro, auditoria ou imagem | Pedido + regra do projeto |
| D12 | Atividade e atenção | Desde 28/12 o cardio avulso conta como registro no "sem registro" (e, por usarem a mesma data, no "Aviso para quem sumiu" e nas automações de ausência); XP, semana, ranking e regras de atenção seguem sem ele. Excluir um cardio do plano pelo Histórico desmarca o ✓ | Dono, 28/12 |
| D13 | Fundo transparente | Só nos dois layouts novos (Cardio e Hoje teve); os 4 de força não mudam | Sugestão; dono confirma |
| D14 | Salvar marca o ✓ | Salvar o resumo de um cardio do plano marca o ✓ da série (cronômetro, digitado ou fim do intervalado), pelo mesmo caminho e data; sem isso o registro não contaria o treino. Teste em C1-02 e C1-05 | Plano |
| D15 | Trava de privacidade | Batimento e calorias **só aparecem na tela com o texto do aviso de privacidade aprovado e publicado**. A tabela e a API já nascem com as colunas; o resto da C1 não espera | Plano (mesmo critério que retém E2, E4 e E6) |

## Modelo de dados

```sql
CREATE TABLE registro_cardio (
  id uuid PRIMARY KEY,                       -- gerado no aparelho
  consultoria_id uuid NOT NULL,              -- @TenantId
  aluno_id uuid NOT NULL,
  data date NOT NULL,
  tipo varchar(30) NOT NULL,                 -- enum só no Java: ESTEIRA, BIKE, ELIPTICO, ESCADA, REMO,
                                             -- CORRIDA_AO_AR_LIVRE, CAMINHADA, NATACAO, OUTRO
  plano_versao_id uuid, sessao_uid uuid, exercicio_uid uuid, serie_uid uuid,  -- os quatro ou nenhum
  exercicio_id uuid,
  duracao_seg integer NOT NULL,
  distancia_m integer,
  inclinacao numeric(4,1),
  nivel numeric(5,1),                        -- carga ou nível do aparelho
  andares integer,
  batimento_medio smallint,
  calorias integer,                          -- só o que o aparelho mostrou
  esforco smallint,
  removido boolean NOT NULL DEFAULT false,
  alterado_no_aparelho_em timestamptz NOT NULL,
  recebido_em timestamptz NOT NULL DEFAULT now()
);
-- depois: índice (consultoria_id, aluno_id, data); único parcial
-- (consultoria_id, aluno_id, plano_versao_id, serie_uid, data) WHERE serie_uid IS NOT NULL;
-- por último: ALTER TABLE registro_cardio ADD CONSTRAINT fk ... (consultoria_id, aluno_id) REFERENCES aluno ON DELETE CASCADE;
```

A ordem (tabela, índices, FK no fim, uma FK só) é o que mantém a migration aditiva no classificador (`api-migrations.md`).
Totais nos testes: 241 para 242 em `FlywayMigrationIntegrationTest` e `PapeisBancoIntegrationTest`.

## Contratos

| Rota | Quem | Corpo / resposta |
| --- | --- | --- |
| `POST /aluno/cardios` | ALUNO | `{registros: [RegistroCardio]}` (até 100) → `LoteResponse` (`ACEITO`, `IGNORADO_ANTIGO`, `RECUSADO` + motivo) |
| `GET /aluno/cardios?de=&ate=` | ALUNO | Registros não removidos |
| `GET /alunos/{alunoId}/cardios?de=&ate=` | `REGISTRO_LER` | Idem, com `doPlano`, nome do exercício e `restrito` sem `ALUNO_SENSIVEL_LER` (batimento, calorias e esforço nulos) |
| `GET /aluno/painel` | ALUNO | Ganha `tiposDeCardio` no topo |

`RegistroCardio`: `id, data, tipo, planoVersaoId?, sessaoUid?, exercicioUid?, serieUid?, exercicioId?, duracaoSeg, distanciaM?,
inclinacao?, nivel?, andares?, batimentoMedio?, calorias?, esforco?, removido, alteradoNoAparelhoEm`.

- `POST /aluno/cardios` entra em `AcessoPausadoInterceptor.permitidoComContratoVencido` (só POST), como as outras rotas da fila.
- Rota de treinador com o escopo de alunos próprios e 404 para outra consultoria (`TravaDosAlunosPropriosCoberturaTest`).
- Vinculado: versão do próprio aluno, série existe nela, exercício é cardio (`IndiceVersao.deCardio`), pasta não travada.
- `id` que já é de outro aluno ou de outra chave: `RECUSADO` (mesma regra de `SincronizacaoService`), nunca sobrescreve.

### Limites (servidor; o app espelha em `dominio/`; a mensagem não repete o valor)

| Campo | Aceita | Mensagem |
| --- | --- | --- |
| data | até 60 dias atrás, nunca no futuro (Brasília) | as de `SincronizacaoService` |
| duração | 10 s a 10 h | "O tempo precisa ficar entre 10 segundos e 10 horas." |
| distância | 1 m a 500 km | "Confira a distância: até 500 km." |
| velocidade média | até: corrida, esteira e caminhada 30 km/h; bike e outro 80; elíptico 40; remo 25; natação 10 | "A distância não combina com o tempo. Confira." |
| inclinação | -10 a 40 % | "Inclinação de -10% a 40%." |
| nível | 0 a 999 | "Nível de 0 a 999." |
| andares | 1 a 2000 | "Andares de 1 a 2000." |
| batimento médio | 30 a 240 | "Batimento médio de 30 a 240." |
| calorias | 1 a 10000 | "Calorias de 1 a 10000." |
| esforço | 0 a 10 (como na sessão) | "Esforço de 0 a 10." |

## Offline e idempotência
- Depósito próprio nas duas implementações: tabela `registro_cardio` no SQLite (`VERSAO_ESQUEMA` 13 → 14; renumerar se outra
  frente subir antes) e chave `registrosCardio` na web. `cardioEmAndamento` fica no `kv` e leva o `id` do registro, criado ao começar (gravar o mesmo tempo duas
  vezes, por app morto ou duas abas, vira upsert). O cronômetro não é fila, mas entra no aviso do "Sair" e do "Excluir conta" numa frase à parte.
- Intervalado com registro não oferece o timer de novo (salvar de novo apagaria distância e esforço); desmarcar e apagar com o timer terminado encerra o cronômetro.
- Fila: último depósito do ciclo do `Sincronizador` (um 5xx dele não segura o treino). Rota ainda inexistente
  (`ehRotaNovaIndisponivel`) mantém `LOCAL`. 403 marca `FALHOU` com texto neutro, sem laço.
- Entra em toda conta de pendência, no aviso do "Sair", em `reterSoAFila` (só `LOCAL`) e na limpeza.
- `moverTreinoParaHoje` leva junto o cardio da sessão: cria um registro novo hoje, com `id` novo, e marca o antigo como
  `removido`. `descartarTreino` marca como `removido`. `removido` de um registro que o servidor nunca recebeu é aceito sem efeito
  (não vira `FALHOU`).
- Servidor: vinculado faz upsert pela chave natural; avulso, pelo `id`; os dois só atualizam se `alteradoNoAparelhoEm` for mais
  novo. Na tela, o do aparelho ganha do do servidor (vinculado casa pela chave natural, avulso pelo `id`), como `execucoesDoServidor`.
- `formatoDoPacote` não muda; só um teste prova que `tiposDeCardio` e pacote antigo passam.

## LGPD
- Exportação: seção `cardios` (com `REGISTRO_LER`; os três campos sensíveis só com `ALUNO_SENSIVEL_LER`).
- Anonimização e exclusão de conta: `batimento_medio`, `calorias` e `esforco` viram nulo (tempo e distância ficam, como carga e
  repetições).
- No aparelho vale o que já vale (sem backup do Android; "Sair" apaga).
- O aviso de privacidade não cita batimento nem calorias: precisa de texto aprovado pelo dono (ver "Perguntas").

## Imagem para compartilhar
- **Cardio:** ícone do tipo, distância grande, tempo e ritmo embaixo; sem distância, o tempo vira o número grande. Marca da
  consultoria e "via Overtraining" como nos atuais. Stories 9:16 e Feed 4:5. Desenho próprio.
- **Hoje teve:** treino de força do dia (se houve) e cada cardio do dia, um embaixo do outro. Cardio só com ✓ aparece com o nome
  e "feito", sem número. Se não couber, "+ N".
- **Fundo transparente:** novo `FundoDoCartao`. Quadriculado só atrás da prévia, **fora do `<svg>`** (a exportação da web
  serializa o SVG inteiro). Texto branco com contorno escuro (texto desenhado duas vezes) para ler sobre foto clara e escura.
  "Publicar na comunidade" some nesse fundo (vira JPEG).
- O tipo de dados da imagem não tem batimento, calorias nem esforço; há teste disso.
- A confirmar em aparelho: `toDataURL` do `react-native-svg` preserva a transparência no Android; o PNG salvo na galeria a
  mantém ao entrar no Instagram como figurinha; o compartilhar do sistema para Stories pode achatar o fundo (se achatar, o
  texto da tela orienta a usar "Baixar imagem").

## Passos

Arquivos são exclusivos do passo. `ui/lucideUsados.ts`, `e2e/api-falsa.ts` (PR) e `docs/planos/README.md` são do coordenador, que
acrescenta as rotas novas na API falsa **antes da onda 2**.
(PR) = arquivo alterado por PR aberta: integrar depois dela ou resolver no merge.

### Aceite comum das telas (C1-05, C1-06, C1-07, C2-03, C2-04)
- 360, 390, 430, 1280, 1366, 1920, 2560 e 3440 px, sem faixa vazia, sem buraco no cartão e sem rolagem horizontal.
- Claro e escuro, cor só por token, peças de `ui/`; layout estável, sem medir altura em JS.
- Texto explicativo em lista com ícones e frases curtas.
- Âmbar = alguém precisa agir; neutro = aguardando; vermelho = erro ou vencido.
- Motivo do botão desabilitado à esquerda, na linha dos botões. Sem confete.
- O PR diz quais testes mudaram porque a regra mudou.

### Onda 0
- [x] C1-00. Contrato e regra pura (`executor`). Escrita: `app/src/dominio/registroDeCardio.ts` e `.test.ts` (novos: unidades,
  ritmo, leitura dos campos, limites, do plano x avulso), `app/src/dominio/cardio.ts` e `.test.ts` (`puladoMs`, tempo feito),
  `app/src/api/tipos.ts` (PR), `app/src/api/rotas.ts` (PR), `app/src/api/rotas.test.ts`. Testes: jest dos três — commit/run: `e9e9ee84b` (e `16498fe51`)

### Onda 1 (dependem de C1-00)
- [x] C1-01. API (`executor`). Escrita: pacote novo `api/.../cardio/`, `db/migration/V368__registro_cardio.sql`,
  `execucao/AlunoAppService.java`, `execucao/dto/ExecucaoDtos.java`, `security/AcessoPausadoInterceptor.java`,
  `CardioRegistroIntegrationTest` (novo), `LimitesDoCardioTest` (novo), `FlywayMigrationIntegrationTest` (PR),
  `PapeisBancoIntegrationTest` (PR), `ArquiteturaTest` (PR, liberar o upsert nativo), `TravaDosAlunosPropriosCoberturaTest` (PR, se
  exigir), `security/AcessoPausadoInterceptorTest`. Entrega também o `completoDoAluno` do cardio, que a exportação (C1-04) usa. Testes: reenvio não duplica; duas séries e dois avulsos no dia; `removido`; limites; data fora do prazo e futura;
  pasta concluída; `id` alheio; isolamento (404); restrito; avulso não cria XP, semana nem ranking; rotas novas em contrato
  vencido — commit/run: `856eb2d0a` e `ceae6c85e`
- [x] C1-02. Offline (`executor`). Escrita: `app/src/offline/{banco,repositorioLocal,repositorioSqlite,sincronizacao}.ts`,
  `offline/AlunoProvider.tsx`, `offline/cardiosDoServidor.ts` (novo), `offline/offline.test.ts`,
  `offline/formatoDoPacote.test.ts`, `dominio/{treinosNaoEnviados,filaVisivel,excluirConta,prazoDeAcesso}.ts` e testes,
  `aluno/{SeloSincronizacao.tsx,useAvisoAoSair.ts}` e `aluno/conta/{LinhaDaSincronizacao,LinhaExcluirConta}.tsx` (contam o que
  falta enviar). Testes: nas duas implementações, envio,
  reenvio, `FALHOU`, fila retida, mover e descartar treino, salvar marca o ✓ na data da sessão, pausar, matar e reabrir o cronômetro, virada do dia — commit/run: `58c58e28d`
- [x] C1-03. Regra da imagem (`executor`). Escrita: `dominio/cartaoDoCardio.ts` e `.test.ts` (novos),
  `dominio/cartaoDoTreino.ts` e `.test.ts`, `dominio/layoutsDoCartao.ts` e `.test.ts` — commit/run: `43c62d7dc`

### Onda 2
- [x] C1-04. LGPD (`executor`; depende de C1-01). Escrita: `privacidade/{ExportacaoService,PrivacidadeDtos,AnonimizacaoService,
  AnonimizacaoRepositorio}.java` (PR), `PrivacidadeIntegrationTest` (PR) — commit/run: `c00bcbd95`
- [x] C1-05. Telas do aluno (`executor-front`; C1-00 e C1-02). Escrita: `aluno/cardio/*` (cronômetro, resumo, faixa em
  andamento; `TimerDoIntervalado` e testes), `aluno/CartaoSerieDeCardio.tsx`, `aluno/ExercicioAluno.tsx`,
  `app/aluno/cardio/registrar.tsx` (novo), `app/aluno/index.tsx` (também mexido pela frente de ranking), `app/aluno/treino.tsx`,
  `app/aluno/historico.tsx`, `dominio/abasDoHistorico.ts` e `.test.ts`, `app/aluno/_layout.tsx` (PR; registra também a rota da
  imagem da C1-07, se o layout listar as telas),
  `e2e/cardio-registro.spec.ts` (novo). "+ Registrar cardio" no Início e no Treino; some na prévia do treinador — commit/run: `5b3ebd535`
- [x] C1-06. Telas do treinador (`executor-front`; C1-00 e C1-01). Escrita: `treinador/CartaoCardio.tsx` (novo),
  `dominio/fichaDoAluno.ts` e `.test.ts`, `app/treinador/alunos/[id].tsx` (PR), `treinador/preCarregarDaFicha.ts`,
  `e2e/cardio-treinador.spec.ts` (novo) — commit/run: `4e5c05d51`
- [x] C1-07. Imagem na tela (`executor-front`; C1-03; o caminho `/aluno/cardio/imagem?data=&id=` é o contrato com C1-05).
  Escrita: `aluno/CartaoDoTreino.tsx` e `.test.tsx`, `aluno/cartao/*`, `app/aluno/cardio/imagem.tsx` (novo),
  `app/aluno/sessao/[uid]/concluido.tsx`, `e2e/cardio-imagem.spec.ts` (novo). Testes: os dois layouts, sem distância, vários
  cardios no dia, transparente, sem batimento e calorias — commit/run: `9e3e10ebf`
  - Feito em 28/12. Além da lista: `aluno/cardio/TelaImagemDoCardio.tsx` e, em `aluno/cartao/`,
    `CartaoDoCardio`, `CompartilharCartao` (o bloco "Compartilhar", agora comum ao treino concluído), `SvgDoCartao` e `Quadriculado`.
  - Entradas: ícone de compartilhar no cartão Cardio do Histórico e a ação "Criar imagem" no aviso "Cardio salvo." (tela, folha e
    bloco do plano). Sobras da C1-05 fechadas: títulos em `dominio/telas.ts` e `tempoDoCardio` só em `dominio/cartaoDoCardio.ts`.
  - Evidência: jest relacionado (130), e2e `cardio-imagem` (12) e as telas tocadas (73).
  - Falta em aparelho: transparência do PNG no Android e no iOS e o envio aos Stories. Treino de versão antiga do plano não entra
    em "Hoje teve" (o conteúdo não está no aparelho).

### Onda 3
- [x] C1-08. Ajuda e regras (`executor-rapido`). Escrita: `ajuda/conteudo.ts` e `.test.ts` (PR),
  `api/.../ajuda/ajuda-do-assistente.json` (PR; gerar, não editar à mão), `docs/regras/{api-integracoes-e-plataforma (PR),
  app-sessao-e-offline,app-aluno-e-dieta,api-migrations (PR, total de migrations),api-aluno-ficha-e-dados (PR, LGPD)}.md`,
  `api/.../termos/aviso-de-privacidade.md` (PR; só com o texto aprovado, que libera batimento e calorias, D15) — commit/run: entra no commit do merge com a `main`
  - C1-08 (28/12): Ajuda, os dois geradores e `docs/regras/`. `aviso-de-privacidade.md` não mudou: texto não aprovado, então batimento e
    calorias seguem fora da tela (D15).

Verificação por passo: só as classes, specs e unitários tocados. Suítes completas no lote de integração. Há migration, dado de
saúde e rota nova: **revisão separada antes da fila**.

## Perguntas para o dono
1. **Respondida em 28/12:** texto aprovado e aplicado no aviso (`Termos.VERSAO` 2026-12-28; localização segue sem texto), na branch
   `elo-ranking-perfil`. Ligar `BATIMENTO_E_CALORIAS_LIBERADOS` (API e app) só depois do aviso publicado, em outro passo.
   Pergunta original: texto de privacidade para batimento, calorias e localização futura. Sugestão: acrescentar em "Dados de saúde" "os dados do
   cardio que você informar, como batimento médio e calorias", na mesma revisão do aviso que hoje retém E2, E4 e E6. Sem o texto aprovado, batimento e calorias não entram na tela (D15).
2. Desmarcar o ✓ apaga o registro (D4)? Sugestão: sim, com aviso.
3. Aluno que só faz cardio avulso deve sair do "sem registro" (D12)? Respondida em 28/12: sim.
4. Fundo transparente também nos 4 layouts de força (D13)? Sugestão: depois, se pedirem.

## Fora do escopo
- GPS, Health Connect e mapa: [C3](cardio-gps-e-relogio.md).
- Totais, gráficos, recordes, emblemas, prescrito x feito e Over: [C2](cardio-evolucao.md).
- Aviso ou vibração do intervalado com a tela bloqueada: o tempo continua certo pelo relógio, mas sem alerta.
- Cardio no treino ao vivo.

## O que ficou para trás
- Nada ainda.
