# Gamificação refeita: patentes, emblemas, sequência e ranking (22/12)

Situação: Em execução (G1 a G10 prontos, feba5f185 e 4a352aa67; no merge com `lote5-23-12` como V229 e V230; ver "O que ficou para trás") · Onde: `lote5-23-12` · Atualizado: 23/12/2026

Fonte: leitura do código da `origin/main` em e036f3427 (22/12/2026). Nada foi executado. Reconferir "Como está hoje" se `comunidade/`, `sessoesconcluidas/` ou `notificacoes/` mudarem.
A partir de 04/01/2027 o XP, as patentes e o ranking seguem `temporadas.md`.
Substitui o que `xp-e-niveis.md` decidiu sobre valores, curva, XP derivado e nome escondido. Não substitui os **Desafios** (passo 4 de `registro-e-acompanhamento-21-12.md`), que continuam lá com placar próprio.

## Objetivo
O aluno enxerga o quanto evoluiu, sabe o que falta para o próximo passo e é avisado na hora em que ganha algo. O treinador vê isso na ficha e usa para puxar conversa. Só constância e uso do plano contam: nunca peso, medida, foto, resultado de exame ou suplemento.

## Como está hoje (conferido no código)
| # | Achado | Onde | Efeito |
| --- | --- | --- | --- |
| A1 | 4 das 9 conquistas **nunca são dadas**: semana completa, 4 semanas de constância, recorde de carga e plano em dia | `ComunidadeService.avaliarConquistas` só grava as 5 de contagem de treinos | O aluno faz e não ganha |
| A2 | Conquista é gravada quando alguém **abre a tela** (GET), não quando o aluno treina | `GET /aluno/comunidade/conquistas`, `/ranking`, PUT do perfil | Sem momento de comemoração |
| A3 | Ganhar conquista não gera aviso, push nem animação | `TipoDePush` e `NotificacaoService` sem esse caso | O aluno não fica sabendo |
| A4 | Não aparecem as que faltam nem o progresso | `NumerosDoAluno.tsx` | Sem meta à vista |
| A5 | Todas usam o mesmo desenho; o campo `icone` é ignorado | cartões de conquista | Nenhuma parece especial |
| A6 | XP é recalculado do zero, com todo o histórico, a cada leitura; na lista de colegas, uma vez por colega | `XpService` | Fica mais lento a cada mês e não há extrato |
| A7 | Nível linear: 100 XP sempre, sem nome nem marco | `RegrasXp.nivel` | "Nível 23" não diz nada |
| A8 | Dois números de pontos na mesma tela: XP e `treinos × 10` | `RankingResponse.pontuacao` | Confunde |
| A9 | Posição conta treinos da vida toda, entre todos os ativos, inclusive quem nunca treinou | `obterRanking` | Quem entrou agora nunca sobe |
| A10 | Plano sem dia fixo nunca fecha "semana completa" | `RegrasXp.semanaCompleta` (`total` zero) | Aluno de ABC livre não ganha |
| A11 | Sequência de semanas só existe no app; `BadgeNivel` só existe em teste | `dominio/constanciaDeTreinos.ts`, `aluno/BadgeNivel.tsx` | Não dá para premiar nem mostrar ao treinador |
| A12 | O treinador não vê nada disso | ficha e Números | Perde o gancho de conversa |

**Fica como está:** perfil da comunidade (cor, moldura, até 4 destaques), a regra de perfil reservado e de menor de idade, e a tela "Mandou bem!" como lugar da comemoração.

## Desenho novo

### 1. Pontos (XP), com extrato
| Origem | XP | Limite |
| --- | --- | --- |
| Treino completo / parcial | 10 / 5 | 1 por dia, o melhor do dia |
| Semana cumprida | 20 | 1 por semana |
| Recorde de carga | 15 | 1 por exercício por dia e **2 por dia** no total (novo: a carga é digitada pelo aluno) |
| Emblema comum / raro / épico / lendário | 15 / 40 / 80 / 150 | 1 vez cada (hoje: +50 por qualquer um) |

