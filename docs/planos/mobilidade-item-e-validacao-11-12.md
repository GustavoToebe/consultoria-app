# Mobilidade: item aberto na largura toda e validação igual à do treino (11/12)

Situação: Pronto para commit (A e B) · Onde: branch `front/mobilidade-item-e-validacao` (base `origin/main` 7642b3b0, sem commit) · Atualizado: 11/12/2026

## Objetivo
Pedido do Gustavo de 11/12, fim da tarde, em duas partes. **A:** o item aberto do editor de mobilidade (aluno e modelo) sem a
"Prévia para o aluno" embutida, com os campos em grade na largura toda do item e o rodapé encostado à direita, e o teste-guarda
"sem faixa vazia" medindo o item aberto. **B:** a validação da mobilidade igual à do treino e da dieta: o botão de estado ao lado
de "Publicar" no aluno, "Sem pendências / N pendências" de verdade no modelo, só as seis regras pedidas, com os mesmos
componentes compartilhados.

## Pedido (resumo fiel)
- A1. Tirar a prévia de dentro do item, só na mobilidade; listar onde ela existe no treino e na dieta (sem remover).
- A2. Grade: Nome | Prescrição; Vídeo | miniatura (pequena, clicável; sem link, o campo na linha toda); Observação na linha
  toda com o "0/300" embaixo à direita; rótulos à esquerda na mesma coluna; rodapé na largura toda com "Excluir item" e
  "Fechar edição" à direita; estreito, um campo por linha.
- A3. Item aberto no teste-guarda "sem-faixa-vazia" (acrescentar, não afrouxar). A4. Temas claro, escuro e areia, por token.
- B1. Conferir a validação de hoje (o "Sem pendências" do modelo era fixo?). B2. Aluno: o botão de estado do treino; o clique
  abre a lista e cada problema leva ao campo; publicar segue a regra do treino. B3. Modelo: "Sem pendências / N pendências" de
  verdade. B4. Só as seis regras. B5. Mesmos componentes, nada de cópia.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde a "Como o aluno vê" mora | Coluna ao vivo só com a linha a partir de 2300 px (3440, 2560 com o menu recolhido); abaixo disso é o painel "Ver como o aluno vê" do Resumo, com o mesmo título e conteúdo. Nenhuma coluna nova em 1920. | Gustavo (pedido) + executor-front (registro) |
| 2 | Grade do item | Duas metades lado a lado quando cada uma cabe rótulo (124 × texto) + 16 + campo de 240 (`itemAbertoEmGrade`, 784 + 27 de folga); senão um campo por linha. Em 1920 (menu aberto, Resumo na 3ª coluna, lista ~920) fica em grade; em 1366/1280 sem a 3ª coluna, um por linha. | executor-front |
| 3 | Rótulo ao lado na metade da grade | `LinhaDoFormulario` ganhou `lado` (opcional): quem monta já mediu e o rótulo não sobe abaixo de 520. Sem a prop, nada muda nas outras telas. | executor-front |
| 4 | Abrir o vídeo | A miniatura é o botão "Abrir vídeo do item N (nova aba)"; o "Abrir" da linha compacta saiu (seria a mesma ação duas vezes, lado a lado). A linha compacta fica com "Vídeo adicionado" e "Trocar". A miniatura aparece sempre que o link é válido, também com o campo em foco. | executor-front |
| 5 | Erro e aviso | Pelo `ValidadorMobilidade` da API, que decide o publicar como no treino: erro = seção sem item, item sem nome, link inválido, observação > 300; aviso = seção sem nome (a API avisa). Prescrição a API não confere: aqui só avisa, como os "pontos para revisar" do treino. Fazer a prescrição bloquear exigiria mudar a API (fora do escopo). | executor-front, pela API existente |
| 6 | Texto do botão | `resumoDasPendencias` do treino (agora genérico no tipo do ponto): aluno "Pronto para publicar" / "N problemas para publicar" / "N pontos para revisar"; modelo "Sem pendências" / "N pendências". | executor-front |
| 7 | Lista de problemas | Aluno: o `ProblemasDoPlano` do treino e da dieta, com o resultado do servidor do conteúdo de agora junto com o local (como o `EditorDeTreino`); editou, volta ao local. Modelo: sem `usePlanoEditor`, o `ProblemasDoPlano` não monta lá (e `TopoPlano` é de outra frente); a lista do modelo é a das pendências do Resumo, que já está sempre à vista. | executor-front |
| 8 | Navegação ao campo | Pelo `irPara` de `SecoesDeMobilidade` (escolhe a seção e abre a linha, o mesmo mecanismo da pendência) e depois o foco pelo nome acessível do campo (`irAoCampoDaMobilidade`); seção sem item vai ao "Novo item". A pendência do Resumo também passou a focar o campo. No celular nativo, só a rolagem (como no treino). | executor-front |
| 9 | Onde da lista | `dominio/caminhos.localizar` passou a dizer a seção da mobilidade pelo título ("Alongamento › item 2"); antes lia "item 1". | executor-front |

