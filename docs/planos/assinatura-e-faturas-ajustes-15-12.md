# Assinatura e faturas: ajustes de 15/12

Situação: Concluída (merge pelo PR desta branch) · Onde: branch `front/assinatura-ajustes-15-12` · Atualizado: 15/12/2026

## Objetivo
Acabamento da página única de [assinatura-e-faturas-pagina-unica-14-12.md](assinatura-e-faturas-pagina-unica-14-12.md):
Consumo em mini cartões sem vazio, Cadastro com subtítulos de bloco e contatos na linha de contato com "Copiar". Nenhum dado,
regra, valor ou permissão muda; documento e contatos nunca vão a log.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Consumo | Cada limite é um `ui/CartaoDeIndicador` (`lugar="cartao"`) numa `ui/GradeDeIndicadores` de célula mínima 130 (dois lado a lado na coluna de 1/3); com limite, a barra de uso e "160 de 200" sob o número; sem limite, o selo neutro "Sem limite" sob o número | Gustavo / Coordenação (peças) |
| D2 | Altura do Consumo | O cartão tem a altura do conteúdo, com "Atualizado em" logo abaixo dos mini cartões; a diferença para a coluna vizinha fica no fim da coluna | Gustavo |
| D5 | Disposição (15/12, depois da guarda) | Duas colunas independentes (regra 4.10 do #342, `data-colunas-livres`): Sua assinatura e Faturas (2/3), Consumo e Cadastro (1/3), vão fixo de 24, nenhum cartão estica; no estreito, uma coluna na ordem Assinatura, Consumo, Faturas e Cadastro. As linhas da rodada 1 deixavam 118 a 136 px no fim da coluna do Consumo (a guarda aceita 24) | Coordenação (opção c; aceite/exceção recusados como nos Planos comerciais) |
| D3 | `ui/CartaoDeIndicador` | Duas props opcionais, sem mudar o resto: `abaixo` (peça sob o número) e `tabular` (número na fonte do app com algarismos tabulares, não a mono) | Sessão, avisada à Coordenação |
| D4 | Cadastro | "Consultoria", "Contatos" (e "Adicionais" e o título do Split, pela mesma regra) como título de bloco (`variante="bloco"`, h3); cada contato com o nome e o selo "Principal" e as linhas E-mail e Telefone (`LinhaDeDado` com o "Copiar", como na ficha); "Falar com o suporte" à direita no rodapé | Gustavo |

## Passos
- [x] 1. `CartaoDeIndicador` (`abaixo`, `tabular`) e Consumo em mini cartões — commit: d44a2b172
- [x] 2. Cadastro: subtítulos, linha de contato com copiar, suporte à direita — commit: d44a2b172
- [ ] 3. Colunas independentes (D5); a rota entra no `layout-estavel` e na medida de área vazia interna da guarda; e2e e guarda — commit: 5824e7321

## Fora do escopo
- O mecanismo comum de colunas (`ui/Alvenaria`, `dominio/colunasMedidas`, `CartoesDoFormulario`) e as verificações novas da guarda: hotfix da Coordenação.

## Verificações (15/12, base `origin/main` com o #342)
- typecheck, lint dos arquivos tocados e jest (`GradeDeIndicadores`, `aparenciaDoIndicador`, `minhaConta`: 80) ✅
- e2e `--workers=2`: `assinatura-e-faturas` e `minha-conta-asaas` 17/17 ✅; guarda "Assinatura e faturas" (rota e Config, 5 resoluções, com a área vazia interna) e `layout-estavel` da rota 20/20 ✅
- Antes das colunas (mini cartões): `painel`, `financeiro-visao-geral-19-11`, `numeros`, `interessados-glossario` 111/111 ✅ (o `CartaoDeIndicador` não mudou depois)
- O teste de 390 lia as caixas antes de a grade do Consumo assentar com a máquina carregada; passou a esperar o layout (mesmas conferências)

## O que ficou para trás
- Nativo não conferido; guia PDF não regenerado (texto da Ajuda não mudou)

### Atendimento comercial pelo WhatsApp

Durante o teste, a assinatura aparece como Free, com valor zero e sem vencimento de cobrança. Faturas mostra apenas histórico quitado. A escolha apresenta o preço mensal dos três planos e abre o WhatsApp sem enviar mensagem. Os POSTs da própria conta que criam assinatura ou pagamento ficam atrás de `TREINOS_CONTA_CONTRATAR_E_PAGAR_NO_APP`, desligada por padrão. O pagamento dos alunos continua no fluxo existente.
Para retomar a contratação e o pagamento online, ligue a chave do servidor e gere outro app com `EXPO_PUBLIC_CONTA_CONTRATAR_E_PAGAR_NO_APP=true`. A chave do app também é desligada por padrão. Ao alternar em uma máquina de desenvolvimento, limpe o cache do Metro (por exemplo, `npx expo export --clear --platform web`).
