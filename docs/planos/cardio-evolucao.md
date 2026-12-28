# Cardio C2: evolução do cardio

Situação: Em execução (C2-00 a C2-05 feitos e revisados; falta a CI) · Onde: branch `cardio-evolucao` · Atualizado: 28/12/2026

Depende de [C1](cardio-registro-e-imagem.md) mesclada (tabela `registro_cardio`, rotas e fila) e da frente de ranking/elos (mexe em
`gamificacao/**` e nos textos). Base lida: `origin/main` em `13e0a7778`; conferir de novo ao começar.

## Objetivo
Aluno e treinador veem a evolução do cardio (totais, gráficos e recordes), o treinador compara o pedido com o feito, há emblemas
de cardio sem XP e o Over lê os registros. Sem APK novo.

## Onde o pedido não bate com o código
- "Melhor km" não existe sem parciais: o nome é **ritmo médio** (bike: velocidade média).
- O plano publicado pode pedir distância sem tempo, ou intervalado sem `duracaoMin`: o "Pedido" do intervalado é o tempo total
  calculado (regra de `tempoTotalDoBloco`, D6 de [cardio-e-hiit](cardio-e-hiit.md)), que hoje só existe no app e precisa de espelho
  no Java.
- Emblema hoje dá XP pela raridade (só `DIARIO` dá zero) no modo permanente; na temporada nenhum dá. A família nova precisa dar
  zero nos dois.
- O motor só recalcula com o evento `AtividadeDoAluno`: o serviço do cardio passa a publicá-lo (na C1 não publica).
- Há um catálogo de 54 emblemas preso em testes (`CalculoTest`, `GamificacaoIntegrationTest`).

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Totais | Semana (a mesma do resto do app, `dominio/semana`) e mês, km e minutos, por tipo. Sem distância soma só minutos. Inclui plano e avulso | Pedido |
| D2 | Gráficos | Ritmo médio e distância por registro, por tipo, no padrão `react-native-svg` de `GraficoDeTreinos`; sem biblioteca | Plano |
| D3 | Recordes | Por tipo: maior distância, maior tempo, melhor ritmo médio em registros a partir de 1, 5 e 10 km. Calculados dos registros, nada gravado; corrigir ou apagar o registro muda o recorde | Pedido |
| D4 | Emblemas | `CARDIO_5K`, `CARDIO_10K` (num registro só) e `CARDIO_100KM` (somados), família `CARDIO`, 0 XP nos dois modos. Contam registros com distância de corrida, esteira e caminhada | Famílias e zero XP: pedido; quais tipos contam: sugestão, dono confirma |
| D5 | Emblema ganho | Não sai (regra atual), mesmo que o registro seja corrigido | Código |
| D6 | Pedido x feito | "Pedido 40 min · Feito 31 min" (ou km, se o plano pediu distância). Só ✓, sem registro: "Feito, sem tempo informado". Sem nota, cor ou opinião | Pedido |
| D7 | Over | Lê com `REGISTRO_LER`: data, tipo, tempo, distância, ritmo, do plano ou avulso. **Não envia batimento, calorias nem esforço** ao provedor de IA | Sugestão (minimização); dono confirma |
| D8 | Cálculo | No app, sobre os registros da C1 (`GET` sem janela curta). `shortcut:` lista inteira do aluno; paginar quando passar de alguns milhares | Plano |

## Dados e contratos
- **Sem tabela nova.** Migration só se `conquista_aluno` precisar (o tipo é texto; hoje não precisa).
- `GET /alunos/{alunoId}/cardios` ganha `pedido: {duracaoSeg?, distanciaM?}` nos vinculados, lido da versão executada.
- "Ver treino": os registros da sessão (mesma data, versão e `sessaoUid`) com o `pedido`; vêm da rota acima, sem mudar
  `ComparacaoDoTreino` (`IndiceVersao` está em PR aberta).
- Gamificação: `Familia.CARDIO`, critérios de maior distância e soma, `Fatos` com os cardios não removidos, `xp() = 0` para a
  família; o app espelha a família (cor, desenho, texto).
- Over: ferramenta nova `ver_cardios_do_aluno`, com a mesma trava de saúde que o assistente usar (`SaudeNaIa`, em PR aberta) e o
  escopo de alunos de quem pergunta.
- Offline: telas do aluno usam os registros do servidor fundidos com os do aparelho (C1-02); sem rede mostram o que há, dizendo
  que é parcial.

