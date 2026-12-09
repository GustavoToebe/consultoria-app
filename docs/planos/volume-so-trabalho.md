# Volume e séries: contar todas ou só as de trabalho

Situação: Concluído no app (09/12/2026): os totais contam só as séries de trabalho por padrão (reunião de 08/12, decisão do Gustavo); a opção da consultoria fica sem tela · Onde: main (PRs #190 e o de `front/volume-so-trabalho`) · Atualizado: 09/12/2026

Fonte: pedido do Saraiva e do Gustavo em 01/12/2026 (conversa). Validade: vale enquanto `dominio/treinoAoVivo.ts`, `dominio/relatorio.ts`, `dominio/semana.ts` e `consultoria/ConfiguracaoConsultoria.java` não mudarem; o mapa foi lido em 01/12 sobre a árvore da `origin/main` be46ab01 (arquivos de domínio sem edição das outras branches). **Nada sobe antes de o Gustavo ver** (push só com o ok dele, depois de rodada-apk-2, editores, telas-tela-larga e tags, nessa ordem).

## Objetivo
O treinador escolhe, para a consultoria inteira, se "Volume" e "Séries" (totais) somam TODAS as séries feitas (padrão, como hoje) ou SÓ AS DE TRABALHO, sem aquecimento e sem feeder set (categoria de preparação). Back off, top set, rest pause, cluster etc. são trabalho e contam.

## Mapa (01/12)
- **Tudo é calculado no app, na hora, sobre o registro local; nada é gravado.** A API não grava total de volume nem de séries (`sessao_concluida` não tem coluna disso) e não soma volume em consulta; a única soma de repetições está em `SincronizacaoService` (por série, no salvar da execução, não é total). Logo **não há o que recalcular nem "valer só daqui para a frente"**: a opção vale na leitura, para o histórico inteiro, e a API não precisa de regra de conta (só entrega a configuração).
- Soma de volume (duas implementações da mesma regra): `dominio/treinoAoVivo.volumeDaSessao` (:28, ao vivo, Salvar treino, concluído, story) e `dominio/relatorio.volumeDoExercicio` (:255, Histórico, `CargasPorDivisao`, `pdfCargas`). Contagem de séries: `treinoAoVivo.seriesMarcadas` (:48, todas as marcadas), `semana.serieContaNaContagem` (:32, a contagem "de trabalho" por exercício, exclui AQUECIMENTO e PREPARACAO) e `contagemDoTreino`/`inspetorDoTreino` (contagem CADASTRADA do plano, no editor do treinador: não é "feita", fica como está).
- Classificação que já existe: papéis `AQUECIMENTO`, `PREPARACAO`, `TRABALHO`, `POS_TRABALHO`, `OUTRO` em `ConfiguracaoConsultoria.Papel` (API) e `dominio/metodologia.ts` (app); FEEDER é PREPARACAO. A série executada grava só o `tipo` (código); o papel vem da metodologia da versão do plano.
- Telas e textos que mostram os totais: `ResumoAoVivo`, `SalvarTreino`, `sessao/[uid]/concluido.tsx`, `CartaoDoTreino` (totais de baixo), Histórico (`HistoricoPorSemana`), `CargasPorDivisao`, `pdfCargas`, Ajuda (`conteudo.ts`).
- Recordes ("Maior volume" por série, só séries sem técnica) não são total: ficam fora.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Opção | `TODAS` (padrão) ou `SO_TRABALHO`, por consultoria; padrão = todas, ninguém muda sem escolher. **Substituída em 09/12:** padrão `SO_TRABALHO` para todos (aquecimento e feeder fora do volume e das séries), `TODAS` só explícito | Gustavo/Saraiva, 01/12; Gustavo, 09/12 (reunião de 08/12) |
| D2 | O que é preparação | `AQUECIMENTO` e `PREPARACAO` (feeder set incluído); papel `TRABALHO`, `POS_TRABALHO` e série sem papel (livre) contam, como já conta `semana.serieContaNaContagem` | Gustavo/Saraiva, 01/12 |
| D3 | Onde mora a regra | Uma regra pura no app (`dominio/`), usada pelas duas somas de volume e pela contagem de séries; a API só guarda e entrega a opção (não calcula total nenhum) | sessão principal, 01/12 (a confirmar com o Gustavo se quiser a regra também na API) |
| D4 | Onde se escolhe | Configurações › Padrões do acompanhamento, bloco "Volume e séries", mesma permissão do PUT parcial da marca (`MARCA_ALTERAR`), auditoria com resumo fixo | Gustavo/Saraiva, 01/12 |
| D5 | Rótulos | Com `SO_TRABALHO`, "Séries de trabalho" e "Volume de trabalho"; o cartão do story segue mostrando por exercício as séries feitas por tipo (rodada 2 do APK); só os totais seguem a opção | Gustavo/Saraiva, 01/12 |
| D6 | Migration | V125, a próxima livre (o main vai até a V124, inadimplência; a das tags já está no main como V121); renumerar no merge se aparecer outra V125 | Gustavo, 01/12 |

## Passos
- [x] 1. Mapa (app e API) — leitura sobre a `origin/main`
- [ ] 2. Regra pura no app (`dominio/`) com teste, e as duas somas e a contagem passando por ela (parâmetro com padrão `TODAS`, sem mexer em tela) — commit: —
- [ ] 3. API: migration V125, campo na consultoria, PUT parcial da marca (permissão, auditoria), entrega ao aluno (o que já baixa offline), testes — commit: —
- [ ] 4. Revisão independente (migration e contrato) — commit: —
- [ ] 5. Depois da rodada-apk-2 no main (merge do main antes): telas do aluno (topo, Salvar treino, concluído, story, Histórico, PDF, Ajuda) com o rótulo certo — commit: —
- [ ] 6. Configurações › Padrões do acompanhamento: bloco "Volume e séries" — commit: —
- [ ] 7. Verificação (`mvn verify`, tsc, lint, jest, e2e da configuração e do topo do treino com as duas opções, capturas) e relatório — commit: —

## Fora do escopo
- Recordes pessoais e "Maior volume" por série.
- Contagem cadastrada do plano no editor do treinador (`contagemDoTreino`).
- Mudar o total "Séries" do cartão do story sem o Gustavo pedir (segue todas as séries feitas quando a opção é `TODAS`).

## O que ficou para trás
- (a preencher na entrega)
