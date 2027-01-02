# Menos atrito do aluno, pacote A

Situação: Em andamento · Onde: branch `menos-atrito-pacote-a` · Atualizado: 02/01/2027

## Objetivo
Corrigir nove pontos em que o aluno parava, voltava ou refazia algo no treino, no Histórico e nas fotos. Nenhum pede migration nem muda a API.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | "Continuar treino" | volta ao exercício em que o aluno estava, com "Ver a lista" ao lado (muda a D5 de `menos-cliques.md`) | Gustavo |
| D2 | Abas do Histórico no celular | continuam sem abas; `?aba=corpo` rola até a Avaliação física | Gustavo |
| D3 | Última série do treino | não inicia descanso e encerra o que estiver correndo | plano |
| D4 | Aviso de tipo desconhecido | não navega | plano |
| D5 | Trocar foto | uma por vez, no lugar dela; a antiga só sai depois de a nova entrar | plano |

## Passos
- [ ] 1. Descanso em uma linha com o botão de seguir embaixo — commit/run: —
- [ ] 2. Treino de ontem: a barra abre o "Salvar treino" do dia certo — commit/run: —
- [ ] 3. "Salvar treino" em rodapé fixo no celular e "Descartar treino" discreto — commit/run: —
- [ ] 4. Toque nos avisos do celular abre a tela do assunto — commit/run: —
- [ ] 5. "Nova avaliação pedida" cai na Avaliação física no celular — commit/run: —
- [ ] 6. "Usar ajustes" com o peso já digitado — commit/run: —
- [ ] 7. "Trocar" em cada foto — commit/run: —
- [ ] 8. "Salvar" na nota do exercício — commit/run: —
- [ ] 9. "Continuar treino" volta ao exercício — commit/run: —

## Evidência
E2e `menos-atrito-aluno`, `ajustar-foto`, `carga-e-ajustes`, `aluno-layout-historico`, `treino-em-andamento`, `aluno-execucao-resumo-nota` e `agenda-presencial`, em 390 px e na tela larga. Escritos em 02/01/2027 e ainda não executados: a CI roda.

## Fora do escopo
- Trocar várias fotos de uma vez.
- "Trocar" na anamnese pelo link público.

## O que ficou para trás
- O passo 4 só tem efeito no app instalado: a versão web não recebe push.
