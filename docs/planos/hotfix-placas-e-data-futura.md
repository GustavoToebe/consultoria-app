# Hotfix: Placas, data futura e botão "Próximo"

Situação: Parte 1 na main (PR #399, `9b137033`); parte 2 em andamento · Onde: branch `hotfix/placas-parte-2` · Atualizado: 18/12/2026

## Objetivo
Corrigir três pontos do app do aluno (só JS, OTA): treino nunca nasce nem é marcado em data futura (com "Mover para hoje" para o que já ficou assim), o modo Placas mostra a carga em kg com as séries-guia ajustáveis, e o botão "Próximo" do rodapé usa a cor de ação.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Abrir uma divisão sempre abre em "Hoje" (`dataParaAbrir` removida) | Plano de dia fixo fora do dia também abre hoje | Gustavo (18/12) |
| D2 | `podeRegistrarEm` recusa data futura; o servidor segue aceitando ±60 dias (trava só no cliente) | APK antigo sem OTA ainda pode mandar data futura | Gustavo (18/12) |
| D3 | "Mover para hoje" = registrar linha nova hoje e desmarcar a antiga (chave natural do servidor inclui a data) | `AlunoProvider.moverTreinoParaHoje`, regra em `dominio/moverTreinoParaHoje.ts` | Claude, revisado pelo advisor |
| D4 | Série-guia (alimentadora) em placas é ajustável; o valor ajustado fica no rascunho da série e não é sobrescrito ao mudar a carga de trabalho | `LinhaSomenteGuia` + `salvarRascunho` | Gustavo (18/12) |
| D5 | Cartão "Carga de trabalho de hoje" continua minimizado quando há registro anterior (regra de 30/11) | Mantida | Claude |
| D6 | Botão do rodapé "Próximo" é `primario`; no último exercício vira "Concluir treino" | `TituloDoExercicio`, `[exercicio].tsx` | Gustavo (18/12) |

## Passos
- [x] 1. Datas: abrir em hoje, sem data futura, aviso + "Mover para hoje" — commit/run: —
- [x] 2. Placas: linha "≈ kg" e guias ajustáveis ("Ajustado"/"Sugerido") — commit/run: —
- [x] 3. Botão "Próximo"/"Concluir treino" na cor de ação — commit/run: —
- [x] 4. Duração estimada pelo primeiro e último horário das séries ao concluir sem "Começar treino" (parte 2, D10) — commit/run: —
- [ ] 5. CI verde, merge na main, OTA (com o Gustavo)

## Parte 2 (18/12, follow-up do PR #399)
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D7 | Servidor recusa data futura (hoje em Brasília é o limite) no registro de série; a conclusão já recusava | `SincronizacaoService`: 60 dias para trás continua; futuro = `RECUSADO` com "Data no futuro: … Atualize o app e abra o treino de hoje." Exceção: **desmarcar** (`concluida=false`) registro que já existia, para o "Mover para hoje" do app novo poder limpar o que o app antigo gravou no futuro. Sem migration | Gustavo (18/12) |
| D8 | Cartão da carga de trabalho minimizado ganha o botão visível "Alterar" (lápis + texto); tocar abre o stepper direto. Regra de 30/11 (nasce minimizado com registro anterior) mantida | `BlocoDaCargaDeTrabalho` | Gustavo (18/12) |
| D9 | O aviso "placa sem peso informado: conta como 5 kg" sai da lista de séries e vai para dentro do cartão da carga (linha neutra + "Informar peso da placa"), aberto ou minimizado. Sem cartão (carga fixa), o aviso âmbar segue na lista | `EscolhaDePlacas.avisoNoCartao` | Gustavo (18/12) |
| D10 | Sem cronômetro (o início guardado é a própria primeira série), a duração sugerida é a diferença entre a última e a primeira série ("≈ 52 min", dica "estimada pelos horários das séries"); com 1 série, ou fora de 60 s a 6 h: "—" e campo opcional. Com cronômetro ou treino reaberto, vale agora − início | `dominio/salvarTreino.ts` (`duracaoPelasSeries`, `inicioEDuracaoIniciais`) | Gustavo (18/12) |
| D11 | "Ver como o aluno" do treinador mostra o exercício em placas quando o aluno o deixou em placas (lê `GET /alunos/{id}/placas`, `REGISTRO_LER`; sem permissão ou modelo, kg); sem o seletor kg \| Placas e sem gravar nada | `FolhaVerComoAluno`, `ExercicioAluno.placasDaPrevia` | Gustavo (18/12) |
| D12 | Quem liga o modo Placas é o **aluno**, no treino (seletor kg \| Placas, só em máquina, lembrado por aluno e exercício no servidor, D5 e D20 do `placas-no-aluno.md`). O treinador só ajusta o peso da placa na ficha (`ALUNO_ALTERAR`) e vê o que foi registrado; não liga o modo na prescrição | `TreinadorPlacasController`, `AlunoPlacasController` | confirmado no código |
| D13 | Imagem da web: a camada `apk upgrade` ficava em cache (GHA) e a imagem saiu com busybox r32 (6 HIGH, Trivy barrou o deploy do #399); `ARG ALPINE_ATUALIZADO_EM` refaz a camada | `app/Dockerfile` | Claude |

**Contagem no banco (para o Gustavo rodar, só leitura e agregada):**
```sql
-- registros de série (treino) com data depois de hoje em Brasília
SELECT count(*)                                   AS linhas,
       count(DISTINCT (aluno_id, sessao_uid, data)) AS aluno_sessao_data,
       count(DISTINCT aluno_id)                   AS alunos
FROM execucao_serie
WHERE data > (now() AT TIME ZONE 'America/Sao_Paulo')::date;
-- só as séries marcadas como feitas: acrescente  AND concluida
-- treinos concluídos (tela "Salvar treino") em data futura
SELECT count(*) AS linhas, count(DISTINCT (aluno_id, sessao_uid, data)) AS aluno_sessao_data
FROM sessao_concluida
WHERE situacao = 'ACEITO' AND data > (now() AT TIME ZONE 'America/Sao_Paulo')::date;
```

## Fora do escopo
- (parte 1) Trava no servidor e aviso dentro do cartão: feitos na parte 2 (D7 e D9).
- O servidor de **mobilidade** (`MobilidadeRegistroService`) e as notas por exercício ainda aceitam ±60 dias: não pedido.

## O que ficou para trás
- (feito na parte 2) Duração estimada.
- Contagem de registros com data futura no banco: consulta agregada entregue ao Gustavo (VPS fica com ele).
- (feito na parte 1) Specs e2e editadas por outra ferramenta rodaram.
- Specs `placas-so-em-maquina` atualizadas para a regra de 16/12 (guia só leitura) e de 18/12 (aviso no cartão): mudança de regra, nenhuma asserção afrouxada.
