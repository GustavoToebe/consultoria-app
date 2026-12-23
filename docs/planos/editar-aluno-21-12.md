# Editar aluno: ajustes do formulário

Situação: Em andamento · Onde: branch `editar-aluno-21-12` · Atualizado: 22/12/2026

## Objetivo
O formulário de editar (e cadastrar) aluno com rótulos alinhados, um jeito só de salvar e sem o vazio da direita.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Tags e questionário | Entram no Salvar/Cancelar; "Salva na hora" sai | Gustavo (21/12) |
| 2 | Ordem ao gravar | Dados, questionário, tags (rotas que já existem, sem mudança na API); falha parcial é dita e a edição continua aberta | Execução |
| 3 | Data de nascimento | "Não aparece para outros alunos." (conferido na API); a consequência para o perfil da comunidade vai no ⓘ | Execução |
| 4 | Redes sociais | Faixa embaixo das duas colunas, todas as redes à mostra, sem "Adicionar rede" nem lixeira | Gustavo (21/12) |
| 5 | Tela larga | 2560: duas colunas iguais; 3440: os quatro cartões lado a lado (720 px ou mais cada) | Execução |
| 6 | CEP | A busca que já existe preenche rua, bairro, cidade e UF; nada novo | Execução |
| 7 | Endereço no cartão de 520 a 679 px (1280 e 1366) | CEP · Rua / Número · Complemento / Bairro / Cidade · UF (`gradeMedia`, só neste formulário), para as duas colunas terminarem a menos de 120 px uma da outra | Execução (22/12) |
| 8 | Data do acompanhamento | A conta parte de hoje, que é o dia 1 (de propósito, a mesma da Nova pasta); mudou só o texto: "Plano começando hoje vai até dd/mm" | Gustavo (22/12) |
| 9 | Rótulo de campo | Nunca corta com "…": o "(opcional)" sai primeiro, depois quebra em duas linhas | Gustavo (22/12) |

## Passos
- [x] 1. Rótulo de campo numa linha só, com o selo que encolhe (`ui/RotuloDoCampo`) — commit/run: —
- [x] 2. Tags e questionário no Salvar (`gravarTags`, `MudancasDoAcompanhamento`) — commit/run: —
- [x] 3. Identificação, Acompanhamento, Objetivo e Redes no arranjo pedido — commit/run: —
- [x] 4. Testes, regras e Ajuda — commit/run: —
- [ ] 5. CI e publicação — commit/run: —
- [x] 6. Complemento do acompanhamento (22/12): "Atualização a cada", dias, atalhos e data numa linha, chips dentro do campo de tags, rótulo sem "…" — commit/run: —

## Fora do escopo
- "Adicionar rede" de Meus dados (aluno) e de Configurações › Contato: continuam como eram.

## O que ficou para trás
- Os PDFs dos guias da Ajuda não foram gerados de novo.
- `Escolha` com `distribuida` não ocupa a linha toda na web (o `w-fit` do grupo vence); só a Meta do peso foi acertada, com `distribuida="larguraToda"`.
