# CI e publicação mais rápidas, sem custo

Situação: Em andamento (falta consertar testes instáveis) · Onde: `main` (#650, #652, #659) e branch `otimizacoes-36` · Atualizado: 02/01/2027

## Passos

| # | Item | Estado |
| --- | --- | --- |
| 1 | Commit que só grava o número do PR não reinicia a CI | Em uso: o número entra uma vez, no lote |
| 2 | Só o `ajuda-do-assistente.json` mudou em `api/`: roda os testes que leem o arquivo | No ar |
| 3 | Preparo das partes da e2e | No ar |
| 4 | Equilíbrio das partes pelo tempo dos specs | No ar. Nenhum spec passa de uma parte (o maior tem 9 min de teste contra 17 de média por parte), então não há o que dividir; os 30 specs sem tempo ganharam a média de 3 suítes (02/01) |
| 5 | Montar as imagens enquanto a suíte roda | No ar e ligado (`IMAGENS_NA_SUITE` e `GHCR_LIMPEZA_APAGAR` = `true`) |
| 6 | Partes, grupos e suítes ao mesmo tempo em variável (`E2E_PARTES` 32, `API_GRUPOS` 4, `E2E_SUITES` 1) | No ar (#652) |
| 7 | `testar-app` em jobs separados com um que fecha o resultado | No ar (#652) |
| 8 | Cache do Maven completo (`maven-cache.yml`), com o `maven-jar-plugin` | No ar (#652) |
| 9 | `setup-node` 7.2.0 (PR #651) | No ar |
| 10 | Suíte rápida: `gh workflow run e2e.yml --ref <branch> -f specs=essencial` (entrar, treino, publicar, cobrar) | Programada na `otimizacoes-36`; ~3 min estimados, falta medir. Não vale para merge e não roda sozinha |
| 11 | Testes que falham às vezes | Parte consertada (#659 e troca automática). Falta (vistos em 31/12 ou 02/01): `agenda-uso-rapido:212`, `cor-de-acao-do-aluno:72`, `seletor-de-mes:301`, `tela-larga:697`, `dieta-por-dia:344`, `agenda-calendario:639` |

Sem tirar teste nem reduzir cobertura. Uma suíte inteira por vez (`E2E_SUITES` vazia). Tempos medidos, antes e depois:
[tempos-de-entrega.md](tempos-de-entrega.md).

## Item 5: montar as imagens enquanto a suíte roda (ligado em 31/12)

Desligado, do merge até estar no ar: ~8 min, quase todos construindo as imagens. Ligado: ~2 min quando as duas são
reaproveitadas; com migration nova a API é construída (~6 min no total).

**Ligado pela variável do repositório `IMAGENS_NA_SUITE` = `true`.** Desligada, testa, constrói e publica como antes; só o resumo do
job ganha o tamanho da imagem.

1. **No PR fora do rascunho** que roda a e2e (só branch deste repositório, nunca fork), o job `imagem` do `e2e.yml` constrói, varre e
   guarda no registro com a etiqueta `arvore-<árvore testada>`, e grava o digest e a hora. O servidor só baixa etiqueta de commit.
   Falha ali não deixa o PR vermelho.
2. **A suíte inteira verde grava a aprovação** da mesma árvore.
3. **No push da main**, `.github/scripts/imagem-pronta.sh` publica sem construir só com: mesma árvore, aprovação dos testes e da suíte,
   montagem de no máximo 1 dia e a imagem presente. A etiqueta do commit sai do **digest** conferido, e o digest publicado tem de ser o
   mesmo. Qualquer diferença, dúvida ou falha de consulta: constrói como antes. Sem aprovação da suíte (lote sem mudança em `app/`, em
   que o `e2e.yml` não roda), constrói.
4. **Migration:** a API só é reaproveitada se a main calcula `nenhuma` desde a **última publicação** (cobre versão da plataforma, base
   desconhecida e publicação anterior que falhou) e a imagem tem os três rótulos `br.plataforma.migration-*` iguais aos da main.
5. **Rótulo `revision`:** fica com o commit de merge do PR. Nada no repositório nem na Central o lê.
6. **Limpeza:** versão só com `arvore-*` sai depois de cada publicação (as montadas antes do merge; PR fechado sem merge sai na publicação seguinte) ou com mais de 7 dias e não conta nas 20 mantidas; com etiqueta de commit junto, conta como
   versão de commit.
7. **Voltar versão** não muda: as etiquetas de produção são as mesmas.
8. **Definição única** da construção: `.github/actions/imagem`, usada pelo PR e pela main.

### Depois de ligar

- A limpeza apaga as `arvore-*` (`GHCR_LIMPEZA_APAGAR` = `true`).
- Refazer a montagem da mesma árvore move a etiqueta `arvore-*` e deixa a versão antiga sem etiqueta, que a limpeza nunca apaga.
- Com a imagem reaproveitada, a main não constrói e não renova o cache das camadas; se a montagem no PR ficar lenta, é por isso.
- Primeiro merge ligado (#650): as duas saíram como `publicada sem construir`.

Custo: duas máquinas por ~6 min durante a suíte.