## LGPD
Nada novo guardado. O Over passa a mandar treino de cardio ao provedor: o trecho do aviso de privacidade sobre o assistente já
cita "os treinos feitos"; o dono confirma se precisa citar cardio.

## Passos

As telas (C2-03 e C2-04) seguem o "Aceite comum das telas" da [C1](cardio-registro-e-imagem.md).

### Onda 0
- [x] C2-00. Regra pura (`executor`). Escrita: `app/src/dominio/evolucaoDoCardio.ts` e `.test.ts` (totais, séries dos gráficos,
  recordes, texto pedido x feito), `app/src/api/tipos.ts` (PR). Testes: virada de semana e de mês, sem distância, limiares de 1, 5
  e 10 km, unidades por tipo — feito em 28/12, sem commit

### Onda 1
- [x] C2-01. API: pedido e emblemas (`executor`). Escrita: `api/.../cardio/*`, `gamificacao/{LeitorDeFatos,FatosRepository}.java`,
  `gamificacao/regras/{Familia,Emblema,Criterio,Calculo}.java`, `CalculoTest`, `GamificacaoIntegrationTest`,
  `CardioRegistroIntegrationTest`. Testes: 0 XP no modo permanente e na temporada; avulso ganha emblema e não ganha XP, semana nem
  ranking; retroativo entra já visto; intervalado em Java bate com o app; isolamento — feito em 28/12, sem commit. O `GET` de cardios
  perdeu o teto de 1 ano (D8). Não publicar antes da C2-03: o app atual não conhece a família `CARDIO`
- [x] C2-02. Over (`executor`). Escrita: `agente/ferramentas/*` (PR) e o teste da ferramenta (PR). Testes: sem `REGISTRO_LER`,
  outra consultoria, sem campos sensíveis — feito em 28/12, sem commit

### Onda 2
- [x] C2-03. Aluno (`executor-front`). Escrita: `aluno/cardio/*` (evolução, novo), `app/aluno/historico.tsx`, emblemas
  (`api/gamificacaoTipos.ts`, `dominio/{gamificacao,explicacaoDaGamificacao}.ts`, `ui/Emblema.tsx`, `aluno/conquistas/*`,
  `treinador/gamificacao/{CartaoDosEmblemas,OQueOAlunoVe}.tsx`), `e2e/cardio-evolucao.spec.ts` — feito em 28/12, sem commit
  (`aluno/cardio/{EvolucaoDoCardio,CartaoEvolucaoDoCardio}.tsx`; cartão na aba Treinos, sem mudar as abas). `aluno/conquistas/*`,
  `explicacaoDaGamificacao.ts` e `OQueOAlunoVe.tsx` não precisaram mudar. Contagem 54 → 57 também na Ajuda e no
  `ajuda-do-assistente.json`
- [x] C2-04. Treinador (`executor-front`). Escrita: `treinador/CartaoCardio.tsx`,
  `treinador/treinoConcluido/{FolhaTreinoConcluido.tsx,useRegistroDoTreino.ts}`, `e2e/cardio-treinador.spec.ts`. Depende de C2-03
  só se compartilhar o gráfico (então em sequência) — feito em 28/12, sem commit ("Ver evolução" em
  `treinador/FolhaDaEvolucaoDoCardio.tsx`). O modal da lista do Início (`ModalDoTreinoConcluido`) continua com "Cardio · feito"

### Onda 3
- [x] C2-05. Ajuda e regras (`executor-rapido`): `ajuda/conteudo.ts` (PR), `ajuda-do-assistente.json` (PR), textos da gamificação
  ("elo", conforme a frente de ranking), `docs/regras/` — feito em 28/12, sem commit (`docs/regras/api-integracoes-e-plataforma.md`,
  `ajuda/conteudo.ts`; geradores `gerar-ajuda-do-assistente.mjs` e `gerar.mjs` rodados sem erro; `npx jest src/ajuda` no fim)

## Perguntas para o dono
Em 28/12 a implementação (C2-00 a C2-02) seguiu as três sugestões.

1. Bike conta nos emblemas de 5, 10 e 100 km? Sugestão: não (só a pé); bike ficaria fácil demais.
2. O Over pode receber batimento e calorias? Sugestão: não.
3. Os emblemas de cardio aparecem no perfil visto pelos colegas, como os outros? Sugestão: sim; não mostram saúde.

## Fora do escopo
Parciais por km, mapa e importação de relógio ([C3](cardio-gps-e-relogio.md)); XP ou ranking de cardio; meta de cardio por semana.

## O que ficou para trás
- Nada ainda.
