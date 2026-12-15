# Importação assistida: sugestões seguras e cartões (15/12/2026)

Pedido do Gustavo (três textos, nesta ordem), em lotes separados, cada um com commit e merge próprios:

| ID | O quê | Situação | Commit / PR |
| --- | --- | --- | --- |
| 1A | Etapa 3: sugestão só do mesmo movimento (ou do mesmo alimento), com nota de confiança; "Sem sugestão segura" abaixo do limite; "Aceitar N sugestões seguras" | em andamento | — |
| 1B | Etapa 3: tabela alinhada, coluna Ação de largura fixa, resumo do resolvido com "Desfazer" na linha, "Corrigir" abrindo o modal de escolha da biblioteca, pendentes primeiro | pronto, testes da área verdes | branch `front/importacao-termos-alinhados` |
| 2 | Etapa 4: cartões de destino com três linhas iguais ("O que vai ser gravado") | pronto, testes da área verdes | branch `front/importacao-cartoes-destino` |
| 3 | Etapa 1: cartões de arquivo em grade, ícone do tipo, chips | pronto, testes da área verdes | branch `front/importacao-cartoes-arquivo` |

## 1A: como a sugestão era calculada (antes)

Só no servidor, sem IA: a IA lê o documento, mas as dúvidas são sempre recalculadas contra a biblioteca
(`InterpretadorPorRegras.comDuvidasDaBiblioteca`). Para exercício, `sugerirExercicios` pegava os **5 primeiros da
biblioteca, na ordem da lista,** cujo nome continha **qualquer** palavra de 3 letras ou mais do termo. "Remada baixa na
polia…" casava com "Abdução de quadril na polia" só pelo "polia"; "Bíceps … máquina" com "Abdominal na máquina" pelo
"máquina". Sem nota (a nota ia nula). Alimento: o mesmo "contém alguma palavra", ordenado por palavras em comum. O
"Aceitar todas" aceitava qualquer dúvida com uma única sugestão.

## 1A: regra nova (`ConfiancaDaSugestao`)

