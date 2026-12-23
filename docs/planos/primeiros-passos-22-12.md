# Primeiros passos do Início do treinador

Situação: Em andamento · Onde: branch `primeiros-passos-22-12` · Atualizado: 22/12/2026

## Objetivo
Quem abre a consultoria vê, no Início, o que falta para atender o primeiro aluno e, à parte, o que dá para aproveitar depois.
O que já foi feito aparece feito sozinho, para a equipe toda.

## Como era (antes de 22/12)
| # | Passo | Feito quando | Quem via |
| --- | --- | --- | --- |
| 1 | Marca e logo | havia logo | administrador |
| 2 | Conferir a metodologia | "Já conferi", só no aparelho | `MODELO_ALTERAR` |
| 3 | Conferir os modelos de treino | "Já conferi", só no aparelho | `MODELO_ALTERAR` |
| 4 | Cadastrar o primeiro aluno | havia aluno | `ALUNO_ALTERAR` e `PAINEL_VER` |
| 5 | Um aluno já tem acesso ao app | algum aluno ativo com acesso | `ALUNO_CONVITE` e `PAINEL_VER` |
| 6 | Ligar o link de inscrição (opcional) | link aberto ou "Agora não" | `INSCRICAO_ALTERAR` |

No rodapé, o atalho "Trazer meus alunos e planos" (`ALUNO_ALTERAR`), hoje o passo 2.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| P1 | Dois grupos, só "Para começar" conta | Seis passos e o resto em "Aproveite mais" | Gustavo |
| P2 | Feito vale para a consultoria, dispensar vale para a pessoa | `GET /primeiros-passos` e a tabela `primeiros_passos_marca` | Gustavo |
| P3 | Link de inscrição, que não cabia em nenhum grupo | Opcional em "Aproveite mais" | Execução, a confirmar |
| P4 | Passo sem dado próprio | Abrir a tela dele já marca; "Já conferi" marca sem abrir | Execução, a confirmar |
| P5 | "Deixar com a sua cara" | Logo ou cor diferente da de fábrica (não existe foto do treinador; o nome vem do cadastro) | Execução, a confirmar |
| P6 | Acesso liberado só pelo e-mail do cadastro | Não conta como "mandado"; convite gerado ou aluno que entrou, sim | Execução, a confirmar |

## Passos
- [x] 1. API: fatos, marcas e V210 (número provisório) — commit/run: —
- [x] 2. Passos num arquivo só, com teste de rota — commit/run: —
- [x] 3. Bloco novo no Início, `?ver=aluno` e Ajuda — commit/run: —
- [x] 4. `e2e/primeiros-passos.spec.ts` (360 a 3440) — commit/run: —
- [ ] 5. Renumerar a V210 no merge e publicar — commit/run: —

## Fora do escopo
- Avisar recurso novo: fica em Novidades.
- PDFs dos guias: não regenerados.

## O que ficou para trás
- Nada.
