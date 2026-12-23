# Decisões do editor de treino (23/12)

Situação: Em andamento · Onde: branch `decisoes-editor-23-12` · Atualizado: 23/12/2026

## Objetivo
Achar e guardar modelos na coleção certa, pôr o exercício novo no lugar em que o treinador está e deixar o aquecimento só com o que faz sentido nele. Reúne o que estava aberto em [editor-e-modelos-achar-as-coisas.md](editor-e-modelos-achar-as-coisas.md), [editor-e-cardio-01-12.md](editor-e-cardio-01-12.md) (D8) e [explicacao-da-ws-e-rir.md](explicacao-da-ws-e-rir.md).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Coleções | Filtro por área no app (sem coluna nova); a coleção se escolhe ao salvar, com "Nova coleção" ali | Gustavo, 23/12 |
| 2 | Exercício novo | Depois do escolhido; membro de grupo, depois do grupo inteiro; sem escolha, no fim | Gustavo, 23/12 |
| 3 | Aquecimento | Esforço, técnica e descanso recusados na tela e no servidor; dado antigo abre e se limpa num toque | Gustavo, 23/12 |
| 4 | Explicação da WS | Sem "Vá até a falha." no padrão; consultorias e planos já gravados ficam como estão | Gustavo, 23/12 |
| 5 | Onde o servidor recusa | Ao publicar e ao salvar receita de séries nova ou alterada. Rascunho e modelo de semana ou dia continuam aceitando incompleto, como nas outras regras; aplicar, copiar e importar limpam. Sem migration | Execução |

## Passos
- [x] 1. API: regra, limpeza nas cópias, receitas de fábrica sem descanso no aquecimento, explicação da WS — commit/run: —
- [x] 2. App: regra pura, tela, aviso "Limpar aquecimentos", inserir depois, coleções por área e ao salvar — commit/run: —
- [ ] 3. CI da PR e merge — commit/run: —

## Fora do escopo
- "Sem coleção" recolhida (9c do plano de 16/11): já resolvido por `secoes-nascem-fechadas.md`.
- Arrastar exercício e Subir/Descer em texto: seguem no plano de 16/11.

## O que ficou para trás
- (nada ainda)