- Palavras pela chave da `CasamentoDeNomes` (sem acento, caixa, pontuação, artigos e preposições; abreviações; singular).
- **Exercício:** o termo e o candidato ganham as famílias de movimento que o nome diz (remada, supino, bíceps/rosca,
  tríceps, agachamento, abdução, leg press, puxada…, com as frases específicas antes: "rosca testa" é tríceps, "remada
  alta" não é remada). Termo com movimento e candidato sem o mesmo movimento = nota 0, nunca sugerido. Mesmo movimento
  é seguro quando o candidato não traz variante que o termo não diz ("curvada", "inclinado", "unilateral") e o
  equipamento não briga (polia × barra; máquina, cadeira e mesa contam juntos). Termo sem movimento conhecido: seguro
  só se o candidato tem todas as palavras principais do termo (sem equipamento nem detalhe).
- **Alimento:** seguro quando o candidato tem todas as palavras do termo, sem as de preparo (cozido, grelhado, cru…) e
  sem o que está entre parênteses.
- Nota de 0 a 1; **segura = a partir de 0,8**. O servidor só devolve sugestão segura (até 5, maior nota primeiro). Sem
  nenhuma, a tela diz "Sem sugestão segura".
- "Aceitar N sugestões seguras": dúvida aberta com **uma única** sugestão, ligada à biblioteca e com nota segura
  (servidor e app com a mesma regra; sessão antiga com nota nula fica de fora).

Testes: `ConfiancaDaSugestaoTest` (os três exemplos reais e mais de 20 variações de exercício e alimento: a sugestão é
do movimento certo ou não há sugestão), os que já existiam em `AlimentosDaImportacaoTest` e
`ImportacaoAssistidaServiceTest`, e o jest de `dominio/importacaoAssistida`.

## 2: cartões de destino

- A linha "O que vai ser gravado" sai de `gravadoNoDestino`, que usa `conteudoGravavel`, a mesma regra que a barra da
  gravação (`resumoDaBarraDeGravacao`) usa para contar treinos e dietas. Peso sem data não conta, porque a gravação não
  o grava. O modelo só leva treino ("Semana de Treino") e dieta, nunca peso.
- O rádio é a camada do cartão inteiro, e o "Abrir a ficha ↗" (outra aba na web) fica por cima dela. Os cartões de
  uma linha têm a mesma altura, e a última linha fica no pé. Cabendo, ficam todos numa linha; senão, 2 por linha; senão,
  1 (`colunasDosDestinos`).
- A descrição do aluno parecido virou "Parecido pelo mesmo nome/e-mail", e a do Ignorar "Pula este aluno nesta
  importação.", porque a terceira linha já diz o que é gravado.

Testes: jest de `dominio/importacaoAssistida` e e2e "cartões de destino (15/12)" em `importacao-assistida.spec.ts`
(texto por destino, link na linha da descrição, contagem da barra, mesma altura e guarda "sem faixa vazia" em 1280,
1366, 1920, 2560 e 3440).

## 3: cartões de arquivo

- `ArquivosDaImportacao`: grade de 1 a 4 colunas (`colunasDosArquivos`; a última linha estica, sem buraco). Ícone do
  tipo na cor de identificação do tema (PDF magenta, DOCX azul, XLSX ciano, CSV índigo, imagem violeta, texto colado
  neutro). Nome numa linha, com o nome inteiro no `title`. Chips de `chipsDoArquivo`: páginas ("6/6 páginas" verde;
  âmbar quando leu menos, com o porquê na dica ⓘ) e como foi lido ("Lido com IA", "Lido sem IA", "Lido pela imagem",
  "Formato conhecido").
- O arquivo não lido tem borda e fundo em `perigo`/`perigoSuave` e a mensagem de sempre. Não há "Tentar de novo" por
  arquivo: o "Tentar ler de novo" é da sessão, na etapa 2.
- O "⋯" por arquivo não foi criado: a API não tem ação por arquivo (remover nem ver só um).
- O resumo do cabeçalho virou chips (`resumoDosArquivosEmChips`, sem nome de arquivo): "1 arquivo · 6/6 páginas · Lido
  com IA", e com vários arquivos "3 arquivos · 10/12 páginas · Lido com e sem IA · 1 não lido".

Testes: jest de `dominio/importacaoAssistida` e e2e "cartões de arquivo (15/12)": ícones, chips, nome longo com
reticências e dica, chip âmbar, resumo sem nome e a guarda "sem faixa vazia" com 1, 3 e 7 arquivos em 1280, 1366, 1920,
2560 e 3440. O e2e da leitura por imagem passou a conferir os chips.

## 1B: tabela dos termos alinhada

- Coluna Ação com largura fixa (380 px) e altura mínima (alvo de 44 px + moldura) em toda linha, com as linhas centradas
  na vertical.
- Pendente: o segmentado com moldura e nada escolhido. "Usar sugestão" desabilitado sem sugestão segura, com o motivo
  (`MOTIVO_SEM_SUGESTAO_SEGURA`).
- Resolvida: "✓ Usou a sugestão" / "✓ Corrigiu" / "✓ Manteve como está" (`escolhaDoTermo`) e o "Desfazer" na mesma
  linha, à direita.
- Pendentes primeiro, resolvidas depois, cada grupo na ordem do documento (`termosNaOrdemDaTabela`).
- "Corrigir" com `BIBLIOTECA_LER`:
  - exercício: abre o `FolhaBiblioteca` (a casca `FolhaDeEscolhaDaBiblioteca`, PR #288) com a busca = o termo e o grupo
    muscular inferido (`grupoMuscularInferido`: o movimento diz o grupo, e só filtra se o grupo existe na biblioteca;
    prop nova `grupoInicial`);
  - alimento: abre o `FolhaAlimentos` com a busca preenchida;
  - escolher responde como o "Usar sugestão", e vai ao dicionário só com o vínculo.
- Sem `BIBLIOTECA_LER`, ou para outro tipo de termo, fica o campo embaixo da linha, como antes.
- Três testes antigos mudaram junto com o comportamento:
  - o resolvido mostra o resumo, não o seletor marcado;
  - "Usar sugestão" aparece desabilitado, em vez de sumir.

Testes: jest de `dominio/importacaoAssistida` (ordem, resumo, grupo inferido) e e2e "termos alinhados" em 1920 e 2560
(abaixo de 960 px de seção a lista vira cartões): mesma altura, moldura, desabilitado, resumo e "Desfazer" na linha,
desfazer volta a pendente, ordem e "Corrigir" com a busca e o grupo. Guarda "sem faixa vazia" da etapa 3 em 1280, 1366,
1920, 2560 e 3440.
