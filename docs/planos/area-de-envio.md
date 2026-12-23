# Área de enviar arquivo: um componente só

Situação: Em andamento · Onde: branch `area-de-envio-23-12` · Atualizado: 23/12/2026

## Objetivo
Toda tela que envia arquivo ou foto usa a mesma área do "Trazer treino pronto" (`ui/AreaDeEnvio`): mesma altura, mesmo botão, a
área inteira clicável, soltar em cima, teclado, e o erro de formato ou tamanho dentro dela, com o nome do arquivo.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Peça | `ui/AreaDeEnvio`: ícone, o que se envia, texto do botão, formatos, limite, um ou vários | Gustavo, 23/12 |
| 2 | Arquivo em cima | Borda e fundo suave na cor de ação e "Solte aqui" | Gustavo, 23/12 |
| 3 | Celular (app, ou web abaixo de 768 px) | Sem "Arraste": "Escolha as fotos" ou "Escolha o arquivo" | Gustavo, 23/12 |
| 4 | Fotos antigas | Área primeiro, lista de 4 ícones embaixo; com fotos, grade com "Adicionar mais" no último quadro; motivo do rodapé à esquerda, na linha dos botões | Gustavo, 23/12 |
| 5 | Limite das fotos antigas | "até 1 MB cada (o app reduz)": 1 MB é o teto do que sobe, depois de reduzida; o original pode ser maior | `executor-front`, a confirmar |
| 6 | Foto de perfil e campo pequeno de formulário | Ficam como estão | Gustavo, 23/12 |
| 7 | Formatos, limites, HEIC, tarja e EXIF | Não mudam | Gustavo, 23/12 |

## Passos
- [x] 1. `ui/AreaDeEnvio` e a troca no "Trazer pronto" e na importação assistida — commit/run: — (feito no código, sem commit em 23/12)
- [x] 2. "Adicionar fotos antigas" — commit/run: — (feito no código, sem commit em 23/12)
- [x] 3. Exame, planilha, PDF do contrato e logo — commit/run: — (feito no código, sem commit em 23/12)
- [x] 4. Testes (jest, e2e com guarda de 360 a 3440) e documentos — commit/run: — (feito no código, sem commit em 23/12)

## Telas que enviam arquivo ou foto

| Tela | Situação | Motivo |
| --- | --- | --- |
| Trazer pronto (treino, dieta, mobilidade) | Trocada | A área saiu daqui; o erro passou para dentro dela |
| Importação assistida | Trocada | Mesma casca (`AreaDeSoltarArquivos`), com "Colar texto" e a galeria do celular |
| Adicionar fotos antigas | Trocada | Item 2 do pedido |
| Exame: laudo (aluno e treinador) | Trocada | Tinha área própria; no app, Galeria e Câmera ficam ao lado do botão |
| Nova importação (alunos, pesos, biblioteca, cobranças) | Trocada | Tinha área própria (`ZonaDeArquivo`); com o arquivo bom, o cartão dele |
| Planilha completa | Trocada | A mesma `ZonaDeArquivo`, com 240 px |
| Gerar contrato › PDF próprio | Trocada | Botão "Escolher PDF" solto; agora aceita soltar |
| Marca › Logo, sem logo | Trocada | Botão solto; com logo, seguem a prévia, Trocar e Remover |
| Foto de perfil (aluno e treinador) | Mantida | Pedido: fica como está |
| Foto do item da Vitrine | Mantida | Quadro 1:1 pequeno dentro do formulário, que vira a própria prévia |
| Imagem do exercício | Mantida | Quadro 16:9 do formulário, alinhado com o do vídeo (decisão de 11/12) |
| Fotos da atualização e da anamnese | Mantida | Pergunta do questionário, com lugares guiados por posição e ajuste |
| Imagem de pergunta do questionário, capa de vídeo e de aulão, avatar do agente | Mantida | Campo pequeno dentro de formulário |
| Foto na publicação do mural | Mantida | Ação da barra do texto, não área de envio |
| Salvar treino (fotos e vídeo do aluno) e foto do cartão do treino concluído | Mantida | Bloco de mídia com câmera, galeria e corte de vídeo próprios |
| Importar texto do contrato (modelo) | Mantida | Lista de origens (Word, PDF, colar), não é área nem botão solto |

## Encontro com o PR #506 (lote 5)
Ele mexe em `AreaDeSoltarArquivos`, `PassoOrigem` e `FolhaTrazerPronto`. No conflito: ficar com o fluxo do lote 5 e nele usar `umSo={{ formatos, limite }}` e
`erros`, sem fazer a área crescer (`flexGrow`), senão ela deixa de ter a altura da das fotos antigas (o teste-guarda acusa).

## Evidências (23/12, estado local sem commit, base 732de6334)
- `typecheck` e `lint` sem erro; jest inteiro verde (20.416). E2E das áreas tocadas: 667 passaram, 41 pulados; "sem faixa vazia" de Importação e Marca: 50 passaram.
- `e2e/area-de-envio.spec.ts`: clique, teclado e soltar; formato, tamanho e quantidade; a mesma área em "Trazer treino pronto" e "Adicionar fotos antigas" em 360, 390, 430, 1280, 1366, 1920, 2560 e 3440.
- Não conferido: aparelho (Android e iOS) e o HEIC de um iPhone de verdade.
