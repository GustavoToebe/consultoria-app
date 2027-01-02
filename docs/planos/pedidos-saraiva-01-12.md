# Pedidos do Saraiva de 01/12 (planos e atualização)

Situação: Entregue em 03/12/2026 (API e web na VPS, OTA `preview` e `production`) · Onde: `main` (`ea90ea67` e o hotfix da imagem `ee626ff9`, PR #137 e #138) · Atualizado: 29/12/2026 (D6 mudada: o plano antigo passa a ser aceito, passo 10, branch `plano-anterior`, sem commit)

Fonte: relatório "Reunião de 01-12-2026 - quatro pedidos" (análise do código de `origin/main` de 02/12, com arquivo:linha) e as decisões do Gustavo de 02/12. Validade: vale enquanto `CartaoPastas.tsx`, `SeletorPlano.tsx`, `dominio/atualizacao.ts` e a tela de revisão não mudarem por outra frente; reconferir se a base mudar.

## Objetivo
(1) Deixar claro quando usar "Renovar" e quando usar "Copiar", e finalizar a pasta de origem no mesmo passo. (2) O aluno sempre vê a data da próxima atualização, em destaque no topo do Início. (3) Plano concluído aparece apagado e só para leitura. (4) A tela de revisão diz o que o feedback faz.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Copiar x Renovar | Mantém os dois botões. "Renovar para o próximo ciclo": "Próximo período com as datas automáticas; os planos vêm como rascunho." "Copiar para outro período": "Você escolhe o título e as datas; os planos vêm como rascunho." | Gustavo (02/12) |
| D2 | Finalizar a origem | As duas ações ganham a opção "Finalizar a pasta atual", marcada por padrão; a origem é finalizada no mesmo passo (mesma transação), como o "Finalizar" já faz, sem registrar peso. Origem já finalizada: a opção não aparece e nada falha | Gustavo (02/12) |
| D3 | Textos de apoio | Mensagem de `PastaService.java:380` usa o nome do botão; texto da folha de copiar cita a mobilidade | Gustavo (02/12) |
| D4 | Data da próxima atualização | Sempre visível, em destaque no topo do Início do aluno, enquanto houver pasta ativa: "Sua próxima atualização: dd/mm". A regra que abre o questionário (véspera) não muda | Gustavo (02/12) |
| D5 | Plano concluído | Aparece apagado (cor de texto `textoSuave` e peso normal, sem opacidade e sem vermelho) na folha "Trocar de plano". **Corrigido em 02/12:** só leitura APENAS para pasta concluída que NÃO é a atual do aluno (o que o app já fazia com o plano escolhido); a pasta concluída que ainda é a atual (planos novos em rascunho) segue funcional em Treino, Mobilidade e Início, e quando a pasta nova é publicada e vira a atual a antiga fica só consulta. Sem tela de "resumo" nova. **Desde 29/12 o servidor aceita o que foi feito no antigo** (D6). Exceção: a mobilidade ativa de uma pasta concluída que deixou de ser a atual (a pasta nova publicou só o treino) vira consulta depois do dia da conclusão | Gustavo (02/12; correção do próprio) |
| D6 | Plano antigo no aparelho | **Mudada em 29/12 (decisão do dono; substitui a trava de 07/12): o servidor ACEITA.** O que o aluno fez no plano antigo que ainda estava no aparelho (treino, cardio do plano e mobilidade) entra na versão que ele fez, dentro da janela de 60 dias, sem duplicar no reenvio. Com data depois do dia-limite (o maior entre o dia da conclusão, de Brasília, e a véspera do `inicio` da pasta atual: no dia em que a nova começa, o antigo já sai marcado) e a pasta concluída já fora de atual, o registro fica marcado e o treinador lê **"Feito no plano anterior"**; a marca é a do primeiro recebimento (V615). Com o plano novo já no aparelho, o aluno não começa nada no antigo (inclusive durante a retenção de 28/12: ela só serve para terminar o treino já começado). O que ficou como falha por `PASTA_CONCLUIDA` volta para a fila sozinho na abertura do app; o código `PASTA_CONCLUIDA` deixou de existir. Histórico: em 07/12 (opção B) o servidor recusava esses registros. |
| D7 | Revisão | Uma linha no topo da tela de revisão: "O aluno recebe seu feedback e a atualização sai da fila 'Para revisar'." Feedback "ok" continua valendo | Gustavo (02/12) |
| D8 | Faixa da atualização, regras | Some com a atualização ENVIADA ou REVISADA (trocada em 28/12: só some se não houver próxima, [proxima-atualizacao.md](proxima-atualizacao.md)); atrasada diz "Atualização marcada para dd/mm" numa linha só, sem quebrar a data em 360 e 390 px; no PC a largura máxima é a de uma coluna do Início (a da principal em duas colunas, uma das três em colunas), nunca a linha toda | Gustavo (02/12) |
| D9 | Linha da revisão | Só aparece enquanto a atualização enviada espera o feedback de quem pode responder | Gustavo (02/12, aceita) |

## Ondas e donos de arquivo
Onda 1 (exploração, concluída): usos de `mostrarCartaoAtualizacao`/`faseAtualizacao` (abaixo); hipóteses (a) e (b) do relatório (abaixo).
Onda 2 (execução paralela, arquivos disjuntos): T-001 pasta (API + `CartaoPastas`), T-002 data da atualização (Início), T-003 plano concluído (seletor e telas do aluno). T-004 (revisão) fica com a sessão principal. Integração, verificações e capturas: sessão principal.

| ID | Frente | Dono dos arquivos de escrita |
| --- | --- | --- |
| T-001 | D1 a D3 | `api/.../pastas/{PastaService,PastaController,PastaDtos}.java`, `PastasIntegrationTest`, `app/src/treinador/{CartaoPastas,ResumoDoAluno}.tsx`, `app/src/api/rotas.ts` (`replicarPasta`), `app/src/dominio/` da pasta (+ teste), e2e `folha-da-pasta` e `pasta-periodo` |
| T-002 | D4 | `app/src/dominio/proximaAtualizacao.ts` (+ teste), `app/src/aluno/` do banner, uma linha em `app/src/app/aluno/index.tsx` |
| T-003 | D5 | `app/src/dominio/planoConcluido.ts` (+ teste), `app/src/aluno/SeletorPlano.tsx` (só o visual apagado; treino, dieta e mobilidade ficaram como no `origin/main`) |
| T-004 | D7 | `app/src/app/treinador/atualizacoes/[id].tsx` |

## Usos de `mostrarCartaoAtualizacao` e `faseAtualizacao` (onda 1)
- `mostrarCartaoAtualizacao`: só `aluno/ParaFazer.tsx:44` (decide se "Atualização do período" entra em Suas pendências) e o teste `dominio/atualizacao.test.ts:40-43`. `itemDaAtualizacao` só em `ParaFazer.tsx:55`.
- `faseAtualizacao`: `aluno/atualizacao/useAtualizacao.ts:26` (recalcula a fase no aparelho a cada leitura) e `app/aluno/_layout.tsx:112` (ponto de aviso no menu, com `temAcaoAtualizacao`). Nenhum outro consumidor. Esta frente não altera nenhuma das duas.

## Hipóteses do relatório
Confirmadas por leitura do código em 02/12 (`origin/main` `1ed1b0d3`); não reproduzidas no app.
- (a) **Confirmada.** `PastaVigente.java:28-33` não olha `concluidaEm`, e `AlunoAppService.pastas()` (`:124-141`) marca como `atual` a pasta do plano ativo sem olhar a conclusão. Concluir a pasta não troca o plano ativo, então uma pasta concluída continua sendo a "atual", e o app (`escolherPasta`: `pasta.atual ? null : {...}`) a trata como plano em uso, não como consulta. O pacote do aluno não traz `pastaId` nem `concluidaEm`: o app só sabe se a atual está concluída por `GET /aluno/pastas`, ou seja, online.
- (b) **Refutada como proteção, ou seja, nada trava** (02/12). Não havia checagem de pasta concluída em `SincronizacaoService`, `ExecucaoUpsert` nem `MobilidadeRegistroService`. **Resolvida em 07/12** pela D6 revista (passo 9) e **mudada em 29/12** (passo 10: aceitar e marcar).
- Consequência para o app (D5): a trava de "somente leitura" no concluído é só de tela e depende da lista de pastas; offline, sem a lista, o comportamento fica como hoje (limite aceito).

## Passos
- [x] 1. Plano e índice (este arquivo, entrada e pendências no README) — commit: `ea90ea67`
- [x] 2. T-001 Copiar x Renovar + finalizar a origem — commit: `ea90ea67` · jest 4 casos; `PastasIntegrationTest` 12/12 na rodada da T-001; e2e `folha-da-pasta` e `pasta-periodo`
- [x] 3. T-002 Próxima atualização no Início (`dominio/proximaAtualizacao.ts`, `aluno/ProximaAtualizacao.tsx`, largura de uma coluna no PC, atrasada em uma linha) — commit: `ea90ea67` · jest; e2e `proxima-atualizacao` em 360, 390, 1366 e 2560 px
- [x] 4. T-003 Plano concluído apagado (`dominio/planoConcluido.planoApagado`, `SeletorPlano`); só leitura segue só para plano escolhido que não é o atual — commit: `ea90ea67` · jest 2 casos; e2e `plano-concluido`
- [x] 5. T-004 Linha da revisão (`explicacaoDaRevisao`) — commit: `ea90ea67` · jest 2 casos; e2e `revisao-da-atualizacao`
- [x] 6. Verificações — `tsc` ✅, `lint` ✅ (0 erros), `jest` ✅ (670 suítes, 17.162 testes); e2e completa 4.935 ✅ com 9 falhas na rodada (5 passaram isoladas; 4 em `tela-larga` › dieta 3 colunas **falham do mesmo jeito na `main` anterior `15756c80`**, rodada limpa com `CI=1`, porta e TEMP próprios: não vêm desta frente); CI do PR #137: `testar-api` ✅ (`mvn verify` completo no Postgres 18, 24 min) e `testar-app` ✅. O `mvn verify` local ficou sem concluir (Docker atualizando no meio da execução)
- [x] 7. Subida (03/12): `ea90ea67` na `main`; o deploy parou na `imagem-web` (Trivy: busybox, busybox-binsh e ssl_client 1.37.0-r31, CVE-2026-140044); hotfix #138 (`ee626ff9`, `apk upgrade` com os três pacotes); workflow `47012878582` ✅ (testar-api, imagem-api, imagem-web e publicar); VPS: API e web em `ee626ff9353d`, as duas `healthy`, release registrada; `https://overtraining.app/api/actuator/health` `UP` (liveness e readiness), web 200, `/api/eu` sem login 401
- [x] 8. OTA (03/12, runtime `6d0f4ab7`, a mesma do APK instalado): `preview` grupo `27d7a4b8-eae4-491a-a5a0-795a14b26f09` e `production` grupo `da06955f-ed73-42f8-9538-d66c092408b0`; reverter: `npx eas-cli update:list --branch production` e `update:republish` do grupo anterior
- [x] 9. D6 revista, trava no servidor (07/12, worktree `fix/pasta-concluida-trava-api` a partir de `97c49850`, sem commit): `pastas/TravaDaPastaConcluida` (regra, "atual", dia de Brasília) usada por `SincronizacaoService` e `MobilidadeRegistroService` logo depois de "não encontrado" (outra consultoria não descobre a conclusão); `IndiceVersao.pastaId`; `ResultadoRegistro.codigo`; `GET /aluno/mobilidade` traz `pastaConcluidaEm` e `pastaAtual`; `AlunoAppService.pastas` usa a mesma `pastaAtual`. App: `dominio/planoConcluido.travadoPelaConclusao` (+ teste), a mobilidade guarda a pasta no aparelho e a tela só oferece os dias até a conclusão ("Esta pasta foi concluída: dá para ver, mas não para marcar como feito."). O treino do pacote é sempre o da pasta atual (a atual é a do treino ativo), então no aparelho não há o que travar nele: o envio feito com pacote velho volta recusado e aparece como falha com o motivo. Teste `PastaConcluidaIntegrationTest` escrito antes e visto falhar (rodada sem implementação: 3/3 falhando; os dois casos de pasta pararam na falta de `pastaConcluidaEm`/`pastaAtual`, o de isolamento na falta de `codigo`); `TravaDaPastaConcluidaTest` (virada do dia em Brasília) · com a implementação: `mvn -Dtest=PastaConcluidaIntegrationTest,AlunoPastasIntegrationTest,MobilidadeRegistrosIntegrationTest,ExecucoesIntegrationTest,IndiceVersaoTest,ArquiteturaTest` ✅ (3, 4, 11, 12, 2 e 22 testes) e `TravaDaPastaConcluidaTest` ✅ (2); `mvn verify` completo interrompido pela regra da máquina sobrecarregada (52 classes verdes até a parada; a suíte inteira fica para a CI do PR); app: `tsc` ✅, `lint` ✅ (0 erros), `jest` ✅ (715 suítes, 17.689 testes), e2e `mobilidade-aluno` (2 casos novos), `plano-concluido`, `aluno-layout-treino` e `capturas-mobilidade-aluno-redesenho` ✅ (`CI=1`, porta 8371). Pendente antes do push: e2e completa (mudou DTO da API: `ResultadoRegistro.codigo` e `MobilidadeAtual`) e o `mvn verify` da CI
- [x] 10. D6 mudada, aceitar o plano antigo (29/12, branch `plano-anterior`; 31/12 junta a `main` e a migration passa a V615): `pastas/PlanoAnterior` (no lugar de `TravaDaPastaConcluida`), V615 `plano_anterior` em `execucao_serie`, `mobilidade_registro` e `registro_cardio`, `planoAnterior` nas leituras, "Feito no plano anterior" na ficha e reenvio automático da fila (`reenviarRecusadosDaPastaConcluida`). Teste do caso do dono: `PastaConcluidaIntegrationTest.offlineComOPlanoAntigoNadaSePerdeEFicaMarcado` e `offline.test.ts` "plano anterior na fila de envio".

## Fora do escopo
- Fundir os botões Copiar e Renovar (decidido manter os dois).
- Versão "resumo" do plano concluído (D5: sem tela nova).
- Mudar a regra que abre o questionário (véspera) ou a API da atualização.

## O que ficou para trás
- Trava de registro na API para pasta concluída (D6): feita em 07/12 (passo 9) e desfeita em 29/12 (passo 10).
- D6, limites aceitos (29/12): conclusões do treino, notas e água não levam a marca; "Feito no plano anterior" da mobilidade aparece só como contagem de dias da semana atual e da passada (não há lista de mobilidade para o treinador); o reenvio automático não alcança a falha que a sessão recusada já tinha apagado (mobilidade, cardio e conclusão `FALHOU` não são retidos).
- `mvn verify` completo local não concluiu (Docker atualizou no meio); a CI do PR rodou o `mvn verify` completo e passou.
- Capturas da revisão só em 390 e 1280 px e sem "antes" (o spec não usa 1366); a Dieta também não tem "antes".
- A faixa da atualização, em colunas com poucos blocos (Início cai para duas colunas), fica um pouco mais estreita que a do Hoje (aceito, comentado em `larguraDaFaixaDaAtualizacao`).
- `tela-larga` › dieta 3 colunas (1920, 2560 e 3440 px): falha antiga na `main` (o clique em "Ir para 12:00 · Almoço…" estoura o tempo); ver Pendências soltas.
- Cartão do Início e `/aluno/sessao/...` aberto direto ainda deixam registrar numa pasta escolhida só para consulta; só o app trava os controles.
