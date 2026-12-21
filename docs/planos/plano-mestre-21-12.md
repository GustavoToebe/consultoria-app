# Plano mestre de 21/12 — ordem, dependências e ondas

Situação: Planejando · Onde: main (app e Central) · Atualizado: 21/12/2026, revisado contra a `origin/main` do app (20/12, `7d2f40c8b`) e da Central (15/12, `38470d4`)

## Objetivo

Colocar numa ordem só tudo o que o Gustavo trouxe em 21/12: os 18 vídeos da pasta "Vídeo para análise", a gravação com as ideias dele, a lista "versão para análise" (9 itens com capturas) e os planos que outros chats já abriram. Cada frente tem o seu arquivo; este só decide **ordem, dependências e quem executa**. Nada aqui foi implementado.

## Base conferida (leia antes)

O checkout `Documents\consultoria-app` está **1.358 commits atrás** da `origin/main` e com a árvore suja (351 arquivos modificados e 141 novos de outras sessões). Os planos de 21/12 foram escritos nele e depois **reconferidos contra a `origin/main`** (cópia só de leitura) e a main da Central. O que isso mudou:

- **Já existe na main e deixou de ser trabalho:** colar dieta e "Trazer dieta de PDF"; as Novidades do treinador (página, janela de entrada, estado por usuário); o modal da foto de perfil; o seletor de cor livre (`ui/BotaoCorPersonalizada`); a ativação em 4 passos do Overtraining Pay; o split por consultoria.
- **Já existe na Central e muda o desenho:** a tabela `taxa_asaas` (V015) com as taxas do Asaas editáveis no painel e a simulação do parcelamento. As taxas do Overtraining Pay passam a vir de lá.
- **Continua faltando de verdade (confirmado na main):** busca de alunos sem acento; upload de foto antiga pelo treinador; exames de sangue; carga extra, aparelho, anilha e academia; assistente e créditos de IA; sino e comunicados; cor por tipo de série e modo daltônico; dicionário no colar; arquivo (foto, Word) no editor; item manual conferido na biblioteca; taxas e prazos na tela.
- Os planos `registro-e-acompanhamento-21-12.md` e `assistente-operacional-ia.md` (do outro chat) **só existem no checkout local**, não na main: o dono deles precisa levá-los junto ao commitar, e a base deles também está velha.
- Última migration da main: V165. Número novo só na hora de implementar (`docs/regras/api-migrations.md`).
- O `docs/planos/README.md` deste checkout vai conflitar com o da main: ao levar os planos, aplicar só as linhas novas.

Fontes: `ANALISE_VIDEOS_vs_CONSULTORIA_APP.md` (fora do repositório, na pasta dos vídeos), `handoff-21-12-coordenacao.md` e o PDF "versão para análise doc". Estado do código conferido por leitura em 21/12; não rodei teste nem build.

## Decisões

| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Plano do outro chat para os vídeos 04 e 15–18 | Fica como está (`registro-e-acompanhamento-21-12.md`); este arquivo só o sequencia | Gustavo (21/12) |
| 2 | Deixados de lado | Chat interno, app de relógio, Apple Health e Health Connect (pendência no README) | Gustavo (21/12) |
| 3 | Duas pistas em paralelo, uma verificação pesada por vez | Pista A = registro de treino e academia; pista B = assistente de IA e Central. Ajustes pequenos entram entre as duas | Proposta, a confirmar |
| 4 | Dado de saúde e carga | O app organiza e mostra; não interpreta nem recomenda (regra do `AGENTS.md`). Vale para exames de sangue e para a carga possível | Regra do projeto |
| 5 | Taxas do Overtraining Pay | Nunca copiar valor de concorrente: a fonte é a tabela `taxa_asaas` da Central, que o Gustavo ajusta no painel | Revisado contra a main da Central |
| 6 | IA e automação apoiam o treinador, não falam no lugar dele sem revisão | Item 9 da lista: o diferencial do consultor é o cuidado, a ajuda comportamental e o contato direto. Regra de produto e posicionamento; uma linha no `AGENTS.md` quando o assistente começar | Gustavo (21/12) |
| 7 | Pista A começa primeiro | Registro de treino e academia; assistente e Central avançam em paralelo quando houver outra sessão | Gustavo (21/12) |
| 8 | Notificações | Central de notificações para treinador e aluno, começando pelo treinador | Gustavo (21/12) |
| 9 | Auditoria | Sem conteúdo enviado/devolvido; só campos alterados | Gustavo (21/12) |
| 10 | LGPD | Não bloqueia o lançamento: primeiro melhorar o produto e atrair clientes, revisão depois. Mantém só o que é barato e já é regra fixa (isolamento por consultoria, nenhum dado sensível em log). Item de revisão fica anotado em cada plano que toca saúde | Gustavo (21/12) |
| 11 | Exames | Aluno e treinador enviam e veem; leitura por IA liberada | Gustavo (21/12) |
| 12 | Overtraining Pay | Sem assistente novo (a trilha de ativação já existe); entra a tela de prazos e taxas | Claude, com autorização do Gustavo |
| 13 | Menu e módulos | Liberado pelo Gustavo reorganizar e criar módulos. Regra: no máximo um item novo no menu principal; o resto entra em abas, no cabeçalho ou em Configurações (seção abaixo) | Gustavo (21/12) |
| 14 | Só plano | Nada é implementado nesta etapa; o código só começa com pedido dele | Gustavo (21/12) |

