# CI e publicação mais rápidas, sem custo

Situação: Em andamento · Onde: branch `imagens-na-suite` (itens 1 a 4 em `ci-rodada-4`) · Atualizado: 31/12/2026

## Passos

| # | Item | Estado |
| --- | --- | --- |
| 1 | Commit que só grava o número do PR não reinicia a CI | Em uso: o número entra uma vez, no lote |
| 2 | Só o `ajuda-do-assistente.json` mudou em `api/`: roda os testes que leem o arquivo | Feito neste PR; estreia na primeira mudança só do JSON |
| 3 | Preparo das partes da e2e | Feito neste PR |
| 4 | Equilíbrio das partes pelo tempo dos specs | Conferido: a divisão está certa; a variação é da máquina |
| 5 | Montar as imagens enquanto a suíte roda | Programado e desligado; falta rodar na CI, medir o tamanho e ligar |
| 6 | Partes, grupos e suítes ao mesmo tempo em variável (`E2E_PARTES` 32, `API_GRUPOS` 4, `E2E_SUITES` 1) | Programado no ramo `preparo-do-aumento`; falta rodar na CI |
| 7 | `testar-app` em jobs separados com um que fecha o resultado | Programado no mesmo ramo; falta rodar na CI |
| 8 | Cache do Maven completo (`maven-cache.yml`), com o `maven-jar-plugin` | Provado no PC com repositório vazio e depois sem rede; falta rodar na CI |
| 9 | `setup-node` 7.2.0 (PR #651) | Junto no mesmo ramo |

Sem tirar teste nem reduzir cobertura. Uma suíte inteira por vez (`E2E_SUITES` vazia) até o limite da organização ser medido no plano pago.

## Medidas do preparo

| Trecho | Antes (medido) | Depois (estimativa) |
| --- | --- | --- |
| API no PR, só o JSON | 9 a 17 min | 2 a 3 min |
| Parte, antes do primeiro teste | 56 a 60 s | ~56 s |
| `montar` com cache do Metro | 48 a 70 s | 35 a 50 s |
| `montar` sem cache, push seguinte do mesmo PR | 197 s | 3 a 5 s |

## Item 5: montar as imagens enquanto a suíte roda (programado em 31/12, desligado)

Hoje, do merge até estar no ar: ~8 min, sendo ~6 construindo as imagens (API e web em paralelo) e 83 s publicando.
Ligado: ~2 min (buscar a imagem, trocar a etiqueta e publicar). Estimativa, ainda não medida.

**Liga só com a variável do repositório `IMAGENS_NA_SUITE` = `true`**, depois da mudança para a organização (no Pro o espaço de pacotes é
pequeno). Desligada, testa, constrói e publica como antes; só o resumo do job ganha o tamanho da imagem.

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

### Antes de ligar

- **Tamanho por lote:** cada construção publicada escreve no resumo do job o total comprimido e o digest de cada camada (digest repetido
  entre lotes ocupa uma vez só). Juntar os números de uns dois lotes e dizer ao Gustavo.
- A limpeza só apaga com a variável `GHCR_LIMPEZA_APAGAR` = `true`; sem ela as `arvore-*` se acumulam.
- Refazer a montagem da mesma árvore move a etiqueta `arvore-*` e deixa a versão antiga sem etiqueta, que a limpeza nunca apaga.
- Com a imagem reaproveitada, a main não constrói e não renova o cache das camadas; se a montagem no PR ficar lenta, é por isso.
- No primeiro merge ligado, ler o log do passo "Publicar a imagem já montada": `sim`, ou o motivo de ter construído.

Custo: duas máquinas por ~6 min durante a suíte. Ganho: ~6 min por lote. Se a `main` andar entre o teste e o merge (até um commit só de
documento), o ganho se perde naquele lote.
