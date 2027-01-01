# Temporadas na gamificação

Situação: Em andamento (parte 1 de 3, API e regras) · Onde: branch `temporadas-23-12` · Atualizado: 23/12/2026

## Objetivo
O rank passa a ser por temporada de 13 semanas, igual para todas as consultorias, com histórico para sempre.
Substitui o XP e os limites de patente de `gamificacao-ranks-e-emblemas-22-12.md` a partir de 04/01/2027.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| T1 | Temporadas | 13 semanas, segunda a domingo, Brasília; a 1ª começa em 04/01/2027 e as seguintes emendam (datas só em `regras/Temporada`) | Gustavo |
| T2 | XP por semana | Treinos até 70 pela meta (acumulado arredondado; parcial vale metade), semana cumprida 20, recorde 5 (2 por semana); emblema não dá XP | Gustavo |
| T3 | Patentes | 0, 150, 325, 500, 675, 850, 1000, 1150; três divisões iguais, menos Lenda | Gustavo |
| T4 | Fechamento | 72 h depois do fim; fechada, não muda | Gustavo |
| T5 | Transição | Por data no servidor: antes de 04/01/2027 00:00 de Brasília vale a regra de hoje; depois, a temporada. "Pré-temporada 2026" é gravada pela regra antiga, com o mesmo fechamento de 72 h | Coordenador |
| T6 | Treino por dia | Conta um por dia (o melhor), como hoje | Execução |
| T7 | Plano mudou na semana | Entram as versões treinadas e as vigentes em algum dia da semana (vigente = do dia da publicação, ou do `inicio` se posterior, até a próxima publicação); vale a menor meta. Com mais de uma versão prevista, a semana é cumprida no dia em que os dias treinados alcançam a menor meta. Com dia fixo, a meta são os dias da semana distintos | Execução |
| T8 | Aviso | Reaproveita o tipo `EMBLEMAS` (mesma preferência, migration só aditiva): o título do push é "Conquista nova" | Execução, a confirmar |
| T9 | Moldura do rank | Não é um valor novo de `moldura`: é uma escolha à parte (`molduraDaTemporada`), com o rank da temporada anterior já fechada; a moldura comum continua valendo por baixo | Execução |
| T10 | Pré-temporada no fim | Também mostra a tela de fim e o aviso de resultado em 07/01; não há aviso de 7 dias antes dela | Execução, a confirmar |

## Simulação (13 semanas, meta = dias fixos dos planos de demonstração)
Cada célula: XP e patente com 0, 1 e 2 recordes por semana treinada.

**Cumprimento espalhado** (toda semana perto da mesma fração):

| Meta | Cumpre | 0 recorde | 1 recorde | 2 recordes |
| --- | --- | --- | --- | --- |
| 3 | 50% | 467 Prata I | 532 Ouro III | 597 Ouro II |
| 3 | 80% | 826 Platina I | 891 Diamante III | 956 Diamante I |
| 3 | 100% | 1.170 Lenda (sem. 13) | 1.235 Lenda (13) | 1.300 Lenda (12) |
| 4 | 50% | 455 Prata I | 520 Ouro III | 585 Ouro II |
| 4 | 80% | 800 Platina I | 865 Diamante III | 930 Diamante II |
| 4 | 100% | 1.170 Lenda (13) | 1.235 Lenda (13) | 1.300 Lenda (12) |
| 5 | 50% | 462 Prata I | 527 Ouro III | 592 Ouro II |
| 5 | 80% | 728 Platina III | 793 Platina I | 858 Diamante III |
| 5 | 100% | 1.170 Lenda (13) | 1.235 Lenda (13) | 1.300 Lenda (12) |
| 6 | 50% | 455 Prata I | 520 Ouro III | 585 Ouro II |
| 6 | 80% | 721 Platina III | 786 Platina II | 851 Diamante III |
| 6 | 100% | 1.170 Lenda (13) | 1.235 Lenda (13) | 1.300 Lenda (12) |

**Semanas inteiras ou nada** (igual para metas 3 a 6):

| Cumpre | 0 recorde | 1 recorde | 2 recordes |
| --- | --- | --- | --- |
| 50% (7 semanas) | 630 Ouro I | 665 Ouro I | 700 Platina III |
| 80% (10 semanas) | 900 Diamante II | 950 Diamante I | 1.000 Mestre III |
| 100% | 1.170 Lenda | 1.235 Lenda | 1.300 Lenda |

Leitura: Lenda só no fim e para quem praticamente não falha; 80% passa do meio; 50% chega a Prata ou Ouro. Curva mantida.

## Contrato da API
O app nunca calcula temporada: usa `modo` e `temporada`.

