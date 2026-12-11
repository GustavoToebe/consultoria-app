# Ler o PDF de treino "aquec, prep, válidas" na importação e no Colar treino — plano de 10/12/2026

**Situação (10/12/2026):** especificação **implementada** no app (`importarTreinoDeTexto.ts`, commit `fcfea15d`) e na API (`LeitorDeFormatoConhecido`, commit `0fb72a77`), com o mesmo exemplo fictício lido pelos dois testes (`api/src/test/resources/paridade-treino-texto/`). Especificação do formato do TREINO, usada pelos dois planos de 10/12:
[copia e cola](pdf-concorrente-copia-e-cola-10-12.md) e [migração](pdf-concorrente-migracao-10-12.md).
Superset: ver o plano da migração (a borda laranja é desenho do PDF e dá para ler pelo arquivo).

## Por quê

O PDF de treino do maior concorrente tem sempre o mesmo formato, porque é gerado por sistema. O treinador que
migra chega com um PDF desses por aluno. Hoje (medido em 10/12 com um PDF real, fora do repositório):

- **Colar treino (Docs / PDF)** (`app/src/dominio/importarTreinoDeTexto.ts`): acha os 4 treinos, mas **0 séries**
  em 30 exercícios; "1 aquec, 2 prep, 3 válidas 8-10" fica grudado no nome; o cabeçalho e a linha "Dias: …"
  viram exercícios.
- **Importação assistida:** não medida (precisa da IA em produção). Mesmo que a IA acerte, formato fixo não deve
  depender dela.

Pedido do Gustavo: **os dois caminhos têm de entender esse PDF.**

## O formato (o PDF real não entra no git: tem nome de aluno)

Exemplo fictício, como o `pdftotext -layout` devolve:

```
Treino com foco em superiores
Para Fulano Fictício, em 19/11/2026
Observações gerais
Sempre anotar reps e peso

* Os exercícios agrupados com borda laranja devem ser executados em sequência, sem descanso entre eles (superset).

Treino 1 l Pull
Dias: segunda · Duração estimada: ~60 min

 Exercício                    Séries                        Repetições
 Puxada Pronada               1 aquec, 2 prep, 3 válidas    8-10
 Remada Cavalinho             0 aquec, 2 prep, 2 válidas    8-10
 obs: Com a pegada pronada
 Abdominal na polia           0 aquec, 0 prep, 2 válidas
```

- **Assinatura do formato:** ao menos 2 linhas com `N aquec, N prep, N válidas` (sem acento e caixa; aceitar
  "validas", "aquecimento", "preparação" por extenso e espaço variável).
- **Topo:** linha 1 = título do plano; `Para <nome>, em dd/mm/aaaa` = aluno e data; depois de "Observações
  gerais", o texto até o primeiro treino = orientações.
- **Treino:** linha `Treino N <separador> <nome>` (o separador é uma barra que o PDF vira em "l" ou "|"; "TREINO"
  em maiúsculas também). Linha seguinte: `Dias: <dias> · Duração estimada: ~N min`.
- **Exercício:** `<nome>  <N aquec, N prep, N válidas>  [<a-b> | <a>]`. O nome pode ter parênteses.
- **Observação:** linha `obs: …`, que pode continuar na linha seguinte (quebra do PDF).
- **Quebra de página:** o cabeçalho `Exercício  Séries  Repetições` se repete no meio do treino: ignorar.

## O que vira o quê

| No PDF | No app |
|---|---|
| Título | título / objetivo do plano |
| `Para <nome>` | só na importação assistida: nome do aluno (origem `CONTEUDO`). No Colar treino a linha é descartada |
| Observações gerais | orientações do treino |
| `Treino N l Nome` | sessão "Nome" |
| `Dias: segunda` | `diaSemana` (1 = segunda … 7 = domingo); mais de um dia: fica sem dia fixo, com aviso |
| Duração estimada | descartada |
| N aquec | N séries do primeiro tipo de papel `AQUECIMENTO` da metodologia, com os padrões do tipo |
| N prep | N séries do primeiro tipo de papel `PREPARACAO`, com a `regraPercentuais` para N |
| N válidas | N séries do `tipoTrabalho()` (papel `TRABALHO`), reps = a faixa do PDF, carga e esforço do padrão do tipo |
| `obs:` | observação do exercício |

Regras que não mudam: nada inventado. Exercício sem repetições fica com as válidas sem reps e um aviso; reps de
aquecimento e preparação vêm só do padrão da metodologia (se o tipo não tem, ficam vazias). Metodologia sem tipo
de aquecimento ou de preparação: essas séries não são criadas e sai um aviso com a contagem. "Falhar sempre na
última série" continua texto das orientações, não vira RIR.

**Superset:** o PDF marca com borda laranja, que não existe no texto. Quando a frase do superset aparece no topo,
os dois leitores avisam: "Este PDF marca superset com uma borda: confira e crie os grupos." Ler a borda pela
imagem fica fora deste plano.

## Onde mexer

1. **App, Colar treino:** em `app/src/dominio/importarTreinoDeTexto.ts`, um quarto formato, detectado pela
   assinatura antes dos três atuais (`lerTreinoDeTexto` desvia para ele). Reaproveita `montarSeries`,
   `acharNaBiblioteca` e os avisos. A prévia (`FolhaImportarDeTexto`) não muda.
2. **API, importação assistida:** em `importacao/assistida/ia/InterpretadorPorRegras.extrairTreino`, o mesmo
   formato. E em `RoteadorInterpretadorIa`: texto com a assinatura **e sem dieta** é lido pelas regras, sem chamar
   a IA (mais rápido, sem custo, sempre igual). O arquivo aparece como lido por regras de formato conhecido, não
   como falha da IA (`motivoFallback` novo, por exemplo `FORMATO_CONHECIDO`, com o texto na tela).
3. **Prompt da IA** (`DecodificadorDaProposta.FORMATO_DA_RESPOSTA`): uma linha dizendo o que é "aquec, prep,
   válidas", para documento misto (treino + dieta) que continua indo à IA.
4. **Paridade:** um arquivo fictício em `api/src/test/resources/paridade-treino-texto/` com a saída esperada,
   lido pelo jest e pelo JUnit (como `paridade-questionario/`), para os dois leitores não divergirem.

## Testes

- App: casos em `importarTreinoDeTexto.test.ts` (o exemplo acima, quebra de página, obs em duas linhas,
  exercício sem reps, nome com parênteses, dois dias) e um caso em `e2e/importar-treino-de-texto.spec.ts`.
- API: teste unitário do interpretador (sem Docker) e o do roteador (não chama a IA com a assinatura).
  `mvn verify` precisa de Docker.
- Conferência final do Gustavo em produção: subir um PDF real na importação assistida e colar o mesmo texto no
  Colar treino; os dois têm de dar 4 treinos, 30 exercícios e as mesmas séries.

## Decisões para o Gustavo

- D1: nas telas e no código o formato se chama "aquec, prep, válidas", sem o nome do concorrente? (recomendo)
- D2: com a assinatura e sem dieta, a importação assistida pula a IA? (recomendo: sim)
- D3: mais de um dia na linha "Dias:" fica sem dia fixo com aviso, ou repete a sessão? (recomendo: sem dia fixo)