## Mapa das frentes

| Onda | Frente | Origem | Plano | Depende de | Executa |
| --- | --- | --- | --- | --- | --- |
| 0 | Terminar o que estava rodando | Pronto | planos copiados, worktrees criadas | 3e3b31300 (main) | worktree do app estava num checkout interrompido; restaurada |
| 1 | Acabamento: busca sem acento (alunos, cobranças, lançamentos), rodapé dos modais, importação, foto de perfil (conferir), auditoria | Em andamento | código A1 a A8 pronto (V166, campos alterados da auditoria); jest 19.403 verdes; e2e: 99 falhas em 30 specs de editor/dieta/carga (baseline da main sendo comparado); mvn verify precisa rodar de novo (Docker caiu) | 4d5567081 (WIP local, sem push) | A5 já existia. Não publicar antes do mvn verify e da comparação do e2e com a main |
| 2A | Dicionário no colar, item manual conferido na biblioteca, arquivo no editor (o colar dieta já existe) | Item 3 (2ª parte) e extras | `colar-e-importar-treino-dieta-21-12.md` | 1 (rodapé) | `executor` + `executor-front` |
| 3 | Cores dos tipos de série e modo daltônico | Extras | `cores-e-acessibilidade-21-12.md` | — | `executor` + `executor-front` |
| A | Registro de treino: carga extra (P1) | Vídeos 15–16 | `registro-e-acompanhamento-21-12.md` | — | `executor` |
| A | Academia e cargas possíveis | Gravação de 21/12 | `academia-e-cargas-possiveis-21-12.md` | P1 (unidade) | `executor` + `executor-front` |
| A | Aparelhos e anilhas por lado (P2), avisos e importação por prints (P3), desafios (P4), perfis de resistência (P5) | Vídeos 04, 17, 18 | `registro-e-acompanhamento-21-12.md` | Academia (P2 reusa o inventário) | `executor` |
| B | Central: limpeza do fluxo comercial | Item 3 | `reformulacao-fluxo-central.md` | — | `executor` |
| B | Assistente de IA (Over), passos 1 a 4 | Item 3 | `assistente-operacional-ia.md` | — | `executor` + `executor-front` |
| B | Créditos de IA na Central e planos novos do Asaas | Item 3 e handoff | `assistente-operacional-ia.md` passo 5 | Limpeza da Central; planos criados pelo Gustavo | Gustavo + `executor` |
| 2B | IA dentro do colar treino e dieta | Item 3 | `colar-e-importar-treino-dieta-21-12.md` | Assistente passo 2 | `executor` |
| 1B | Central de notificações (sino, painel, comunicados; integra as novidades que já existem) | Item 2 | `central-de-notificacoes-21-12.md` | — (N6 mexe na Central e sobe antes do N2) | `executor` + `executor-front` |
| 5B | Prazos e taxas do Overtraining Pay (lê a `taxa_asaas` da Central) | Item 7 e telas de concorrente | `overtraining-pay-taxas-21-12.md` | Rota nova na Central (T1) e prazos informados pelo Gustavo | `executor` + `executor-front` |
| 1C | Fotos antigas do aluno com data (pedido de treinador que migra) | Mensagem de 21/12 | `fotos-antigas-do-aluno-21-12.md` | — | `executor` + `executor-front` |
| 6 | Exames de sangue: aluno e treinador, leitura por IA | Item 4 | `exames-de-sangue-21-12.md` | Passo 6 usa a Central de notificações | `executor` + `executor-front` |

