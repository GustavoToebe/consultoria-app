# Financeiro, item 24 parte 4: reajuste em lote e repasse por membro

Situação: Escrito, **sem integração e e2e finais verificados** · Onde: branch financeiro-24-4 (sobre a 24-3) · Atualizado: 02/01/2027

## Objetivo
O treinador aplica o preço novo de um plano a quem já o contratou e vê quanto repassar a cada membro da equipe pelo que
foi recebido no mês.

Antes de mexer: duas rotas com prévia (reajuste), um relatório e uma coluna anulável em `usuario` (V639). Não muda
cobrança paga nem vencida, e nada é cobrado nem enviado. Pode quebrar: reajuste em dobro, valor combinado atropelado,
link antigo baixando o valor errado e o total do repasse não fechar com o "Recebido".

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| J1 | De onde vem o valor novo | O preço atual do plano (o treinador muda em "Editar plano"). O corpo só leva o valor visto na prévia. Por ser valor absoluto, repetir não acumula | Execução, **a confirmar** |
| J2 | Quem entra | Contratação recorrente `ATIVA`, sem valor combinado, aluno ativo, mesma periodicidade do plano, fora do contrato fechado e da Kiwify automática | Execução, **a confirmar** |
| J3 | Quem fica de fora e aparece | Valor combinado, pausada, periodicidade diferente, contrato fechado e desconto pendente que zeraria o valor novo | Execução, **a confirmar** |
| J4 | "Próxima cobrança em diante" | As mensalidades abertas que não venceram (a de hoje conta) e as que ainda vão nascer. Vencida, paga, com desconto, paga em parte ou com outro preço não mudam. Checkout do Asaas gerado: consultado na hora e apagado antes de mudar; pago, em processamento ou sem conseguir apagar, não muda | Execução, **a confirmar**; checkout: Gustavo (02/01) |
| J5 | Link já gerado | Sai da cobrança reajustada; o vencimento (e o empurrado) não muda | Execução |
| J6 | Toque repetido | Preço igual ao visto e ninguém mais a mudar: 200 `repetido`, sem gravar nem auditar | Execução |
| P1 | Base do repasse | O "Recebido" da Visão geral: bruto das cobranças pagas, pela data do pagamento, até hoje | Execução, **a confirmar** |
| P2 | De quem é o recebimento | Do responsável que o aluno tinha **no mês**, com a porcentagem do mês; sem responsável vai em linha própria. Mês anterior ao atual é fechado: a troca vale do mês atual em diante (V671 guarda o valor de antes de cada troca). Antes da primeira troca vale o que estava vigente na V671. Estorno e pagamento retroativo ainda mudam o total do mês, para bater com o "Recebido" | Gustavo, 02/01 (histórico); detalhes da execução |
| P3 | Conta | Porcentagem (0 a 100, 2 casas) sobre o total do membro, arredondada uma vez (metade para cima); o total do repasse é a soma das linhas | Execução, **a confirmar** |
| P4 | Quem vê e muda | `FINANCEIRO_LER` + `EQUIPE_LER` para ver, com `FINANCEIRO_ALTERAR` para mudar a porcentagem; "só os próprios alunos" não acessa nenhuma das duas funções | Execução, **a confirmar** |
| P5 | Primeira porcentagem de um membro | A tela pergunta "A partir de qual mês?" (atual marcado; anteriores com pagamento, cada um com o valor); vale do escolhido em diante. Depois de salva, mudar não altera mês fechado | Gustavo, 02/01; "primeira" = por membro, e "sem dado" = mês sem pagamento dos alunos dele: execução, **a confirmar** |

## Passos
- [ ] 1. API: reajuste (prévia e aplicar), repasse e V639 — commit/run: sem commit. Compila com as regras do Error Prone; ArquiteturaTest, CatalogoPermissoesTest e ObjetoDaAuditoriaTest passam (50). **Nenhum teste com banco rodou** (fila do PC sem memória, saída 75)
- [x] 2. App: tipos, rotas e regras em `dominio/` — commit/run: sem commit; typecheck e jest relacionado (18 suítes, 253 testes)
- [ ] 3. Telas: "Reajustar alunos" no plano, parte "Repasse" em Movimentações; guia, ajuda, novidade e e2e — commit/run: sem commit. e2e novo 8 de 8 antes de os cinco botões virarem chips no celular; **depois disso não rodou** (nem as e2e diretas)
- [ ] 4. Repasse de mês fechado (02/01, branch repasse-historico-53): V671 `repasse_anterior` (número provisório), troca registrada na edição, no lote,
  na importação e na porcentagem; botão só no mês atual — commit/run: sem commit. No PC (02/01): compilou e `GravadorDaImportacaoTest` passou; em `ReajusteERepasseIntegrationTest` 8 de 10, as 2 novas caíram no preparo do teste, já ajustado
  **sem nova execução** (fila sem memória, saída 75). **Sem rodar:** Flyway, PapeisBanco, Arquitetura, jest, e2e e capturas. Revisão independente (dinheiro e migration) pendente
- [ ] 5. A partir de qual mês na primeira definição (02/01, branch repasse-a-partir-de; sem migration) — commit/run: sem commit. **Nenhum teste rodou** (02/01: teste no PC proibido; só eslint dos arquivos do app): API, jest, typecheck, e2e e capturas ficam com a CI no PR em rascunho. Revisão independente (dinheiro) pendente

## Fora do escopo
- Reajuste por percentual e opção de incluir quem tem valor combinado (muda-se no "Alterar" de cada um).
- Gerar lançamento de saída do repasse, repasse fixo por aluno e fechamento do mês.

## O que ficou para trás

- Antes do merge, na CI: ReajusteERepasse, FlywayMigration, PapeisBanco, DescontoEParcial, TrocaDePlano, RenovarEAdiantar, Resultado, TravaDosAlunosPropriosCobertura, SoAlunosProprios, AutorizacaoEquipe, Privacidade e a suíte e2e.
- Revisão independente (dinheiro e migration); número da V639 é provisório; `prs:` da novidade por preencher.
