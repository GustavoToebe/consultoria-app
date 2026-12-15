# Biblioteca: lista com ícones nas abas

Situação: Concluída em 15/12/2026 · Onde: branch `front/biblioteca-lista-com-icones` · Atualizado: 15/12/2026

## Objetivo
As abas Exercícios, Alimentos (e a sub-aba Suplementos) e "Copiar do catálogo pronto" ganham o mesmo bloco de "Outros"
(`ui/ListaComIcones`: ícone + frase curta, sem título), embaixo do subtítulo de uma linha que já existe, com fatos do app
conferidos no código.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Peça e espaçamento | `ListaComIcones`, primeiro filho do `Cartao`, como em "Outros" (colunas: D5) | Gustavo (pedido de 15/12) |
| D2 | "Os exercícios que você escolhe ao montar o treino." | Fora: repete o subtítulo da aba | sessão |
| D3 | "Valores por quantidade-base (100 g)" | Trocada: a base não é sempre 100 g (`baseQuantidade`/`baseUnidade`); a frase diz que a dieta segue a quantidade escrita, na proporção da base | sessão |
| D5 | Colunas | `colunas="auto"` pela área da `Tela` (`useAreaDaTela` − `FOLGA_DO_CARTAO`) nas quatro abas: numa coluna, as 4 frases do Catálogo deixavam faixa vazia de 328×440 px em 1280×720. "Outros" fica como estava | sessão |
| D6 | Frase do vídeo | O vídeo é copiado ao escolher o exercício (`EditorDeTreino.tsx:803`), a imagem é lida ao vivo: "A imagem aparece no treino do aluno; o vídeo vai junto quando você escolhe o exercício." | sessão (revisão) |
| D4 | Catálogo e Suplementos | Já tinham a lista com 2 itens (lote de 14/12): ganham os fatos que faltavam (o que é copiado, a cópia editável, não copia de novo; link e cupom, dose e horário) | sessão |

## Passos
- [x] 1. Frases conferidas e aplicadas nas quatro listas — commit: `7ba97976`
- [x] 2. e2e `biblioteca-lista-com-icones` (390 e 1280, 8 casos) e a guarda "sem faixa vazia" da Biblioteca nas 5 resoluções (30) e `biblioteca-*` (138) verdes — commit: `7ba97976`
- [x] 3. PR #289 mesclado (`b33b4c4c`); deploy no run 49473509800 (`9c5ae598`, testar-app, imagem-web e publicar ✅; o run do próprio merge, 49473406405, foi cancelado pelo push seguinte)

## Fora do escopo
- "Outros" não muda.

## Onde cada frase foi conferida
Exercícios: vídeo copiado ao escolher (`app/src/treinador/treino/EditorDeTreino.tsx:803`), vídeo e imagem na tela do aluno
(`app/src/aluno/ExercicioAluno.tsx:218,253`; `api/.../biblioteca/AlunoExercicioController.java:41`); filtros
(`app/src/treinador/treino/FolhaBiblioteca.tsx:41,107`) e grupo no Resumo da semana (`EditorDeTreino.tsx:198,575`,
`ResumoDaSemana.tsx:63`); tirar não muda o plano (`api/.../biblioteca/BibliotecaService.java:226`, cópia em
`api/.../treino/ConteudoTreino.java:194-199`).
Alimentos: proporção da base (`app/src/dominio/dieta.ts:64-77`; base em `app/src/api/tipos.ts:646-647`); medidas na dieta
(`app/src/treinador/dieta/FolhaMedidaCaseira.tsx:29-30`); substitutos (`app/src/dominio/substitutos.ts:27-41`); catálogo
(`BibliotecaService.java:470-482`), planilha (`GravadorDaImportacao.java:160`, destino `alimentos`) e Novo alimento.
Suplementos: link e cupom para a dieta (`app/src/treinador/dieta/SuplementacaoDaDieta.tsx:64`) e para o aluno
(`app/src/aluno/CartoesDosComplementos.tsx:53-54`); dose e horário só no item da dieta (`app/src/api/tipos.ts:1226-1235`
× biblioteca sem dose, `tipos.ts:2453`).
Catálogo: o que é copiado (`BibliotecaService.java:302-316` e `copia`, 495-507), editável (`alterarExercicio`, `alterarAlimento`,
sem restrição de origem), nome já ativo não é copiado de novo (`existentes.add(chaveDoNome(...))`, 307 e 476).

## O que ficou para trás
- Temas claro, escuro e areia conferidos só pelo código (a peça usa `cores.textoSuave` e o `Texto`), sem captura por tema.
