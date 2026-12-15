# Assinatura e faturas em página única (14/12)

Situação: Concluída em 15/12/2026 (sem push) · Onde: branch `front/assinatura-pagina-unica` · Atualizado: 15/12/2026

## Objetivo
"Assinatura e faturas" (Configurações › Consultoria e `/treinador/minha-conta`) deixa de ter três abas quase vazias com o
"Consumo do plano" repetido em todas: vira uma página só, em duas linhas de colunas 2/3 + 1/3. Nenhum dado, regra, valor
ou permissão muda (continua só com `CONTA_LER`).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Página única | Linha 1: Sua assinatura (2/3) + Consumo do plano (1/3, uma vez só). Linha 2: Faturas em tabela (2/3) + Cadastro (1/3). Colunas da mesma linha com a mesma altura; abaixo de 840 px de área, tudo empilha nessa ordem | Gustavo (pedido de 14/12) |
| D2 | Endereços antigos | `?aba=cadastro|assinatura|faturas` (rota inteira e dentro de Configurações) saem do endereço (`replace`) e a página rola até a seção | Gustavo |
| D3 | Cor da barra de uso | Pelo `estado` da API (`EstadoDoConsumo`: ATENCAO a partir de 80%): DISPONIVEL verde, ATENCAO âmbar, ATINGIDO e EXCEDIDO vermelho (antes o ATINGIDO era âmbar). Sem limite: número e selo "Sem limite", sem barra | Gustavo (faixas) / sessão (fonte da regra) |
| D4 | Próximo vencimento | O dado não existe na API (`contratacao` não tem): não aparece. Derivar das faturas seria regra nova | Sessão (pedido: "se o dado existir") |
| D5 | "Instância" | Vira "Consultoria: <nomeInstancia>" | Gustavo |
| D6 | "Falar com o suporte" | O mesmo destino de Meus dados (`ui/abrirEmailDoSuporte`, e-mail fixo de `CONTATO_DO_SUPORTE`); sem contato, o botão some | Gustavo / sessão |
| D7 | Números | Fonte do app com algarismos tabulares (`fontVariant: tabular-nums`), nunca a mono do `numerico` | Gustavo |
| D8 | Split (Asaas) | O bloco do abatimento pelo Split continua, dentro do cartão Faturas, acima da tabela | Sessão (nada some) |
| D9 | Faturas | Mais recente em cima (vencimento decrescente), ordenadas no app | Gustavo |

## Passos
- [x] 1. Regras puras (`dominio/minhaConta.ts`): tom da barra de uso, valor com a periodicidade, nome do contato, ordem das faturas, aba antiga → seção — commit: `34429184`
- [x] 2. Tela (`TelaMinhaConta`, `PartesDaConta`) em página única — commit: `34429184`
- [x] 3. e2e novo `assinatura-e-faturas.spec.ts` e ajuste das specs que abriam as abas (guarda "sem faixa vazia" com uma entrada só) — commit: `34429184`

## Fora do escopo
- Baixar fatura (PDF): não existe na API.

## Verificações (15/12)
- typecheck e eslint dos arquivos tocados: sem erro. Jest `dominio/minhaConta` e `ajuda`: 71 testes verdes.
- e2e (export `--clear` em `dist-e2e-4391`): `assinatura-e-faturas` 8/8; `minha-conta-asaas` 8/8 (claro, escuro e areia, 390 e 1280); `sem-faixa-vazia` da rota e do item de Configurações nas cinco resoluções 10/10 mais as duas checagens das listas; `configuracoes` e `ajuda-do-cabecalho` 156/157, a falha foi `ajuda-do-cabecalho` › 390 › `/treinador/configuracoes/marca` (fora desta frente), que passou 2 de 2 sozinha: intermitente.

## Merge com a main (15/12)
- O `eb945435` (assinatura pelo app e teste encerrado) mexeu na mesma tela com abas. Na página única: "Escolha um plano"
  (`CartaoAssinar`) fica em Sua assinatura, logo abaixo do cartão da contratação; sem contratação (404) as seções Faturas e
  Cadastro dizem "Conta ainda não disponível" e o Consumo diz que aparece depois de assinar; com o teste encerrado o voltar leva
  à tela de bloqueio, que agora abre `/treinador/minha-conta` (sem `?aba=`).
- Depois do merge: typecheck e lint sem erro; jest `minhaConta`, `assinatura`, `testeEncerrado` (51); e2e `assinatura-e-faturas`,
  `minha-conta-asaas` e `assinatura-teste-encerrado` 28/30 e o guarda desta rota 12/12. As 2 falhas são de
  `assinatura-teste-encerrado` › "erros da assinatura e a chave de idempotência" (390 e 1280): a `main` mudou a regra no `fd85a598`
  (5xx guarda a chave) sem atualizar a linha 230 da spec; não é desta frente e ficou como estava.
- `tela-larga-equipe-ajuda-ajustes` › "o espaço extra vira colunas" falha em 1920/2560/3440 em Aparência e Ajuda (fora desta
  frente); a parte do WhatsApp, cujo índice esta frente corrigiu, passa.

## O que ficou para trás
- Guia do treinador em PDF não regenerado: o texto da Ajuda trocou "na aba Faturas" por "na seção Faturas" (`ajuda/conteudo.ts`); falta `node scripts/guias/gerar.mjs` no lote (outras sessões regeneram o mesmo PDF hoje).
- Baixar fatura: não existe na API.
- Próximo vencimento: não existe na API (D4).