**Onda 0 (do handoff, nada disso é código novo):** #371 (sublinhado das abas), #379 (Sem registro, rodar de novo), #370 e #360 (conflito com a main e falhas próprias), spec quebrada `para-revisar-plano-anterior`, marcar `exercicio-sanfona.md` e `cadastro-em-teste.md` como concluídos. A Central C5 (mover clientes para "Em teste") só com a lista aprovada por ele.

## Reorganização do menu e dos módulos

Base: `MENU_DO_TREINADOR` em `app/src/dominio/gruposDoMenu.ts` (main). Hoje: **Acompanhamento** (Alunos, Atualizações, Sem registro, Agenda, Comunidade, Satisfação), **Conteúdo** (Planejamento, Biblioteca), **Vendas** (Interessados, Vitrine), **Gestão** (Financeiro, Contratos, Números) e o rodapé com Configurações, Ajuda, Novidades e Perfil. São 13 itens; a proposta acrescenta no máximo um.

| Novidade | Onde entra | Por quê |
| --- | --- | --- |
| Sino da Central de notificações | `Cabecalho` (todas as telas), treinador e aluno | Conta e avisos precisam estar sempre à vista; não cabem num item de menu |
| Novidades (já existe) | Fica no rodapé, **sem contador próprio**; a contagem passa para o sino | Uma contagem só |
| Assistente (Over) | Botão e painel no cabeçalho; configuração em Configurações › Seu agente | É ferramenta de apoio em qualquer tela, não um lugar |
| Automações e mensagens (registro, passo 3) | **Único item novo do menu:** "Automações" em Acompanhamento, quando o passo 3A entrar; a caixa privada de conversa fica dentro dele | Só entra se a frente for adiante |
| Desafios (registro, passo 4) | Aba em Comunidade | É conteúdo coletivo |
| Exames de sangue | Aba "Exames" na ficha do aluno (treinador) e em Conta (aluno) | Pertencem a uma pessoa |
| Fotos antigas | Ação "Adicionar fotos antigas" na ficha, aba de fotos/evolução | Pertencem ao aluno |
| Academia e cargas possíveis | Preferência do aluno em Conta › Academia (aparelho); nada no menu do treinador | É escolha pessoal, no aparelho |
| Prazos e taxas | Financeiro › Recebimento online (folha) e passo 1 da ativação | Já é o lugar do Overtraining Pay |
| Cor dos tipos de série | Configurações › Marca/Metodologia (`CartaoDoTipo`) | Já é onde o tipo é configurado |
| Modo daltônico | Perfil › Preferências (Aparência) | Preferência pessoal |
| Auditoria | Fica em Configurações; ganha busca livre | Já está lá |
| Comunicados | Painel da Central (outro repositório): item "Comunicados" | Quem publica é o operador |

Menu do aluno (`aluno/_layout.tsx`): só ganha o sino no Início; Exames e Academia entram em Conta. Sem reordenar o que existe.

## Por que esta ordem

1. **Onda 1 antes de tudo**: são correções pequenas, sem contrato novo, que o Gustavo já viu quebradas (busca "Joao" não acha "João"). A do rodapé mexe na `Folha` (peça compartilhada), então pede a suíte e2e completa; vale fazer uma vez só.
2. **Academia entre P1 e P2**: o P1 (kg + lb) fixa a unidade da carga; a Academia calcula a carga possível; o P2 (anilhas por lado) escolhe entre as anilhas que o aluno disse ter. Invertido, o P2 cadastraria anilhas duas vezes.
3. **Assistente só depois da limpeza da Central**: o plano dele já exige isso para a etapa comercial (créditos). Os passos 1 a 4 não dependem da Central e rodam em paralelo com a pista A.
4. **IA no colar (2B) depois do passo 2 do assistente**: usa as mesmas ferramentas e a mesma conta de créditos.
5. **Exames por último**: é dado de saúde, precisa de permissão nova, armazenamento e decisão de LGPD; sozinho é a frente de maior risco.