**Semana cumprida:** com dias fixos, todos feitos. Sem dias fixos, treinar em tantos dias quantas sessões o plano tem, com teto de 5.

**Sequência:** semanas seguidas (segunda a domingo) com pelo menos um treino, como o Gustavo decidiu em 05/12. A semana em andamento não quebra. Novo: semana sem plano vigente não conta nem quebra, e a cada 8 semanas seguidas o aluno ganha uma **folga** (guarda até 2), gasta sozinha numa semana vazia.

### 2. Patentes (os ranks)
Substituem o número do nível na tela. Cada patente tem três divisões (III, II, I), menos Lenda. **Patente não cai por falta de treino.** Só uma correção (reabrir um treino) desconta o XP dele.

| Patente | XP | III / II / I | Quando chega* |
| --- | --- | --- | --- |
| Ferro | 0 | 0 / 80 / 160 | Início |
| Bronze | 250 | 250 / 410 / 580 | ~1 mês |
| Prata | 750 | 750 / 1.030 / 1.310 | ~2 meses |
| Ouro | 1.600 | 1.600 / 2.060 / 2.530 | ~5 meses |
| Platina | 3.000 | 3.000 / 3.660 / 4.330 | ~9 meses |
| Diamante | 5.000 | 5.000 / 6.000 / 7.000 | ~1 ano e 2 meses |
| Mestre | 8.000 | 8.000 / 9.330 / 10.660 | ~2 anos |
| Lenda | 12.000 | sem divisão | ~3 anos |

\* Conta com 80 XP por semana (4 treinos completos, semana cumprida e pouco mais de 1 recorde), sem somar emblemas, que antecipam um pouco. São estimativas: conferir com a base real no passo G2 antes de fixar.

### 3. Emblemas
Cada grau é um emblema próprio. Forma = família, cor = raridade, número romano = grau. A cor nunca é o único sinal: a raridade também vem escrita. São 54 no total; ganhar todos os que valem XP soma 2.530, menos que o caminho até Diamante, então a constância continua mandando na patente.

| Família | Graus (critério) | Raridade | De onde sai |
| --- | --- | --- | --- |
| **Presença**: dias com treino concluído | 1, 10, 25 / 50, 100 / 200, 365 / 500, 1.000 | comum / raro / épico / lendário | `sessao_concluida` (sem `so_guia`) |
| **Sequência**: semanas seguidas | 2, 4 / 8, 12 / 26 / 52 | comum / raro / épico / lendário | regra nova no servidor |
| **Semana cumprida**: total de semanas | 1, 5 / 15, 30 / 60 | comum / raro / épico | plano vigente + `sessao_concluida` |
| **Recorde**: dias com recorde de carga | 1, 5 / 20 / 50 / 100 | comum / raro / épico / lendário | `recordes/RecordesPessoais` |
| **Séries**: séries feitas | 500 / 2.500 / 10.000 | comum / raro / épico | `execucao_serie` |
| **Mobilidade**: dias com mobilidade feita | 1, 10 / 40 / 120 | comum / raro / épico | `mobilidade_registro` |
| **Ciclo fechado**: planos concluídos com 80% ou mais das semanas cumpridas | 1 / 3 / 6 | raro / épico / lendário | pasta com `concluida_em` (redefine "Plano em dia") |
| **Acompanhamento**: atualizações enviadas até o dia combinado | 1, 4 / 12 / 24 | comum / raro / épico | `atualizacao` (só o envio, nunca o conteúdo) |
| **Tempo de casa**: meses desde o 1º treino, ainda ativo | 3 / 6, 12 / 24 | comum / raro / épico | 1º `sessao_concluida` |
| **Turma**: primeira publicação ou comentário; votou em 5 enquetes | 1 / 5 | comum | `comunidade_*` (poucos graus, para não premiar volume de postagem) |
| **Diário** (privado, sem XP): dias com dieta marcada; dias com água registrada | 7 / 30 / 100, cada | comum / raro / épico | `marcacao_da_dieta`, `agua_do_dia`: conta **registrar**, nunca a quantidade |
| **Secretos**: "De volta" (treinou depois de 21 dias parado), "Virada" (treinou em 31/12 ou 01/01), "Ano inteiro" (treinou nos 12 meses do ano) | — | comum / raro / lendário | `sessao_concluida` |

