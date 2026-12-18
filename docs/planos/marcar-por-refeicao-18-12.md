# Marcar a dieta por refeição (substitui a marcação por alimento)

Situação: Entregue em PR (18/12/2026) · Onde: branch `feat/marcar-por-refeicao` · Atualizado: 18/12/2026

## Objetivo
Marcar alimento por alimento ficou chato. O aluno passa a marcar a REFEIÇÃO inteira com um check no cabeçalho; a barra do dia, o lembrete e a adesão do treinador passam a contar por refeição. Substitui a marcação por item do [plano anterior](marcar-alimentos-da-dieta-18-12.md).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Unidade da marcação | A refeição (check no cabeçalho, ≥ 44, toque marca e toque desmarca, sem aviso nem desfazer); sai o check por item, o "em parte", o "Comi o substituto" e o "Desmarcar refeição" | Gustavo, 18/12 |
| 2 | Valores guardados | Kcal e macros da primeira opção da refeição no momento da marcação (a mesma soma do "Total do dia"); o aluno que come a opção B marca igual | Claude (a confirmar) |
| 3 | Dados | Coluna nova e aditiva `refeicoes_marcadas` (V164); a coluna por item `marcados` fica como está (nada apagado, sem leitura nem escrita), sem backfill: a marcação por item ainda não tinha chegado a aluno nenhum (OTA não publicado) | Gustavo, 18/12 ("só aditiva"); sem backfill: Claude |
| 4 | Adesão do treinador | "18 de 21 refeições na semana" e "Marcou em 3 de 7 dias" (saem a % de alimentos e as refeições "em parte") | Gustavo, 18/12 |
| 5 | Lembrete | Um cartão de aviso neutro, uma linha por refeição que faltou ("Faltou: Pré-treino", "10:00 · 466 kcal" só se a kcal é permitida), cada linha com o mesmo check da refeição, até 3 linhas + "e mais N"; logo abaixo da barra "Marcado hoje", na Dieta e no Início | Gustavo, 18/12 |
| 6 | Barra do dia | Um bloco por refeição marcada com as kcal dela; regras do `exibicaoValores` iguais | Gustavo, 18/12 |
| 7 | Local do aparelho | O depósito local `marcacao_da_dieta` troca a coluna `marcados` por `refeicoes_marcadas` direto no esquema 8 (nenhum aparelho tinha o esquema de marcação em produção) | Claude (a confirmar) |

## Passos
- [x] 1. Backend: V164, DTOs, upsert, serviço, testes — agente executor (ver evidência abaixo)
- [x] 2. Contrato e regra pura (`dominio/marcacaoDaDieta.ts`, `api/tipos.ts`, offline) — jest `src/dominio/marcacaoDaDieta`, `marcacaoFundida`, `src/offline/offline.test.ts` (251 testes)
- [x] 3. Tela: check no cabeçalho, barra, cartão de lembrete, adesão
- [x] 4. e2e: marcar/desmarcar, 360/390/430 sem rolagem horizontal
- [ ] 5. PR com os 7 checks, merge, deploy

## Fora do escopo
Marcar por item (saiu de propósito); escolher a opção da refeição ao marcar; push de lembrete.

## Evidências
- Backend: `mvn test` de MarcacaoDaDietaIntegrationTest, FlywayMigrationIntegrationTest, PapeisBancoIntegrationTest, ArquiteturaTest e privacidade/exportação/anonimização: rc=0; `classificar-migrations.test.sh` ok. `mvn verify` completo: pela CI.
- App: tsc 0 erros, eslint 0, jest de aluno, treinador, dominio e offline (691 suítes, 11.069 testes) verdes.
- e2e (este PC): marcar-alimentos-dieta e -preferencia, aluno-layout-dieta, tela-larga-ficha, placas-treinador, ver-como-aluno-lado-a-lado, inicio-aluno, troca-livre, dieta-por-dia: 198 passaram; falham só os que já falham na main (troca-livre "Última carga do Hack", ver-como-aluno "Concluir treino ligado" a 390). O balão do ⓘ a 390 falhou uma vez por `goto` abortado e passou sozinho.
- Testes alterados de propósito (por item → por refeição): marcacaoDaDieta.test, marcacaoFundida.test, offline.test, marcacaoNaDieta.test.tsx, CartaoAdesaoDaDieta.test.tsx, InterruptorDeMarcarAlimentos.test.tsx, marcar-alimentos-dieta.spec, marcar-alimentos-preferencia.spec, MarcacaoDaDietaIntegrationTest.
- Decisões da tela: sem opacidade na refeição marcada (contraste); sem kcal o resumo mostra só a proteína, sem "Ver macros".
- Pendente: texto novo em `docs/regras/app-aluno-e-dieta.md` e em `marcar-alimentos-da-dieta-18-12.md`; comentários antigos "marcar alimentos" em alguns arquivos.
