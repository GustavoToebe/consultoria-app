# Máquinas sem peso e troca de exercício (placas no aluno)

Situação: Entregue (falta ver no aparelho) · Onde: branch `placas-no-aluno` (worktree `consultoria-app-placas`, saída do `origin/main` em `20fc691b`; PR próprio, sem merge) · Atualizado: 02/12/2026

## Objetivo
(a) O aluno registra a carga em **placas** quando a máquina não tem o peso escrito; a carga segue em kg para fila, API, banco, volume e progresso.
(b) O aluno **troca o exercício só hoje** por qualquer um da biblioteca da consultoria quando a academia não tem a máquina do plano; carga e séries ficam no exercício escolhido e o treinador vê "Trocou X por Y (só hoje)".

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Carga | `carga` (kg) = `placas × peso da placa` em 2 casas; fila, API, banco, volume e progresso só veem kg | Gustavo (pedido de 01/12) |
| D2 | Limites | placas inteiras de 1 a 50; peso da placa de 0,5 a 50 kg (2 casas); padrão 5 kg; **produto até 2000 kg** (o teto da carga: 50 × 50 daria 2500; mesma regra no app e na API) | Gustavo + sessão (teto) |
| D3 | O que a série guarda | `execucao_serie.placas` e `.peso_da_placa_kg` (as duas ou nenhuma): o peso daquele registro. Mudar o peso não reescreve o passado | Gustavo |
| D4 | Servidor não consulta o peso atual ao sincronizar | O aparelho manda `placas` e `pesoDaPlacaKg` com a série; o servidor só confere `carga == placas × peso` (2 casas), os limites e recusa série com etapas ou sem exercício. Registro offline feito com o peso antigo mantém o peso antigo | sessão |
| D5 | Escolha kg ⇄ placas e peso | Por aluno e exercício, no servidor (`placas_do_exercicio`), vale em todos os aparelhos. `peso_da_placa_kg` nulo = nunca informado (o app conta 5 kg e mostra o aviso da primeira vez). Mudança do aluno: o `alteradoEm` mais novo vence | sessão |
| D6 | Quem ajusta o peso | Aluno (tela do exercício) e treinador (ficha: progresso ou histórico do exercício, nunca o editor do plano). Treinador: `ALUNO_ALTERAR` (permissão já existente) e lê com `REGISTRO_LER`; auditoria `PESO_DA_PLACA_ALTERADO` (resumo fixo, sem valor). Aluno anonimizado: 409 `ALUNO_ANONIMIZADO`; outra consultoria: 404 | sessão |
| D7 | Exercício livre (sem `exercicioId`) e série com etapas | Sem opção de placas (não dá para lembrar a escolha; a carga das etapas é calculada pelo servidor) | sessão |
| D8 | Texto | Aluno: "6 placas". Treinador: "6 placas (≈ 30 kg, estimado)" no histórico, progresso e resumo do treino; o histórico mostra o peso usado em cada registro ("placa de 5 kg"). Aviso da primeira vez: "Sem peso informado, cada placa conta como 5 kg. O progresso compara a mesma máquina." (na tela, nunca alert/confirm) | Gustavo |
| D9 | Opção da consultoria | `consultoria.aluno_troca_livre` (V131, padrão ligada); `PUT /consultoria/marca` (parcial: ausente mantém); `GET /eu` do aluno traz `alunoTrocaLivre`; o interruptor mora em Marca › Metodologia (as preferências de treino, `treinador/marca/CartaoMetodologia`) | Gustavo |
| D10 | Troca livre na sincronização | `exercicioId` da série vale se for alternativa da versão **ou**, com a opção ligada, exercício **ativo** da biblioteca da MESMA consultoria, do mesmo tipo do exercício do plano (cardio só por cardio). Consulta em lote (até 300 registros), nunca uma por registro. Opção desligada ou exercício de outra consultoria: `RECUSADO` | sessão |
| D11 | Série feita offline com a opção ligada e sincronizada depois de o treinador a desligar | Vira `RECUSADO` (aceito: a opção vale na hora de sincronizar, como pede o Gustavo; o app mostra o motivo no registro "Não enviado") | sessão (a confirmar no relatório) |
| D12 | Busca da troca livre | **Só online** (`GET /aluno/exercicios/busca?q=&paraExercicioId=`; sem lista no pacote offline: shortcut registrado). Offline o botão mostra "Para buscar outro exercício, conecte à internet." A troca já escolhida e as séries registradas funcionam offline como a troca por alternativa | sessão |
| D13 | Trava | Série já marcada prende a troca, como hoje no "Trocar só hoje" (a folha diz como destravar) | Gustavo |
| D14 | Migration | Só a V131 (SQL). Sobe o total de 128 para 129 (`FlywayMigrationIntegrationTest`, `PapeisBancoIntegrationTest`) | Gustavo |
| D15 | Limite aceito do último-vence (revisão independente, item 5) | O "mais novo vence" da escolha kg ⇄ placas e do peso vale por LINHA (aluno+exercício), não por campo: se o aluno liga as placas offline às 10:00, o treinador ajusta o peso às 10:05 e o aparelho envia às 10:10, o PUT inteiro do aparelho é ignorado e ele volta a ver o estado do servidor. O registro de série não depende disso (leva o próprio peso, D4). Trocar para campo-a-campo (`peso_alterado_em`) se aparecer reclamação | sessão (a confirmar no relatório) |
| D16 | Reenvio de registro já aceito (revisão, item 3) | Reenvio idêntico de uma série que o servidor já gravou NÃO vira `RECUSADO` se o treinador desligou a opção ou arquivou o exercício depois (idempotência vale mais que a regra da hora; D11 só vale para o primeiro envio) | sessão |
| D17 | Sem − e + na carga da série (pedido a mais, 01/12) | A linha da série do aluno (`LinhaDaSerie`) não tem mais os botões − e + da carga em nenhum tipo de série nem no modo placas: a caixa do peso fica com o espaço todo e mostra o valor inteiro, inclusive o sugerido ("102,5 kg", "12 placas"); o aluno digita. O bloco "Carga de trabalho de hoje" mantém os dele. Editor do treinador não muda | Gustavo (pedido dos alunos da Retroflex) |
| D18 | Decisões do Gustavo (02/12) sobre as pendências | Seletor kg\|Placas segue em todos os exercícios, inclusive peso livre (restringir a máquinas: lote-03); "Carga de trabalho de hoje" segue em kg (em placas: lote-03); nota reenviada depois de desligar a opção volta `RECUSADO` (ok); D15 por linha (ok); troca livre ligada por padrão (ok) | Gustavo |
| D19 | Linha da série: caixas iguais (02/12) | Carga e reps com a MESMA largura (dividem o espaço), ✓ de 52 px igual; a unidade ("kg"/"placas") vem logo depois do número; a 360 px, se não couber, avisar o Gustavo antes de diminuir a fonte | Gustavo |
| D20 | Placas só em máquina (02/12, o Gustavo testou #130 e #131 e aprovou) | O seletor kg|Placas só aparece quando o exercício feito é de **máquina**; barra, halter, peso do corpo etc. ficam só em kg, como antes. **"Máquina" = o campo que já existe**: `modalidade = MAQUINA` do exercício da biblioteca, que o plano de treino já leva para o aluno (`ExercicioPlano.modalidade`, o selo "Máquina" do cartão). Sem campo novo, sem migration e sem espelho no servidor: é regra de tela (`podeRegistrarEmPlacas` + `exercicioEhDeMaquina` em `dominio/cargaEmPlacas`); a API continua aceitando placas de qualquer exercício (D4, registro offline antigo). Exercício que não é de máquina ignora a escolha lembrada (`em_placas` guardado vira kg, sem apagar nada); as séries já registradas em placas continuam lidas como placas. **Troca só hoje:** o dia trocado herda a modalidade do principal (regra já existente de `exercicioDoDia`: a alternativa herda a prescrição); limite aceito: trocar um exercício que não é de máquina por uma máquina não oferece o seletor, e o inverso oferece sem necessidade. Subir quando o pacote levar a modalidade das alternativas | Gustavo (pedido) + sessão (o campo) |
| D21 | "Carga de trabalho de hoje" em placas (02/12) | Com o exercício em placas, o bloco mostra e recebe **placas** no lugar de kg: campo inteiro com "placas" colado ao número (como na série), `−`/`+` de 1 placa, sugestão apagada em placas (`placasDaSugestao`), linha minimizada ("Carga de trabalho de hoje · 12 placas · WS") e "Último registro: 12 placas em 23/11" (registro feito em placas) ou o kg de sempre (registro feito em kg). A base continua guardada em **kg** (`placas × peso da placa`, o peso da escolha do exercício): as séries em % da WS, a fila e a API não mudam. Placas mostradas são o kg da base arredondado ao peso da placa (62,5 kg com placa de 5 kg aparece como 13 placas até o aluno digitar; ao digitar, a base vira exatamente `placas × peso`) | Gustavo (pedido) |

## Contratos (fixados na Onda 0)
- API do aluno: `GET /aluno/placas` → `PlacasDoExercicio[]`; `PUT /aluno/placas/{exercicioId} {emPlacas?, pesoDaPlacaKg?, alteradoNoAparelhoEm}` → `PlacasDoExercicio` (anterior ao gravado = ignorado, devolve o gravado; exercício de outra consultoria = 404); `GET /aluno/exercicios/busca?q=&paraExercicioId=` → `ExercicioParaTroca[]` (até 30; 403 `TROCA_LIVRE_DESLIGADA`).
- API do treinador: `GET /alunos/{id}/placas` (`REGISTRO_LER`); `PUT /alunos/{id}/placas/{exercicioId} {pesoDaPlacaKg}` (`ALUNO_ALTERAR`, auditoria).
- `RegistroExecucao` (POST `/aluno/execucoes/lote`) ganha `placas` (inteiro) e `pesoDaPlacaKg` (decimal), opcionais e sempre juntos. `SerieFeita` e `UltimaCarga` devolvem `placas` e `pesoDaPlacaKg`.
- Tipos e rotas do app: `app/src/api/tipos.ts` e `rotas.ts` (já gravados); regras puras: `app/src/dominio/cargaEmPlacas.ts` (espelho Java: `execucao/RegrasDePlacas.java`).

## Donos de arquivo (1 dono por arquivo por onda)
- **Onda 0 (sessão principal, feita):** V131, `Consultoria.java`, totais de migrations, `tipos.ts`, `rotas.ts`, `dominio/cargaEmPlacas.ts(+test)`, este plano.
- **Onda A:** API-1 (`execucao/*` exceto `TrocasDeExercicioService`); API-2 (placas por exercício, busca, opção da consultoria, `TrocasDeExercicioService`, exportação); APP-offline (`offline/*`, perfil/sessão do aluno); APP-treinador (ficha: progresso, treinos concluídos, trocas, folha do peso da placa, interruptor).
- **Onda B:** front do aluno (linha da série, painel "Fez com…", dica, histórico, "Trocar por outro exercício").
- **Onda C:** e2e, `e2e/api-falsa.ts`, capturas, integração, bateria completa, PR.
- Fora do escopo e proibido: editor de treino do treinador (`app/src/treinador/treino/*`, modo simples), `dominio/preferencias.ts`, `ui/PreferenciasDoApp.tsx`.

## Passos
- [x] 0. Plano, V131, contrato (`tipos.ts`, `rotas.ts`), regras puras com jest — commit: — (sem commit ainda)
- [x] 1. API: registro em placas na sincronização e leituras (API-1; 49 testes de execucao ✅, mvn -o -Dtest) — commit: —
- [x] 2. API: placas por exercício (aluno e treinador), auditoria, busca, opção da consultoria, nome da troca livre (API-2; mais placas na coluna "Anterior" e nome da troca livre nos recordes da semana, feitos na integração) — commit: —
- [x] 3. App offline: registro local e envio com placas, preferência por exercício, `alunoTrocaLivre` (APP-offline)
- [x] 4. App treinador: placas no progresso, histórico, resumo; ajuste do peso; interruptor; "Trocou X por Y (só hoje)" (APP-treinador)
- [x] 5. App aluno: linha da série, "Anterior", dica, histórico e troca por outro exercício (B1 e B2; jest verde; visto nas capturas do e2e)
- [x] 6. e2e do aluno (`placas-aluno`, `troca-livre`) e do treinador (`placas-treinador`), capturas antes/depois (aluno 360 e 390 px, treinador 1366 px, claro e escuro): 45 casos novos verdes
- [x] 6b. Sem − e + na carga da série (D17): `carga-sem-botoes.spec.ts` (8 casos, 360 e 390 px, claro e escuro; contra o build antigo falha por corte de "102,5" e pelos botões); capturas antes/depois em `C:\Users\gusta\AppData\Local\Temp\e2e-sem-botoes\capturas\`; texto da Ajuda do aluno e guias regenerados
- [x] 7. Bateria completa, PR #130 e subida (02/12): tsc ✅, lint ✅, jest ✅ 17.137, `mvn verify` ✅ 4.317 (129 migrations), e2e completa ✅ (só intermitências) e focadas pós-rebase ✅ 115; CI do PR verde após atualizar `cross-spawn`/`ws` no lock (`9432f23d`); main `9432f23d` e `e6577925` (openssl 3.5.10-r0 no Dockerfile, Trivy da imagem); deploy: API e web `e65779256411` saudáveis na VPS, `/api/aluno/placas` responde 401; OTA `preview` (grupo `4c09327c`) e `production` (grupo `74804799`), runtime `6d0f4ab7`, igual à do último `apk-alunos` (01/12); os APKs de `preview` existentes têm outra runtime, então a atualização de preview não chega a eles
- [x] 8. Hotfix visto no celular (02/12, PR #131, main `8427008e`): seletor kg|Placas fixo (duas opções lado a lado, mesma posição e largura em kg e em Placas; "5 kg · Ajustar" e aviso âmbar abaixo) e "Outras datas" em grade de 3 por linha, botões iguais, sem a seta; CI verde, deploy da web na VPS (`8427008e5b6c`, a API segue em `e65779256411`; o primeiro deploy falhou por erro de rede do GHCR no outage do Actions e passou na reexecução), OTA `preview` (grupo `5ee87fcd`) e `production` (grupo `1136a408`), runtime `6d0f4ab7`; falta ver no aparelho
- [x] 9. Placas só em máquina (D20) e carga de trabalho em placas (D21) (02/12): `podeRegistrarEmPlacas` exige `modalidade = MAQUINA` (+jest), `StepperDeCarga` com modo `placas` no bloco "Carga de trabalho de hoje", histórico e salvar em lote respeitam D20; 62,5 kg exibido como 13 placas nunca é regravado sem digitar ou − / + (`AjusteDeCarga.test.tsx` e e2e `placas-so-em-maquina`, 13 casos); tsc ✅, lint ✅, jest ✅ 17.179, e2e das áreas ✅ 112 (agente: 255); capturas 360/390/1366 claro e escuro em `%TEMP%e2e-placas-maquinacapturas`. Fica de fora (Pendências soltas): placas no cartão da lista do dia e `ProgressoDoExercicio`/`placasNaFicha` do treinador olharem a modalidade — commit: `cb1fdb52` (PR #136; web `cb1fdb52b23c` na VPS, API segue `a8f1ff7d9a4f`; OTA preview e production, runtime `6d0f4ab7`)

## Fora do escopo
- Lista de exercícios da biblioteca no pacote offline (busca da troca livre só online, D12).
- Imagem do exercício escolhido na troca livre (a rota de imagem do aluno só serve exercício do plano).
- Placas em série com etapas ou em exercício livre.
- Nada sobe sem o ok escrito do Gustavo: servidor pelo deploy normal; app por OTA (nada nativo).

## O que ficou para trás
- Escolha kg ⇄ placas mostrada em todo exercício com id e sem etapas, inclusive de peso livre (decisão de produto: restringir a máquinas?).
- Bloco "Carga de trabalho de hoje" (séries em % da WS) segue em kg com o exercício em placas.
- Escolha da troca por outro exercício antes do primeiro ✓ só existe na tela (como a da alternativa); nomes escolhidos não são apagados no "Sair" (não são dado sensível, chave por usuário).
- Nota do exercício reenviada depois de o treinador desligar a opção volta `RECUSADO`; o nome do exercício na nota (push e leitura do treinador) é o do plano.
- Mudança da opção `alunoTrocaLivre` não é auditada (nit da revisão; `totaisContam` é).
- Último-vence da preferência por linha, não por campo (D15). Fila de preferências sem espera entre tentativas em 409/5xx.
- Aviso "Hoje: X no lugar de Y." cobre a opção escolhida se a folha de troca é reaberta logo depois (`TrocarSoHoje.tsx`, visto na captura `depois-aluno-troca-offline-390`). Possível corte do "120" na caixa de kg a 360 px (componente antigo, não confirmado).
- "Anterior" e recordes: o nome do exercício trocado nos recordes da semana vem da biblioteca; nota "Só hoje" não aparece no cartão da lista do dia.
- Intermitência vista sob carga: `aluno-layout-exercicio.spec.ts:255` (1280 × 720).
- Banco local que já aplicou a V131 antes das correções precisa de reset ou `repair` (checksum).
