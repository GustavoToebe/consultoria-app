# Dieta: "Por refeição" e "Total da opção A" mais legíveis (01/12)

Pedido do Gustavo (01/12), logo depois do hotfix do total parcial (PR #128, main b033d456). Branch `dieta-total-da-opcao-e-por-refeicao`. Vale para o editor de dieta do aluno e o editor do modelo de dieta do Planejamento (mesmos componentes); a tela do aluno e o PDF não mudam, a não ser onde dito.

## Decisões (do pedido; só tokens e componentes existentes)
- **D1 Por refeição** (coluna da direita do Total do dia, `treinador/dieta/PorRefeicao`):
  - kcal com "(parcial)" quando falta valor (já feito no hotfix), nunca "—" se algum item tem valor;
  - barra com tamanho = parte da refeição no total do dia, dividida nas cores de P, C e G (as bolinhas do topo, proporcionais às kcal de cada macro: P e C × 4, G × 9); sem total conhecido (dia sem kcal ou parcial), sem barra;
  - linha pequena embaixo com os macros "P 24 · C 47 · G 17 g" e, ao lado da kcal, o % do dia ("437 kcal · 31%");
  - tocar na refeição leva até ela no editor.
- **D2 Total da opção A** (rodapé da tabela de alimentos, `AlimentosDaOpcao`/`TotalNaTabela`):
  - rótulo e unidade junto de cada número, com as bolinhas: "437 kcal · P 24,0 g · C 47,1 g · G 17,3 g · Fibra 1,4 g", alinhados às colunas no PC e em grade no celular;
  - divisão das calorias "P 22% · C 43% · G 35%" (P e C × 4, G × 9, sobre a soma dos macros; parcial quando faltar valor);
  - "parcial" como selo que, ao passar o mouse ou tocar, diz quais itens estão sem valor ("Queijo e banana sem fibra informada");
  - fundo levemente destacado (token existente) para parecer um total.
- **D3** Regras novas (percentual do dia, divisão das calorias, itens sem valor por campo) em `dominio/dieta.ts` com jest.
- **D4** Tema claro e escuro, acessível (nome acessível com os valores, selo alcançável por teclado e toque), 1366 e 390 px; capturas antes e depois.

## Passos
- T-001 regras puras em `dominio/dieta.ts` + jest. T-002 telas e e2e. T-003 docs (`design-e-front.md`, `AGENTS.md` se citar) e relatório.

## Evidência
- T-001 regras puras em `dominio/dieta.ts` (`divisaoDasCalorias`, `percentuaisInteiros`, `kcalPorRefeicao` com percentual e macros, `itensSemValorPorCampo`, `textoDosItensSemValor`) com jest.
- T-002 `treinador/dieta/PorRefeicao`, `AlimentosDaOpcao.TotalDaOpcao`, `ui/SeloComDica` (copia o comportamento do `DicaDeTexto`, com `shortcut:`: o certo é o `DicaDeTexto` aceitar outro gatilho e virar uma peça só). `ComparacaoDasOpcoes` e `TotalDoDia` não mudaram (o toque na refeição já existia por `aoAbrirRefeicao`/`rolarAte`).
- Decisões visuais: o selo "parcial" é neutro (fibra faltando é comum, âmbar encheria a tela); os macros ficam ao lado da barra para a linha manter a altura e o "Por refeição" terminar junto dos ladrilhos em 1366.
- Verificação: tsc, lint, jest (122 suítes / 6.845 testes em src/ui, dominio/dieta, treinador/dieta, pdf, aluno), e2e pela fila (260 passaram, 2 pulados; os 2 que falharam foram corrigidos e rerodados: `dieta-correcoes-30-11` e `fibra-do-alimento`; novo `dieta-totais-por-refeicao-01-12`). Capturas em `Documents\capturas\dieta-totais-01-12\antes` e `...\depois`.
- Não conferido: Areia e contraste alto, aparelho nativo (toque no selo), leitor de tela.
- Fora desta frente: tela do aluno e PDF (não mudam); lista de modelos e resumo do Início do aluno seguem estritos (decidir com o Gustavo).
