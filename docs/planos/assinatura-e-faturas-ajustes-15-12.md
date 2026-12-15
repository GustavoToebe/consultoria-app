# Assinatura e faturas: ajustes de 15/12

Situação: Em andamento · Onde: branch `front/assinatura-ajustes-15-12` · Atualizado: 15/12/2026

## Objetivo
Acabamento da página única de [assinatura-e-faturas-pagina-unica-14-12.md](assinatura-e-faturas-pagina-unica-14-12.md):
Consumo em mini cartões sem vazio, Cadastro com subtítulos de bloco e contatos na linha de contato com "Copiar". Nenhum dado,
regra, valor ou permissão muda; documento e contatos nunca vão a log.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Consumo | Cada limite é um `ui/CartaoDeIndicador` (`lugar="cartao"`) numa `ui/GradeDeIndicadores` de célula mínima 130 (dois lado a lado na coluna de 1/3); com limite, a barra de uso e "160 de 200" sob o número; sem limite, o selo neutro "Sem limite" sob o número | Gustavo / Coordenação (peças) |
| D2 | Altura do Consumo | O cartão tem a altura do conteúdo, com "Atualizado em" logo abaixo dos mini cartões; a diferença para a coluna vizinha fica no fim da coluna. Faturas e Cadastro seguem com a mesma altura | Gustavo |
| D3 | `ui/CartaoDeIndicador` | Duas props opcionais, sem mudar o resto: `abaixo` (peça sob o número) e `tabular` (número na fonte do app com algarismos tabulares, não a mono) | Sessão, avisada à Coordenação |
| D4 | Cadastro | "Consultoria", "Contatos" (e "Adicionais" e o título do Split, pela mesma regra) como título de bloco (`variante="bloco"`, h3); cada contato com o nome e o selo "Principal" e as linhas E-mail e Telefone (`LinhaDeDado` com o "Copiar", como na ficha); "Falar com o suporte" à direita no rodapé | Gustavo |

## Passos
- [ ] 1. `CartaoDeIndicador` (`abaixo`, `tabular`) e Consumo em mini cartões — commit: —
- [ ] 2. Cadastro: subtítulos, linha de contato com copiar, suporte à direita — commit: —
- [ ] 3. e2e (`assinatura-e-faturas`) e guarda "sem faixa vazia" depois do hotfix das colunas da Coordenação — commit: —

## Fora do escopo
- O mecanismo comum de colunas (`ui/Alvenaria`, `dominio/colunasMedidas`, `CartoesDoFormulario`) e as verificações novas da guarda: hotfix da Coordenação.

## O que ficou para trás
- (preencher na entrega)