## Regras que ficaram (B4)
1. Seção sem nome — aviso ("Seção sem título.", a frase da API).
2. Seção sem nenhum item — erro.
3. Item sem nome — erro.
4. Item sem prescrição — aviso (o aluno vê "—"; a API não confere).
5. Link de vídeo preenchido e inválido (fora do YouTube https ou formato que não abre, `dominio/video.videoValido`) — erro.
6. Observação acima de 300 (depois de aparar) — erro.
Nenhuma regra nova. O que já existia: o modelo **conferia de verdade** 4 das 6 (sem nome, sem prescrição, link, seção sem item)
pelo `resumoDaMobilidade`; faltavam seção sem nome e observação longa. O botão do aluno dizia "N pendências" e não abria lista.
O salvar do modelo (`mobilidadeValida`) não mudou.

## Prévia embutida no treino e na dieta (A1: só listada, nada removido)
- Dieta: não existe mais dentro da opção (D7 de 01/12; `AlimentosDaOpcao.test.tsx` confere a ausência).
- Treino, série aberta: não existe mais (D7 de 01/12; `EditorSeries.previa.test.tsx`).
- Treino, cardio: a linha "Para o aluno: …" (`EditorDoGrupoDeSeries.ParaOAluno`, `role=group` "Prévia para o aluno") no
  grupo de cardio (`EditorDoGrupoDeSeries.tsx`, `ParaOAlunoDoCardio`) e no bloco de cardio (`BlocoDeCardio.tsx`). É uma linha de
  texto, não o cartão do aluno.
- Ficaram sem uso com a saída da prévia da mobilidade: `treino/BotaoDaPreviaDaSerie.tsx`, `dominio/lugarDaPrevia.ts` e a
  preferência "Prévia do aluno no editor de séries" de Ajustes (`ui/PreferenciasDoApp.tsx`), que agora não muda nada. Não
  removidos (ajuste de preferência é decisão do Gustavo).

## Passos
- [x] A. Item aberto em grade, sem a prévia; teste-guarda com o item aberto (plano do aluno com vídeo e modelo) — commit: —
- [x] B. Regras em `dominio/resumoDaMobilidade.ts`, botão e lista no aluno, botão no modelo, foco no campo — commit: —

## Evidência
11/12, local sem commit: tsc e eslint dos arquivos tocados limpos; jest 12 suítes (201 testes) verdes; e2e `editor-mobilidade` +
`mobilidade-validacao-11-12` 62/62 na build final (rodada inteira depois da correção da remontagem do campo de vídeo
em 1920 e do seletor do "Publicado v1" no teste); `mobilidade-aluno`, `mobilidade-largura-editor-01-12`,
`colar-mobilidade-de-texto`, `permissoes-da-equipe-01-12` 37/37 (1 timeout por carga, verde ao repetir); `sem-faixa-vazia` da
mobilidade 35/35 (item aberto, plano e modelo, nas 5 resoluções). Capturas conferidas em 390, 1366, 1920 e 3440, claro, escuro e
areia, com o item aberto e com a lista de problemas aberta. Validade: base 7642b3b0 com as mudanças locais desta branch; refazer
se `TopoPlano`, `SecoesDeMobilidade` ou o padrão de linha aberta mudarem (frentes paralelas de 11/12).

## Fora do escopo
- Mudar a API (prescrição como erro, frases).
- Remover a preferência "Prévia do aluno no editor de séries" e as peças sem uso (acima).

## O que ficou para trás
- A preferência de Ajustes sem efeito e as duas peças sem uso (acima): decidir se saem.
