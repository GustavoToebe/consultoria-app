# Carga e bateria: anilhas já montadas, pilha da máquina e ajustes

Situação: Em andamento · Onde: branches `carga-e-bateria-1` (PR 1) e `carga-e-ajustes-3` (PR 3, em cima dele) · Atualizado: 29/12/2026

## Objetivo
O aluno abre "Carga e ajustes" e o peso já está montado com as anilhas da academia dele. Depois, a máquina de pino mostra as placas
que ela tem de verdade, e os ajustes ficam mais curtos. Pedido do Gustavo de 29/12 (Parte D), em três PRs.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Abrir montada | A folha abre com as anilhas prontas; nada entra na série antes de "Usar" (muda a decisão 4 de `carga-e-ajustes.md`) | Gustavo |
| 2 | Pilha | Cada máquina tem os pesos dela; "um passo de pilha para a academia toda" sai no PR 2 | Gustavo |
| 3 | Onde fica a academia | Passa do aparelho para a conta do aluno no PR 2 | Gustavo |
| 4 | Continuam | A barra não entra na conta; anilhas sem limite de quantidade; uma academia só; carga fixa do treinador nunca é trocada | Gustavo |
| 5 | Equipamento | Uma linha com "Trocar" no lugar das abas; a escolha é a mesma da linha Equipamento do exercício (`tipoDeEquipamentoPorExercicio`). Sem tipo conhecido, pergunta "Onde fica o peso?" | Gustavo |
| 6 | Peso a montar | Série, carga fixa, sugestão, última vez; sem nenhum, vazia. Montagem salva ou da última vez com o mesmo peso vale mais que a calculada | Gustavo |
| 7 | Conteúdo × escolha | O que a série já tem manda no equipamento mostrado até o aluno tocar em "Trocar"; o da última vez só responde quando não há tipo conhecido | executor-front |
| 8 | Vários suportes | O app não sabe como dividir o peso entre os suportes: mostra a última montagem como estava e diz o peso pedido | executor-front |
| 9 | Pino | Continua abrindo no peso da série ou do cartão "Da última vez"; a ordem da decisão 6 vale para as anilhas | executor-front |
| 10 | Nome | "Seletor de resistência" passa a ser "Alavanca de resistência" em tudo, também nas telas do treinador ("Posição da alavanca"). O formato gravado não muda | Gustavo |
| 11 | Ajustes | Uma linha por posição com −, número e +; nome, total e remover no ⋯. "Outro ajuste" e a alavanca são outras telas da folha; "Não informar" sai (tocar de novo tira) | Gustavo |
| 12 | Diminuir a quantidade | Tira só a última posição, e para na que algum registro usa: últimas montagens, registros e rascunhos do aparelho, última vez e recordes do pacote (`posicoesUsadas`). Pacote sem recordes: toda posição salva fica. Apagar o nome volta ao número, nunca tira a posição. **Substituída em 30/12:** a alavanca saiu do app (`perfil-de-resistencia.md` D17) | executor-front |
| 13 | "Outro ajuste" sem "Adicionar" | Voltar guarda o que foi escrito; gravar a série assim pergunta antes ("Salvar sem esse ajuste?") | executor-front |
| 14 | Onde ficam os dados | Placas no `cadastro` do aparelho; academia e equipamento por exercício numa tabela nova (V609 `academia_do_aluno`, uma linha por aluno, versionada) | executor (avisado ao Gustavo) |
| 15 | Juntar celular e conta | Parte por parte, sem perguntar: vale o que o celular mudou desde a última vez; na primeira vez a conta vence e o celular completa | executor |
| 16 | Pesos soltos | Em Minha academia, uma linha "Anilhas em cima da pilha" | executor |

## Passos
- [ ] 1. PR 1, só app: `dominio/anilhasMontadas` (menor número de peças, soma exata), equipamento com "Trocar", peso que não fecha,
  "Minhas anilhas" e convite dentro da folha — commit/run: escrito em 29/12, sem commit; jest da área e os e2e `carga-montada`,
  `carga-e-ajustes`, `aparelho-na-serie` e `carga-extra-e-academia` verdes no PC (320, 390 e 1280, claro e escuro, texto maior; não
  conferidos: claro areia, contraste alto e celular de verdade). Faltam o espelho da Ajuda (`gerar-ajuda-do-assistente`), os guias e a novidade
- [ ] 2. PR 2, API antes do app: pesos de cada máquina no cadastro do aparelho, desenho da pilha, academia e equipamento por exercício na
  conta do aluno (versão, sem internet, exportação e exclusão dos dados) — commit/run: escrito em 29/12, sem commit; resultados no
  relatório da unidade. Faltam os guias, a novidade e a conferência no celular de verdade e com leitor de tela
- [ ] 3. PR 3, só app: ajustes em linha com − e +, "Outro ajuste" em tela curta, "Alavanca de resistência" — commit/run: escrito em
  29/12, sem commit; jest da área e os e2e `carga-e-ajustes`, `aparelho-na-serie`, `carga-montada`,
  `carga-extra-e-academia` e `evolucao-da-ficha` verdes no PC (84; 320, 390 e 1280, claro e escuro, texto maior; não conferidos: celular
  de verdade, leitor de tela e os outros temas). Espelho da Ajuda gerado; faltam os guias e a novidade

## Fora do escopo
- Limite de quantidade por anilha, peso da barra e várias academias.

## O que ficou para trás
- `anilhasQueSomam` já serve por suporte; falta usá-la no perfil de resistência.
- A linha da série, o histórico e o gráfico continuam dizendo "Perfil 5": a API também escreve esse texto (`ProgressoPonto.perfil`),
  então trocar por "Alavanca 5" pede os dois lados juntos.
- Uma posição usada só em série com técnica, fora do que o aparelho conhece, não aparece nos recordes e pode sair da lista; a série guarda
  a cópia do nome. Fechar isso de vez pede a API dizer quais posições têm registro.
- Digitar o nome de uma máquina arquivada a traz de volta sem as posições da alavanca dela (já era assim antes do PR 3).
- Não há como apagar os pesos de uma máquina (só corrigir ou copiar); arquivar a máquina tira a pilha da lista.
- A imagem mostra "Anilhas em cima da pilha" como linha que abre outra tela; na folha continua a grade no lugar, como antes.
- Uma segunda máquina que ganhou os pesos e nunca foi usada numa série ("Usar") não aparece na lista daquele exercício depois de fechar a folha; continua em Minha academia.
