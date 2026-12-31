# CI e publicação mais rápidas, sem custo

Situação: Em andamento · Onde: branch `ci-rodada-4` · Atualizado: 31/12/2026

## Passos

| # | Item | Estado |
| --- | --- | --- |
| 1 | Commit que só grava o número do PR não reinicia a CI | Em uso: o número entra uma vez, no lote |
| 2 | Só o `ajuda-do-assistente.json` mudou em `api/`: roda os testes que leem o arquivo | Feito neste PR; estreia na primeira mudança só do JSON |
| 3 | Preparo das partes da e2e | Feito neste PR |
| 4 | Equilíbrio das partes pelo tempo dos specs | Conferido: a divisão está certa; a variação é da máquina |
| 5 | Montar as imagens enquanto a suíte roda | Só o plano, com ok antes de programar |

Sem tirar teste nem reduzir cobertura. Uma suíte inteira por vez até o limite da organização ser medido no plano pago.

## Medidas do preparo

| Trecho | Antes (medido) | Depois (estimativa) |
| --- | --- | --- |
| API no PR, só o JSON | 9 a 17 min | 2 a 3 min |
| Parte, antes do primeiro teste | 56 a 60 s | ~56 s |
| `montar` com cache do Metro | 48 a 70 s | 35 a 50 s |
| `montar` sem cache, push seguinte do mesmo PR | 197 s | 3 a 5 s |

## Item 5: montar as imagens enquanto a suíte roda (plano, aguarda ok)

Hoje, do merge até estar no ar: ~8 min, sendo ~6 construindo as imagens (API e web em paralelo) e 83 s publicando.
Com o plano: ~2 min (trocar a etiqueta e publicar).

1. **No PR fora do rascunho** (só de branch deste repositório), dois jobs constroem e varrem as imagens como hoje e guardam no registro
   com a etiqueta `arvore-<código testado>`. O servidor só baixa etiqueta de commit, então nada disso chega à produção.
2. **A suíte verde grava a aprovação** daquele mesmo código.
3. **No merge**, a `main` só troca a etiqueta (sem construir) quando o código é idêntico ao testado **e** há aprovação dos testes e da
   suíte. Qualquer diferença, dúvida ou falha de consulta: constrói como hoje.
4. **Lote com migration:** a imagem da API é sempre construída na `main`. O rótulo que libera a troca sem queda depende da última
   publicação, e não convém calcular antes.
5. **Lote que falha** não publica nada. A limpeza semanal passa a apagar etiquetas `arvore-*` com mais de 7 dias (hoje ela só apaga
   etiqueta de commit, então precisa de ajuste, inclusive para a imagem que recebeu as duas).
6. **Voltar versão** não muda: as etiquetas de produção são as mesmas.
7. **Organização:** usa o endereço do `REGISTRO_IMAGENS`, então não se faz duas vezes.

Custo: duas máquinas por ~6 min durante a suíte. Ganho: ~6 min por lote. Se a `main` andar entre o teste e o merge (até um commit só de
documento), o ganho se perde naquele lote.
