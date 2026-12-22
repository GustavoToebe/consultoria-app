# Divisão do AGENTS.md

Situação: Concluída · Onde: main · Atualizado: 21/12/2026

## Objetivo
O `AGENTS.md` da `main` tinha 733 KB (537 linhas) e entrava inteiro em toda sessão, worktree e subagente. Agora o núcleo
(16 KB, 111 linhas) vale sempre e o detalhe de cada módulo fica em `docs/regras/`, lido só quando a tarefa toca no módulo.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Enxugar o `AGENTS.md` | Sim, em 21/12/2026 | Gustavo |
| D2 | Texto movido sem resumir | 26 arquivos em `docs/regras/`; as regras que não podem ser quebradas ficam inteiras no núcleo | Claude |
| D3 | Três trechos de `fluxo-de-entrega.md` reescritos | Push: pronto e verde sobe sem pedir, avisando depois; como ler as instruções; minutos do Actions (repositório público) | Gustavo (push), Claude (os outros dois) |

## Passos
| ID | Passo | Estado | Evidência |
| --- | --- | --- | --- |
| T-001 | Mover o detalhe e montar o núcleo com o índice | ✅ | conferência linha a linha: só faltam as linhas reescritas de propósito e dois títulos |
| T-002 | Ajustar skills do projeto e referências em `docs/` | ✅ | mesmo commit |

## Fora do escopo
- `docs/design-e-front.md` e o `README.md` dos planos: continuam grandes; lê-se por seção.
- Comentários em `.java`, `.spec.ts` e `.github/` que citam o `AGENTS.md`: o índice leva ao arquivo certo.

## O que ficou para trás
- Os PRs abertos 435 e 436 editam o `AGENTS.md` antigo: no conflito, leve o trecho para o arquivo certo de `docs/regras/`.
