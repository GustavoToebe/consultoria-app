# Contratos: organizar as telas (A) e o editor de modelo em três colunas (B)

Situação: Em andamento · Onde: branch `front/contratos-organizar` · Atualizado: 14/12/2026

## Objetivo
Organizar as três telas de Contratos (ficha do aluno › Contratos, Contratos enviados e Modelos e regras) e o editor
"Novo/Editar modelo de contrato" no mesmo arranjo do "Editar layout". Nenhuma regra muda: gerar, assinar, cancelar, prazo,
trava, tags, limite, importação, modelos prontos e o texto jurídico dos modelos continuam iguais. O documento tem dado
pessoal: nada dele vai a log.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Peça única do documento | `contratos/VisualizadorDeDocumento` (testID `visualizador-do-contrato`): barra "Documento · N páginas" (só "Documento" quando o número de páginas não é conhecido, no texto do modelo), zoom e "Baixar PDF"; dentro, as páginas do PDF ou a folha branca do texto. Usada na ficha e na prévia do editor | Sessão, pedido A/B |
| D2 | "Baixar PDF" num lugar só | Na barra do visualizador. Só existe quando há PDF: contrato de origem PDF (o arquivo) ou contrato assinado (o comprovante). Pendente de modelo não tem PDF | Sessão |
| D3 | Linha do tempo | Só eventos que já existem: Gerado (data, hora e quem), Assinado (data, hora e o nome digitado) ou Cancelado (data e hora; a API não diz quem cancelou). Pendente mostra "Aguardando assinatura" com o prazo | Sessão |
| D4 | Contagens do filtro | Segunda leitura sem `situacao` (mesma busca) e contagem no app; a lista filtrada segue indo ao servidor | Sessão |
| D5 | Tag desconhecida no editor de modelo | Destaque âmbar só como aviso enquanto digita; o salvar continua recebendo o 422 da API (`ContratoModeloService`), porque a regra não muda | Sessão (avisado à Coordenação) |
| D6 | Três colunas | Extraídas do `EditorDeLayout` para `ui/editor/TresColunasDoDocumento` e usadas pelos dois editores | Sessão, pedido B |

## Passos
- [x] 1. (A) Ficha › Contratos: lista em cartões, cabeçalho do detalhe, linha do tempo, visualizador na largura toda — commit: 875a277c, 7b6f4e34 e o ajuste da guarda
- [x] 2. (A) Contratos enviados em tabela, filtro com contagens, clique abre o contrato na ficha — commit: 875a277c, 7b6f4e34 e o ajuste da guarda
- [x] 3. (A) Modelos e regras: pontos de partida em cartões, "+ Novo modelo" com menu, prazo na altura do cartão — commit: 875a277c, 7b6f4e34 e o ajuste da guarda
- [x] 4. (A) e2e da área e guarda "sem faixa vazia"; PR, merge e deploy — PR: #304 (merge 36e61a3f), no ar pelo run 49486920690
- [x] 5. (B) Editor de modelo em três colunas, cabeçalho padrão, identificação numa linha — PR: #312 (merge 2bc4202a)
- [x] 6. (B) e2e da área e guarda; PR, merge e deploy — PR: #312, no ar pelo run 49494001051

## Decisões do Gustavo (15/12), passo 7
- [x] 7. (API + app) Tag desconhecida: o modelo salva com o aviso âmbar e volta com `tagsDesconhecidas`; gerar é 422 `CONTRATO_MODELO_COM_TAG_DESCONHECIDA` com as tags em `fieldErrors` e a folha de gerar mostra o modelo desabilitado com a lista. "Cancelado em" na lista geral (`canceladoEm`) e "Usado em N contratos" nos modelos (`usadoEm`). Contrato do responsável segue exigindo `FINANCEIRO_LER`; sem ela, a folha de gerar do aluno menor explica com o texto do Gustavo e não gera. Peça das três colunas renomeada para `ui/editor/TresColunasDoDocumento` (já existe `treinador/plano/ColunasDoEditor`). — PR: #325 (merge bc49a4e1), no ar pelo run 49509951271. O mvn local não rodou os testes de integração (Postgres do Testcontainers não subiu a tempo); o `testar-api` da CI (verify completo) passou.

## Ajustes da tabela "Contratos enviados" (Gustavo, 15/12), passo 8
- [ ] 8. (app) A célula de ação faz parte da linha (mesmo fundo no hover, no foco e na seleção: `ui/Tabela` passa o realce para a linha inteira quando há `inicio`/`fim`, aditivo); "Abrir na ficha ↗" (sem dica por ora: a `dica` do `ui/IconeBotao` fica com o lote das dicas da Coordenação; o nome acessível diz o que o botão faz) e ⋯ com "Abrir contrato na ficha" e "Abrir ficha do aluno"; nome do aluno como texto principal (peso médio, cor do texto); "Prazo: dd/mm" nos pendentes (vermelho com ícone se vencido) e "Sem prazo" suave sem prazo; prazo e assinado/cancelado em "dd/mm" no ano corrente e "dd/mm/aa" em outro, ano de Brasília (`dominio/datasRelativas.diaCurtoEmBrasilia`); datas na Geist com algarismos tabulares. A Tabela não rola na horizontal (abaixo da largura mínima vira cartões): sem coluna fixa nem sombra. As ações do contrato (cancelar, prorrogar, link, comprovante) seguem no detalhe da ficha, que tem a versão. — commit: —

## Fora do escopo
- "Lembrar aluno" e o evento "visualizado pelo aluno": não existem; ficam para uma conversa separada (Gustavo, 15/12).
- Ações no "…" da lista geral: a lista não tem ação própria além de abrir a ficha.

## O que ficou para trás
- Itens de "Fora do escopo" (dependem de API nova).
- (B) `EditorModeloDeContrato.test.tsx`: os dois casos de "abas Editar | Prévia" no estreito viraram "empilhado com o Inserir tag", porque o pedido B trocou essa regra; os de guarda de saída e de importar não mudaram.
- (B) `layouts-e-contratos.spec.ts`: no estreito a tag entra pelo "Inserir tag" da barra e a conferência "tag crua não aparece" ficou dentro da prévia (a coluna de tags mostra o código de propósito); `contratos.spec.ts`: o "Voltar" é o da barra (a seta do cabeçalho tem o mesmo nome, como no Editar layout).
- (B) Guarda: "Contratos · Editar modelo" aceita a faixa interna só em 3440×1440 com o mesmo motivo do Editar layout (`EDITOR_NA_ALTURA`: o vazio é o interior do campo de texto na altura da coluna).
- Asserções de `contratos.spec.ts` que mediam "sem vazio no fim do cartão" com o prazo ao lado viraram "mesma altura" (`mesmaAltura`): o pedido (A) passou a esticar o cartão do prazo até a altura do cartão dos modelos.