- `modo`: `PERMANENTE` (antes de 04/01/2027; tudo como hoje e `temporada` nula) ou `TEMPORADA`.
- `temporada`: `{codigo, nome, inicio, fim, diasRestantes}` (`diasRestantes` 0 = termina hoje). `codigo` = ano × 10 + número (`20271`); a Pré-temporada é `20260`.
- `rank`: `{codigo, nome, divisao}` (`divisao` nula na Lenda).
- `temporadaDoHistorico`: `{codigo, nome, inicio, fim, rank, xp, semanasCumpridas, treinos, recordes, encerrada}` (`inicio` nulo na Pré-temporada; `encerrada` falso durante as 72 h).

| Rota | O que muda |
| --- | --- |
| `GET /aluno/gamificacao` | + `modo`, `temporada`, `molduraDaTemporada` (`{temporada, rank, emUso}` ou nulo). Em `TEMPORADA`, `xp`/`patente`/`seguinte` são da temporada atual |
| `GET /aluno/gamificacao/temporadas` (nova) | `{melhor, itens}`: `itens` sem a atual, da mais nova para a mais antiga; `melhor` considera também a atual e é nulo sem nenhuma |
| `GET /aluno/gamificacao/novidades` | + `fimDeTemporada`: `{encerrada: temporadaDoHistorico, nova: temporada}` ou nulo |
| `POST /aluno/gamificacao/temporada/comemorada` (nova) | Sem corpo. `{fimDeTemporada}` só para a chamada que marcou como vista (dois aparelhos: uma); as outras, nulo. Chamar logo antes de mostrar |
| `PUT /aluno/gamificacao/moldura` (nova) | `{usar}`; 204; 422 `MOLDURA_INDISPONIVEL` sem temporada anterior fechada |
| `GET /aluno/gamificacao/ranking?periodo=TEMPORADA\|MES&mes=` | + `periodo` na resposta. Sem `periodo` = `MES` (como hoje). Desde 29/12, `TEMPORADA` vale também na pré-temporada (soma todo o XP até aqui) e a resposta leva `preTemporada` |
| `GET /aluno/gamificacao/extrato` | Em `TEMPORADA`, só a temporada atual |
| `GET /aluno/gamificacao/emblemas` | Em `TEMPORADA`, `xp` = 0 (não mostrar "+XP") |
| `GET /aluno/gamificacao/regras`, `GET /consultoria/gamificacao/regras` | + `modo`, `temporada`. `xp` em `TEMPORADA`: `treinosNaSemana` 70, `semanaCumprida` 20, `recorde` 5, `recordesPorSemana` 2, `maximoNaSemana` 100, `emblema` zerado e **sem** `treinoCompleto`, `treinoParcial` e `recordesPorDia` (no modo permanente é o contrário: os campos de temporada não vêm). Patentes, `total` e nomes pela temporada atual |
| `GET /alunos/{id}/gamificacao` | + `temporadas` (`{melhor, itens}`); `resumo` como o do aluno |
| `GET /alunos?patente=` | Patente da temporada atual |
| `GET /aluno/comunidade/perfis/{autorId}` | + `temporadas` (`[{codigo, nome, rank}]`, sem XP) e `molduraDaTemporada` (`{temporada, rank}`); ausentes se vazios, reservado ou gamificação desligada |

Aviso: sino e push `conquistas` (destino `/aluno/conquistas`), às 10h de Brasília: faltando 7 dias (só quem treinou na temporada) e no
resultado (depois das 72 h).

## Passos
- [x] 1. Parte 1: regras, migration V243, motor, rotas, privacidade, testes e docs — commit/run: — (24/12, local: 17 classes das áreas tocadas verdes; `mvn verify` fica para o lote)
- [x] 2. Parte 2: telas do aluno (Início, Conquistas, perfil do colega, fim de temporada, moldura, ranking, Como funciona, Ajuda do aluno) — commit/run: — (24/12, local; `e2e/temporadas.spec.ts`; a moldura começa desligada e o aluno liga em Meu perfil)
- [ ] 3. Parte 3: telas do treinador (Configurações, ficha, filtro, Ajuda do treinador) — commit/run: —

As três sobem juntas: nenhuma tela pode ficar no ar com a regra antiga e a nova misturadas.

## Fora do escopo
- Prêmio por temporada, temporada própria por consultoria e tipo de push novo.

## O que ficou para trás
- Ajuda do aluno e do treinador: entram com as telas (partes 2 e 3).
- App nativo antigo depois de 04/01 não conhece os campos novos: precisa de OTA ou APK junto.
- Depois de 04/01/2027, o ranking de janeiro ignora 01–03/01: não se somam as duas regras.
- A confirmar: a partir de 2028 as temporadas seguem emendadas de 13 em 13 semanas, então o início anda para trás no calendário ("Temporada 1 · 2032" começa em 29/12/2031).
- Aluno inativo desde antes da gamificação (sem linha nela) não ganha Pré-temporada: não tinha rank calculado.
- Os emblemas de semana cumprida e ciclo fechado seguem a regra de antes (só as versões treinadas); o XP e o histórico da temporada usam a menor meta.
- Falta revisão independente (migration e isolamento).