Exemplos de nome e texto: "Primeira de muitas" (1º treino) · "Centena" (100 dias de treino) · "Dois meses sem falhar" (8 semanas) · "Peso novo" (1º recorde) · "Destravado" (10 dias de mobilidade) · "Missão cumprida" (1º ciclo fechado) · "De volta ao jogo" (retorno).

**Não entra porque o dado não existe:** "treino de madrugada" (a conclusão guarda a data, não a hora do treino) e "presente no aulão" (não há registro de presença).

### 4. Ranking do mês (D1)
Só entre quem **escolheu participar**. Soma o XP do extrato no mês, zera todo dia 1º, empate divide a posição, mostra os 10 primeiros e a posição de quem olha. Usa o nome já exibido na comunidade. Perfil reservado não participa, e **menor de idade nunca participa**, mesmo que tenha aberto o perfil (hoje a escolha dele vale; no ranking, não). "Sua posição" e "pts" de hoje saem.

### 5. Onde aparece
- **Início do aluno:** cartão com patente, barra até a próxima divisão e sequência.
- **"Mandou bem!":** o que aquele treino rendeu (+XP e origem). Ao desbloquear, o emblema entra com animação curta e vibração, respeitando movimento reduzido. Sem internet, aparece quando sincronizar.
- **Tela nova "Conquistas"** (`/aluno/conquistas`): patente, os 3 emblemas mais próximos, galeria por família com bloqueados e progresso (secretos como "?"), extrato de XP e ranking.
- **Perfil do colega:** patente e destaques. Nunca XP, extrato nem a família Diário.
- **Sino e push:** um aviso por sincronização ("Você ganhou 2 emblemas"), com preferência para desligar.
- **Treinador:** na ficha, patente, sequência, últimos emblemas e "falta pouco". Em Configurações, liga e desliga a gamificação e o ranking da consultoria.

## Contratos
**Banco** (números de migration escolhidos na hora; em 22/12 a maior da main era a V202):
- `xp_lancamento`: `consultoria_id`, `aluno_id`, `origem`, `chave`, `pontos`, `data`, `criado_em`; único `(aluno_id, chave)`; índice `(consultoria_id, data, aluno_id)`.
- `gamificacao_aluno`: uma linha por aluno com `xp_total`, sequência atual e maior, folgas, `participa_do_ranking`, `atualizado_em`. É também a linha travada durante o cálculo.
- `conquista_aluno`: saem `titulo`, `descricao` e `icone` (passam a vir do catálogo) e entra `visto_em`. `tipo` continua sendo a chave do grau (`TREINOS_50` já funciona assim).
- `consultoria`: `gamificacao_ativa` e `ranking_ativo`, ligados por padrão.
- Todas com `@TenantId`, na exportação, na anonimização e na exclusão do aluno.

**Motor:** `gamificacao/MotorDeGamificacao.reconciliar(alunoId)` trava a linha do aluno, calcula com regra pura o que deveria existir e grava só a diferença. O mesmo método serve para treino novo, treino reaberto, registro offline atrasado e carga inicial. Emblema ganho não é retirado.
- Roda depois do commit de: conclusão de treino, sincronização de séries, mobilidade, dieta, água, atualização enviada, comunidade e pasta concluída. Falha aqui nunca derruba o registro do aluno; o job da madrugada repara.
- Carga inicial **silenciosa**: concede o retroativo já visto, sem aviso nem animação, e mostra uma vez "Suas conquistas foram atualizadas".