## Regras de execução (valem para todas as ondas)

- Uma frente por sessão; commit só por caminho e só quando o Gustavo pedir; trabalho em worktree com `npm ci` próprio; subagentes nunca fazem commit.
- Migrations: número livre escolhido só na implementação (`docs/regras/api-migrations.md`); as duas pistas podem colidir, então renumerar no merge.
- No máximo 3 agentes de edição, 1 `mvn verify` e 1 e2e ao mesmo tempo.
- Regra pura em `dominio/` com teste antes da tela. Tela nova ou redesenho passa pelo `executor-front`.
- Antes de usar API do Expo ou de biblioteca: Context7 para a versão do `package.json`.
- Itens que mexem em `Folha`, `Botao`, tokens ou tema disparam a suíte e2e completa (`AGENTS.md`).

## Pendências sem frente própria (vão para "Pendências soltas" do README)

- **Abrir subconta no Asaas** (item 5 da lista): lembrete dele; frase incompleta na lista. A tela de taxas virou o plano `overtraining-pay-taxas-21-12.md`.
- **Split do Asaas:** o código já tem split por consultoria (`CalculadorDeSplitAsaas`, modos `ISENTO`, `ABATER_MENSALIDADE` e `TAXA_PLATAFORMA`, vindos dos direitos da Central; sem modo vale `ISENTO`). A simulação de taxas lê esse modo; o que o handoff chama de "sem split, só mensal" é configuração da Central, não falta de código. **Pendente do Gustavo:** confirmar que o combinado com o sócio é sobre o valor líquido (o Asaas aplica o percentual sobre o líquido; observado em 07/12).
- **Revisão de LGPD** (decisão 10): exames, auditoria, notificações. Antes do primeiro cliente real enviar exame, a retenção e a exclusão do aluno precisam existir.
- **Planos novos do Asaas na Central** (Starter 59,90 + R$ 1,00 por aluno ativo, até 30; Premium 79,90 + 0,70, até 50; Pro 189,90 + 0,50, ilimitado): só o Gustavo cria no painel.

## Perguntas em aberto

1. Os prazos de cada forma de pagamento do Asaas (coluna nova `prazo_dias`); as taxas já estão na Central e ele as confere no painel.
2. Fecho da frase do item 5 da lista ("quando for abrir subconta no Asaas…").
3. Se o combinado com o sócio é sobre o líquido (ver pendências).

## Fora do escopo

- Chat interno, relógio e saúde do aparelho (ver decisão 2); as 14 frentes antigas do README, que seguem nos próprios arquivos.

## O que ficou para trás

- Nenhuma entrega iniciada. Nada foi rodado: o plano se apoia em leitura de código e documentos de 21/12, conferidos na `origin/main` do app e da Central.
- Não li por dentro `importarDietaDeTexto`, o `PushService` e o menu do aluno; os planos dizem onde ler antes de cada passo.
- A Central local (`central-unificada`) também está atrás da main (153 commits): quem implementar T1 e N6 deve partir da `origin/main` dela.

## Andamento da execução

Memória da coordenadora (roteiro `roteiro-execucao-21-12.md`, seção J). Estados: Não iniciado, Em andamento, Pronto, Bloqueado. Commit e run são os reais; nunca inventados.

