# Série que some e o fluxo do editor (R1128-C03 e R1128-C08)

Situação: Em andamento · Onde: branch serie-que-some (worktree consultoria-app-serie-que-some, sobre a editores-planejamento-01-12, HEAD a60970e8) · Atualizado: 01/12/2026

## Objetivo
No editor de séries (Planejamento › Dia de treino, Semana de treino, Receita de séries e treino do aluno), trocar o tipo de uma série não pode mais fazer outra sumir ou "tomar o lugar" dela. E o editor ganha o fluxo que faltava: estado não salvo claro, desfazer e refazer (botão e Ctrl+Z) e uma pergunta de saída com "Salvar e sair", "Sair sem salvar" e "Continuar editando".

## Causa raiz (investigação de 01/12, reproduzida em e2e e jest)
- Trocar o tipo põe na série os valores que o tipo traz por padrão (`dominio/editorTreino.alterarGrupo`). Uma FS que vira WS fica igual à WS que o "+ WS" cria.
- `dominio/agrupamento.agrupar` junta séries iguais e seguidas. A chave não olha descanso, valor do RIR nem percentuais, então a linha sumia e a WS "tomava o lugar" da FS.
- O bloco aberto passava a ser o grupo juntado: a troca de volta, o descanso e o "Remover série N" valiam também para as séries do vizinho (as WS viravam FS ou sumiam).
- "Sair sem salvar e entrar de novo" era o contorno: o descarte sempre esteve certo, porque o editor busca o rascunho de novo ao montar e o layout `Slot` desmonta a tela.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Correção da causa | Bloco aberto congelado (`dominio/blocoAberto`). Enquanto o bloco está aberto, a edição vale só para as séries que estavam nele (mais as cópias do "Séries [− N +]"), e ele não junta com o vizinho. Ao fechar ou abrir outro bloco, volta o `agrupar` ("séries iguais e seguidas formam um grupo" segue valendo fechado). | Coordenador (opção (a) da investigação); **a confirmar com o Gustavo** |
| D2 | Desfazer | `dominio/historicoDoEditor`: pilha de 50 conteúdos, só em memória. Digitação seguida no mesmo campo (até 1 s) vira uma entrada. Alteração nova apaga o refazer. Nomes pela diferença (`dominio/rotuloDaMudanca`): "Tipo da série trocado", "Série adicionada", "Exercício movido"... Receita, remoção e troca passam o nome delas. | Coordenador |
| D3 | Onde fica o desfazer | "Desfazer: <rótulo>" (e o "Refazer" em ícone depois de desfazer) ao lado do selo "Alterações não salvas", no treino do aluno, na semana e no dia de treino e na receita de séries. Na web, Ctrl/Cmd+Z, Ctrl+Shift+Z e Ctrl+Y fora de campo de texto. A dieta e a mobilidade seguem com a faixa delas (`BarraDesfazer`). | Coordenador |
| D4 | Pergunta da saída | Painel da guarda com o mesmo título ("Sair sem salvar?") e três opções: "Salvar e sair" (primário), "Sair sem salvar" (perigo) e "Continuar editando". "Salvar e sair" só aparece quando a tela pendente sabe salvar (editor de plano e modelos); as outras telas seguem com duas opções. Se o salvar falha, o painel fica aberto e o texto diz o que fazer. | Coordenador |
| D5 | Selo "não salvo" | Desfazer até o que o servidor tem tira o "Alterações não salvas" (o estado guarda o último conteúdo salvo). | Executor (consequência da D2) |
| D6 | PDF, "Salvar como semana", Validar e Publicar | Continuam salvando antes, pelo mesmo `editor.salvar()`. Com isso o selo passa a "Salvo às HH:MM" e o conteúdo salvo vira a nova base do "não salvo". Nada mais mudou neles. | Coordenador |

## Passos
- [x] 1. Investigação e reprodução (e2e `app/e2e/serie-que-some-01-12.spec.ts`, jest `app/src/dominio/serieQueSome.reproducao.test.ts`) — commit: 2c241ad2
- [x] 2. Bloco aberto congelado (`dominio/blocoAberto.ts`, `treinador/treino/EditorSeries.tsx`) — commit: — (sem commit; jest `blocoAberto.test.ts`, `serieQueSome.reproducao.test.ts` e `EditorSeries.chave.test.tsx` invertido, verdes em 01/12)
- [x] 3. Histórico do editor (`dominio/historicoDoEditor.ts`, `dominio/rotuloDaMudanca.ts`, `dominio/atalhosDeDesfazer.ts`, `ui/useAtalhosDeDesfazer.ts`, `treinador/plano/usePlanoEditor.ts`, `treinador/plano/BotaoDesfazer.tsx`, barras e `EditorModelo`) — commit: — (sem commit; botão e atalhos no treino do aluno, na semana, no dia de treino e na receita de séries; metodologia e pacote não mostram)
- [x] 4. Pergunta da saída com três opções (`ui/guarda.ts`, `ui/GuardaDeSaida.tsx`, `ui/PainelConfirmacao.tsx` com a prop opcional `acaoPrincipal`) — commit: — (sem commit; jest `guarda.test.ts`)
- [x] 5. Testes: jest (30 suítes e 402 testes de treino, plano, planejamento e regras novas; mais 11 suítes dos consumidores da guarda e do painel), e2e `serie-que-some-01-12.spec.ts` 10/10 numa execução (porta 8319) e capturas de 1366 claro/escuro em `C:\Users\gusta\Documents\capturas\serie-que-some-01-12\depois\`. As de 390 falharam por um passo do próprio spec (exercício fechado no celular); o spec foi corrigido e não rodou de novo — commit: —
- [ ] 6. Revisão independente da causa raiz — —

## Fora do escopo
- AGENTS.md (texto sugerido no relatório da frente, para o coordenador).
- Desfazer de título, datas e nome do modelo (o histórico cobre o conteúdo).
- Desfazer na dieta e na mobilidade pelo histórico novo: o histórico já registra, mas o botão só aparece no treino.

## O que ficou para trás
- Confirmar a D1 com o Gustavo.
