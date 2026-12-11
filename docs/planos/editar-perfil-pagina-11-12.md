# Editar perfil em página própria e matriz de permissões alinhada

Situação: Concluída em 11/12/2026 (sem commit) · Onde: branch `front/editar-perfil-pagina` (base `origin/main` 66e047e3) · Atualizado: 11/12/2026

## Objetivo
Configurações › Equipe › Perfis e permissões: "Editar perfil" e "Novo perfil" saem da folha de 900 px e viram uma página
própria, com índice das seções, resumo e a matriz com as colunas alinhadas na página inteira. Só visual e organização:
nenhuma permissão muda de nome, regra, dependência ou de como é salva (pedido do Gustavo, 11/12).

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Rotas | `/treinador/equipe/perfis/[id]` (editar) e `/treinador/equipe/perfis/novo` (criar), um arquivo `app/treinador/equipe/perfis/[id].tsx`; guarda = `PERFIL_ALTERAR` (a mesma dos botões Editar e Novo perfil) | Gustavo (rota própria) / executor-front (caminho) |
| D2 | Cabeçalho | o dos editores (`Cabecalho` com trilha "Configurações › Equipe › Perfis e permissões › nome", `setaNaTrilha`, `acoesNaLinha`), sem grudar; à direita "● Alterações não salvas" (`IndicadorDeSalvamento`), Cancelar e Salvar perfil; Salvar perfil repetido no fim | Gustavo |
| D3 | Sair com alteração | `useGuardaDeSaida` (o "Sair sem salvar?" de todos os editores) | Gustavo |
| D4 | Seções | continuam nascendo fechadas (4.8); o índice abre a seção tocada e rola até ela | executor-front (regra 4.8) |
| D5 | Duas colunas | índice (filtro + `IndiceDeSecoes`) à esquerda quando a área cabe índice + matriz; abaixo disso, uma coluna (filtro no topo, sem índice) | Gustavo / executor-front (limiar) |
| D6 | Matriz | as mesmas larguras fixas em todas as seções; "—" apagado onde a ação não existe; cadeado sobreposto à caixa; "Outras" lado a lado, alinhadas pelo topo; resumo do nível em todo recurso; selo "Dado sensível" em todo recurso sensível | Gustavo |
| D7 | Regras puras | `dominio/matrizDePermissoes` (nível de todo recurso, selo = sensível, contagem do índice, arranjo da página), com jest | Gustavo (regra em `dominio/`) |

## Passos
- [x] 1. Regras puras e jest (`matrizDePermissoes`: `nivelDoRecurso` em todo recurso, selo = sensível, `arranjoDaPagina`, `contagemNoIndice`, `textoDoUso`) — jest verde (11/12, local, sem commit)
- [x] 2. Página, rota e guarda; lista abre a página (`TelaDoPerfil`, `EditorDePerfil`, `app/treinador/equipe/perfis/[id].tsx`, `permissoes.ts` uma linha, `?secao=` abre seções) — tsc e lint verdes
- [x] 3. Matriz alinhada (`SecaoDePermissoes`, `CaixaDePermissao`) — e2e `editar-perfil-pagina.spec.ts`
- [x] 4. E2e: `permissoes-em-matriz`, `permissoes-da-equipe-01-12` (bloco do editor) e `capturas-permissoes-01-12` passam a abrir a página; spec nova; teste-guarda com 3 entradas novas, verde nas 5 resoluções (porta 8471, 11/12)

## Fora do escopo
- Permissões novas, renomear ou remover (o plano do modo somente leitura pode trazer depois; a página só lista o catálogo).
- Capturas (dispensadas no pedido).

## O que ficou para trás
- Linha 126 do `AGENTS.md` e a menção ao `EditorDePerfil` de 900 px na P1 de `docs/design-e-front.md` (com `Folha telaCheiaNoCelular`, que ficou sem uso) a atualizar pela sessão principal.
- Capturas não tiradas (dispensadas); `capturas-permissoes-01-12.spec.ts` foi adaptado, não rodado.