| Bloco | Plano | Estado | Último passo | Commit | Observação |
| --- | --- | --- | --- | --- | --- |
| 0 | preparação | Em andamento | planos copiados, worktrees | — | worktree do app estava em checkout interrompido (lock velho); restaurada |
| 1 | ajustes-e-acabamento-21-12 | Em andamento | código pronto (WIP local `4d5567081`); `mvn verify` completo e e2e em verificação | — | V166 local; a main não andou até 21/12 16h |
| 11 | agua-meta-do-treinador-21-12 (roteiro: logo depois do Bloco 1, antes do Bloco 2; dependência: Bloco 1 Pronto) | Não iniciado | — | — | A1 a A6; `revisor` no contrato e na migration; migration só depois do merge da `origin/main`; não toca em pagamentos |
| 2 | cores-e-acessibilidade-21-12 | Em andamento | regra pura, Marca, editores, aluno e sobras prontos; falta API (cor opcional em TipoDeSerie; OMITIR a chave quando nula: apps já instalados rejeitam `cor` no pacote) e e2e | 4d5567081 (WIP local, junto do Bloco 1) | depende do OTA do Gustavo para apps antigos |
| 3 | registro-e-acompanhamento + academia-e-cargas-possiveis | Não iniciado | — | — | — |
| 4 | central-de-notificacoes-21-12 | Não iniciado | — | — | — |
| 5 | overtraining-pay-taxas-21-12 | Não iniciado | — | — | — |
| 6 | fotos-antigas-do-aluno-21-12 | Não iniciado | — | — | — |
| 7 | colar-e-importar-treino-dieta-21-12 | Não iniciado | — | — | — |
| 8 | reformulacao-fluxo-central + assistente-operacional-ia | Não iniciado | — | — | — |
| 9 | exames-de-sangue-21-12 | Não iniciado | — | — | — |
| 14 | notas-para-ver-21-12 (renumerado: o 10 do roteiro é o Financeiro, de outra sessão; roda depois do Bloco 2) | Não iniciado | — | — | — |
| 15 | metodologia-leitura-21-12 (renumerado; depois do push do Bloco 2; PR + merge pela CI, a pedido) | Não iniciado | — | — | — |
| 16 | acesso-pausado-do-aluno-21-12 (pedido do Gustavo em 21/12; worktree `consultoria-app-pausado`, branch `acesso-pausado-21-12`) | Em andamento | agente de front lançado | — | só app do aluno; API só se faltar dado |
| 12 | PRs #379, #371, #370, #360 (aprovado pelo Gustavo em 21/12; por PR e CI) | Em andamento | agentes nos três PRs; #379 atualizado com a main | — | CI do #379 rodando |
| 13 | carregamento-e-abertura-21-12 (hand-off de outra sessão; worktree `consultoria-app/.claude/worktrees/carregamento-abertura`, branch `front/carregamento-abertura`) | Não iniciado | rascunhos web e Android sem revisão | — | e2e só com o Playwright livre; PR + merge pela CI, a pedido |

### Retomada (gravada em 21/12 antes de o Gustavo reiniciar o PC)

- Worktrees: `consultoria-app-exec-21-12` (branch `exec-21-12`, WIP local `4d5567081`: Blocos 1 e 2 juntos, nada publicado depois do `3e3b31300`); `consultoria-app-financeiro` (branch `financeiro-21-12`, WIP `75cd3e997`: F1 e F2 API e tela, F3 API em andamento); `consultoria-app-pr371`, `-pr370`, `-pr360` (branches `pr-371`, `pr-370`, `pr-360`, merge da `origin/main` em andamento SEM commit; no pr360 há arquivos ainda em conflito; os agentes não terminaram); `consultoria-app-base` (main pura `7d2f40c8b`, para comparar o e2e).
- PR #379 já atualizado com a `main` no GitHub (CI roda sozinha); falta conferir e fazer o merge.
- Docker: o motor travou sob carga e foi reiniciado; conferir `docker ps` antes de qualquer `mvn`. O `AbstractIntegrationTest` já tem o Postgres sem durabilidade (`fsync=off`, `tmpfs`); rodar `mvn -B -q verify -DforkCount=3 -DreuseForks=true --fail-at-end` e registrar o tempo em `memory/otimizar-testes-front-e-back.md`.
- Ordem seguinte: terminar verificação e publicar Blocos 1 e 2 (merge da `origin/main`, V168 em diante se a V166 colidir), Blocos 10 a 13 (Notas para ver, Metodologia, PRs, Abertura), depois 3 a 9. Financeiro (`financeiro-planos-e-lancamentos-21-12.md`) segue em paralelo: F3 precisa de revisor antes do commit.
- Subagentes não sobrevivem ao reinício: relançar a partir desta tabela.


- **Bloco 10 (Financeiro) é de outra sessão (aviso do Gustavo, 21/12):** a coordenadora não toca nele nem nos arquivos de pagamentos. O trabalho local já feito antes do aviso fica parado, sem publicar, na branch `financeiro-21-12` (worktree `consultoria-app-financeiro`; commits locais `75cd3e997` e `3ac86f062`: F1 e F2 API e tela, F3 API corrigida pela revisão; faltam F3 tela, F4 em diante, `AGENTS.md`).
- Água (Bloco 11) entra antes do Bloco 2; o Bloco 2 já tem código pronto no WIP local, só não é publicado antes da Água.
