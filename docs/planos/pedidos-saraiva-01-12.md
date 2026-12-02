# Pedidos do Saraiva de 01/12 (planos e atualização)

Situação: Pronto para revisão do Gustavo (sem commit) · Onde: branch `pedidos-saraiva-01-12` (worktree `consultoria-app-saraiva-01-12`, saída do `origin/main` em `1ed1b0d3`; sem push, PR, OTA nem APK até o ok do Gustavo) · Atualizado: 02/12/2026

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
| D5 | Plano concluído | Aparece apagado (cor de texto `textoSuave` e peso normal, sem opacidade e sem vermelho) na folha "Trocar de plano". **Corrigido em 02/12:** só leitura APENAS para pasta concluída que NÃO é a atual do aluno (o que o app já fazia com o plano escolhido); a pasta concluída que ainda é a atual (planos novos em rascunho) segue funcional em Treino, Mobilidade e Início, e quando a pasta nova é publicada e vira a atual a antiga fica só consulta. Sem tela de "resumo" nova | Gustavo (02/12; correção do próprio) |
| D6 | Trava na API | NÃO travar o registro de pasta concluída no servidor agora; fica anotado em Pendências soltas, com teste, para depois | Gustavo (02/12) |
| D7 | Revisão | Uma linha no topo da tela de revisão: "O aluno recebe seu feedback e a atualização sai da fila 'Para revisar'." Feedback "ok" continua valendo | Gustavo (02/12) |
| D8 | Faixa da atualização, regras | Some com a atualização ENVIADA ou REVISADA; atrasada diz "Atualização marcada para dd/mm" numa linha só, sem quebrar a data em 360 e 390 px; no PC a largura máxima é a de uma coluna do Início (a da principal em duas colunas, uma das três em colunas), nunca a linha toda | Gustavo (02/12) |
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
- (b) **Refutada como proteção, ou seja, nada trava.** Não há checagem de pasta concluída em `SincronizacaoService` (`:66-74`), `ExecucaoUpsert` nem `MobilidadeRegistroService` (`:141-180`): o registro é aceito se a versão existe e é do aluno. Isso é o que o Gustavo decidiu deixar como está (D6).
- Consequência para o app (D5): a trava de "somente leitura" no concluído é só de tela e depende da lista de pastas; offline, sem a lista, o comportamento fica como hoje (limite aceito).

## Passos
Nada commitado (a pedido: sem push, PR, OTA nem APK; commit local só com o ok do Gustavo). Estado: pronto no working tree da worktree.
- [x] 1. Plano e índice (este arquivo, entrada e pendências no README) — commit: —
- [x] 2. T-001 Copiar x Renovar + finalizar a origem (`ReplicarPastaRequest.finalizarOrigem`, `finalizarAoCopiar.ts`, `CartaoPastas`) — evidência: jest 4 casos novos; `PastasIntegrationTest` 12/12 (rodado pela T-001 com Docker no ar); e2e `folha-da-pasta` e `pasta-periodo`; capturas em `capturas/pedidos-saraiva-01-12/T-001`
- [x] 3. T-002 Próxima atualização no Início (`dominio/proximaAtualizacao.ts`, `aluno/ProximaAtualizacao.tsx`) — evidência: jest 12 casos; e2e `proxima-atualizacao` 6/6; spec `aluno-layout-inicio` ajustado (apoio só passa da janela pela altura do banner); capturas `T-002`
- [x] 4. T-003 Plano concluído apagado (`dominio/planoConcluido.planoApagado`, `SeletorPlano`); só leitura segue só para plano escolhido que não é o atual — evidência: jest 2 casos; e2e `plano-concluido` (refeito para a decisão de 02/12); capturas `T-003/depois/folha-*`
- [x] 5. T-004 Linha da revisão (`explicacaoDaRevisao` em `dominio/atualizacao.ts`, `atualizacoes/[id].tsx`) — evidência: jest 2 casos; e2e `revisao-da-atualizacao` verde na rodada completa; capturas `T-004` (390 e 1280)
- [x] 6. Verificações — `tsc` ✅, `lint` ✅ (0 erros, 10 avisos antigos), `jest` ✅ (670 suítes, 17.162 testes), e2e completa 4.935 ✅ / 9 falhas na rodada: 5 passaram isoladas (carga) e 4 (`tela-larga` › dieta 3 colunas) falham porque o rótulo "Ir para …" que o spec espera não existe em `PorRefeicao.tsx` (divergência da base, não tocada); `mvn verify` completo ❌ NÃO CONCLUÍDO: Docker Desktop fora do ar (500) → 2.588 erros "Could not initialize class" (Testcontainers) e 1 falha de tempo em `YoutubeCapaClienteTest` (rede, sem relação); compilação dos testes ✅
- [ ] 7. Relatório ao Gustavo e decisão sobre commit e subida — entrega: —

## Fora do escopo
- Fundir os botões Copiar e Renovar (decidido manter os dois).
- Versão "resumo" do plano concluído (D5: sem tela nova).
- Travar o registro na API para pasta concluída (D6; Pendências soltas).
- Mudar a regra que abre o questionário (véspera) ou a API da atualização.

## O que ficou para trás
- Conflito D2 x D5 resolvido em 02/12 pelo Gustavo: ver D5 (a pasta concluída que ainda é a atual continua funcional).
- Trava de registro na API para pasta concluída (D6): Pendências soltas no README.
- `mvn verify` completo a repetir com o Docker no ar.
- Banner e finalização da origem: decisões da sessão a confirmar (Pendências soltas).
- Linha do tempo: capturas da revisão em 390 e 1280 px (o spec não usa 1366); sem capturas "antes" da revisão e da Dieta.