**Rotas:** `GET /aluno/gamificacao` (resumo) · `/emblemas` · `/extrato?pagina=` · `/novidades` · `POST /novidades/vistas` · `GET /ranking?mes=` · `PUT /ranking/participacao` · `GET /alunos/{id}/gamificacao` (`ALUNO_LER`) · `GET|PUT /consultoria/gamificacao`.
A família Diário só sai para o treinador com `ALUNO_SENSIVEL_LER`. O app para de calcular XP: `dominio/xp.ts` (já sem uso em tela), `RegrasXp` e `paridade-xp/` saem.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Ranking entre alunos | Patentes + ranking do mês, só para quem escolher participar e sem menores de idade | Gustavo (22/12) |
| D2 | Dieta e água | Emblemas privados e sem XP, contando só os dias registrados (mantém a decisão de 16/11: dieta não dá XP) | Gustavo (22/12) |
| D3 | Nomes das patentes | Ferro, Bronze, Prata, Ouro, Platina, Diamante, Mestre, Lenda. Outra opção: Aquecimento, Base, Ritmo, Força, Potência, Elite, Titã, Lenda | Proposta |
| D4 | Número do nível | Sai da tela; fica a patente | Proposta |
| D5 | Refazer o motor em vez de ligar só o que falta | Sim: A1, A2, A3 e A6 têm a mesma causa | Gustavo (22/12: refazer se ficar melhor) |
| D6 | Prêmio | Nenhum na patente nem no ranking; prêmio é dos Desafios | Proposta (mantém 16/11) |
| D7 | Folga na sequência | Uma a cada 8 semanas, até 2 guardadas; semana sem plano não quebra. Muda a regra de 05/12, em que uma semana vazia zera | Proposta |

## Passos
| ID | Entrega | Depende | Executor | Arquivos de escrita (exclusivos) |
| --- | --- | --- | --- | --- |
| G1 | Regras puras: XP, patente, sequência com folga, semana cumprida e catálogo, com testes | D2 | `executor` | `api/.../gamificacao/regras/**` e testes |
| G2 | Migrations, entidades, motor, carga inicial e job; conferência da curva com dados de demonstração | G1 | `executor` | `gamificacao/**`, migrations, testes de total de migration |
| G3 | Ganchos nos eventos, privacidade (exportar, anonimizar, excluir) e aviso no sino e push | G2; `lote-22-12` na main (mexe em `notificacoes/`) | `executor` | services de origem, `privacidade/**`, `push/TipoDePush`, `notificacoes/**` |
| G4 | Rotas do aluno, do treinador e da consultoria. Os campos antigos continuam até o G8 | G2 | `executor` | controllers e DTOs de `gamificacao/` |
| G5 | Regras do app: tipos, cache offline do resumo, textos; saem `xp.ts` e `BadgeNivel` | G4 | `executor` | `app/src/dominio/gamificacao*`, `api/rotas.ts` |
| G6 | Peças `Patente` e `Emblema` em SVG (a biblioteca já está instalada), nos temas claro, areia e escuro | — | `executor-front` | `app/src/ui/Patente*`, `app/src/ui/Emblema*` |
| G7 | Tela Conquistas, cartão do Início e comemoração | G5, G6 | `executor-front` | `app/src/aluno/conquistas/**`, `NivelDoAluno`, `concluido.tsx`, e2e |
| G8 | Ranking do mês e perfil do colega; a sessão principal tira os campos e as regras antigas da API depois das telas | G5, G6, G7, D1 | `executor-front` | `app/src/comunidade/**`, e2e; depois `api/.../comunidade/**` |
| G9 | Ficha do aluno e Configurações do treinador | G5, G6 | `executor-front` | cartão novo em `app/src/treinador/`, página de Configurações, e2e |
| G10 | `docs/regras/api-crm-e-comunidade.md`, `app-aluno-e-dieta.md`, Ajuda e fechamento do plano antigo | todos | `executor-rapido` | `docs/**` |

