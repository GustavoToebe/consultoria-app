# Página pública do treinador

Situação: Em andamento · Onde: branch `pagina-do-treinador-pr2` (worktree próprio) · Atualizado: 01/01/2027

## Objetivo
Refazer a busca (`/profissionais`) e o perfil do profissional para quem chega pelo Instagram e pelo WhatsApp, no celular primeiro, e dar ao treinador a edição com prévia e a lista do que falta. Pedido do Gustavo de 28/12.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Divisão | PR 1: itens 1, 2, 4 e 5. PR 2: link com nome (item 3) | Gustavo |
| D2 | Ordem da busca | Não muda: alfabética pelo nome público, desempate pelo id | Gustavo (pediu para não mudar sem avisar) |
| D3 | Preço | Nome, período e valor como cadastrados, sem cálculo; some no app de celular; cartão sem preço na web diz "Consulte o valor" | Gustavo |
| D4 | "O que você recebe" | Até 5 linhas de 80 caracteres com ícone de lista fechada (lucide já instalado); vazio não aparece | Claude, a confirmar |
| D5 | Busca num campo | Cada palavra precisa aparecer em cidade, especialidade ou nome; palavra de 1 ou 2 letras é ignorada se houver maior | Claude, a confirmar |
| D6 | Fotos no 4G | `?largura=480|800|1200` nas fotos públicas, como no mural | Claude |
| D7 | Produtos e parceiros | Sem rota nova: os itens da loja pública (`codigoDaLoja`), pedidos depois da primeira parte | Claude |
| D8 | Produtos no começo | 4 e "Mostrar todos (N)": a página é do profissional, não da loja | Claude, a confirmar |
| D9 | Cartão da busca | Sem o nome da consultoria (o pedido lista foto, nome, selo, cidade, especialidade e preço) | Claude, a confirmar |
| D10 | Cor do botão | A cor da consultoria anda na direção do texto quando não dá 3:1 contra o fundo; a capa usa a cor exata | Claude |
| D11 | Prévia do editor | O que está no formulário, sem salvar; ao lado a partir de 880 px de área, em folha abaixo | Claude |
| D12 | De quem é o nome | Do membro (perfil profissional), único entre consultorias; nunca é liberado, nem ao excluir o perfil | Claude, a confirmar |
| D13 | Proteção contra se passar por outro | Reservados no servidor, "overtraining" e "suporte" em qualquer posição, hífen não faz nome novo, até 5 por pessoa. Nome de outra pessoa não é conferido: vale quem escolher primeiro, e disputa se resolve no suporte, no banco | Claude, a confirmar |
| D14 | Imagem da prévia | Logo da consultoria; sem ela, a foto; sem as duas, o ícone do app (o "Pronto quando" pede logo e nome; o pedido de 28/12 citava foto) | Claude, a confirmar |

## Passos
- [ ] 1. API, migrations V393 e V394 (números provisórios), tipos, rotas e regras puras do PR 1 — commit/run: —
- [ ] 2. Telas do PR 1 (perfil, busca, edição, cores) e e2e — prontas em 28/12, ainda sem commit; e2e `profissionais` (28), `reserva-online`, `loja-publica`, `vitrine-de-consultorias` e "Perfil profissional" do `sem-faixa-vazia` verdes no PC — commit/run: —
- [x] 3. PR 2, API, migration V625, tipos, rota `/t/<nome>`, regras, prévia (`deploy-local/Caddyfile`), testes, ajuda e novidade (01/01/2027) — commit/run: 0e3e80615
- [x] 4. PR 2, telas: escolher o endereço no editor do perfil, mostrar o link e baixar o QR (`escolherEndereco`, `enderecoDigitado`, `erroDoEndereco`, `svgDoQr`, `ui/CodigoQr`), e2e em 390 e 1280; conferir o texto da Ajuda contra os rótulos e gerar os PDFs — commit/run: 01/01/2027, e2e `profissionais`, `pagina-da-consultoria`, `vitrine-de-consultorias` e `entrar-como` (106) no PC
- [ ] 5. Produção: a mesma regra `@previa` no proxy, que fica fora deste repositório. Sem ela o link abre, mas a prévia segue a genérica — responsável: Gustavo ou quem publica o proxy

## Fora do escopo
- Depoimentos, notas e fotos de antes e depois (precisam de autorização do aluno).
- Link da landing para a busca: só quando o Gustavo pedir.

## O que ficou para trás
- Conferir num celular de verdade, dentro do Instagram (Android e iPhone): rolar com o botão fixo, enviar "Quero conversar" e abrir o WhatsApp. O e2e cobre só o Chromium do PC.
- O pacote único da web é o que mais pesa na primeira abertura no 4G; reduzir isso é do app inteiro, não desta página.