**Ondas:** G1 → G2 → G3 e G4 → G5 e G6 → G7 e G9 → G8 → G10. G4 a G8 sobem no mesmo lote, para nenhuma tela ficar sem o número antigo nem o novo. Em G3 e G4 a sessão principal aplica qualquer mudança em arquivo comum.

- [x] G1 — commit/run: feito, sem commit
- [x] G2 — commit/run: feito, sem commit
- [x] G3 — commit/run: feito, sem commit
- [x] G4 — commit/run: feito, sem commit
- [x] G5 — commit/run: feito, sem commit
- [x] G6 — commit/run: feito, sem commit
- [x] G7 — commit/run: feito, sem commit
- [x] G8 — commit/run: feito, sem commit
- [x] G9 — commit/run: feito, sem commit
- [x] G10 — commit/run: feito, sem commit

## Aceite
- Cada emblema do catálogo tem teste que o ganha e teste no limite de baixo. Um teste falha se existir tipo sem concessão (o erro A1 não volta).
- Reenviar o mesmo registro, ou duas sincronizações juntas, não duplica XP nem aviso. Reabrir o treino tira o XP daquele treino.
- Treino offline de ontem enviado hoje cai no dia e no mês certos (Brasília).
- Lista de 50 colegas faz um número fixo de consultas.
- Aluno de outra consultoria: 404. Reservado e menor não aparecem no ranking. Colega nunca recebe XP nem Diário.
- Carga inicial não manda push. Consultoria com a gamificação desligada não mostra cartão, tela nem aviso.
- `mvn verify`, typecheck, lint, jest e e2e completo (muda contrato da API). Revisão independente no G2 e no G3 (migration, isolamento e dado sensível).

## Riscos
- **Curva errada:** os prazos são estimativa. Os limites moram só em G1 e `reconciliar` refaz o total.
- **Carga digitada:** recorde inflado rende no máximo 30 XP por dia; não há como provar a carga.
- **Desempenho:** o motor relê o histórico do aluno por evento. Medir no G2 com aluno de 2 anos; se passar de 200 ms, calcular só a semana afetada.

## Fora do escopo
- Desafios com prêmio, ranking por pod, emblema criado ou entregue à mão pelo treinador, tonelagem levantada (soma cargas digitadas) e loja de pontos.

## O que ficou para trás
Escolhas conservadoras da implementação (23/12), a confirmar:
- O XP e o dia do emblema são os de quando o critério foi cumprido; a carga inicial é silenciosa, só o que é de hoje comemora, e ganho com mais de 7 dias entra como visto.
- A caixa de aviso desligada vale para o sino e o push (rota nova `PUT /aluno/gamificacao/avisos`).
- O ranking só é visto por quem participa e só lista XP acima de zero.
- "Em dia" é a atualização enviada até a data marcada; tempo de casa conta meses desde o primeiro treino; "Ano inteiro" é o mesmo ano civil.
- As chaves da consultoria usam `COMUNIDADE_MODERAR` (no app a tela também pede `TREINO_LER`, como a Comunidade) e ficam numa tela nova de Configurações.
- O perfil do colega mantém a lista de emblemas (sem o Diário), além da patente e dos destaques. A aba "Conquistas" da Comunidade virou "Ranking" e a patente leva à tela nova.
- Cartão, tela e ranking do aluno seguem a chave do retorno imediato (sem "Concluir treino" não há XP de treino).
- A V230 não é compatível com a versão anterior da API (pequena indisponibilidade no deploy).

Falta:
- Cache offline do resumo (hoje só na memória).
- Teste de número fixo de consultas na lista de 50 colegas.
- Medir o motor com um aluno de 2 anos e conferir a curva com dados de demonstração.
- Revisão independente de G2 e G3, `mvn verify` e a e2e inteira.
