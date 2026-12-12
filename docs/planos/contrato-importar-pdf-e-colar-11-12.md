# Contrato: importar Word, PDF ou texto colado

Situação: Em andamento (código pronto com os ajustes da revisão de segurança, sem commit) · Onde: branch feat/contrato-importar-pdf-e-colar · Atualizado: 11/12/2026

## Objetivo
No editor "Novo modelo de contrato" (Financeiro › Contratos), trazer o texto do contrato de três formas — Word (já
existia), PDF e texto colado — no padrão das importações de treino, dieta e mobilidade: só mexe no rascunho do editor e
pergunta antes de trocar um texto já alterado.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde ficam as três formas | Um botão "Importar" no lugar do "Importar Word (.docx)", que abre a folha "Importar texto do contrato" com três `OpcaoDeModelo` (Word (.docx), PDF, Colar texto) — o mesmo padrão da folha "Modelos prontos" da dieta (que tem "Trazer dieta de PDF") | Gustavo pediu as três; forma escolhida pelo executor seguindo a dieta |
| 2 | Confirmação | A mesma do editor: com texto alterado e não vazio, `PainelConfirmacao` "Substituir o texto do contrato?" — agora no "Trazer para o editor" das três formas (o seletor de arquivo abre na hora) | Pedido (item 4) + padrão existente |
| 3 | Prévia | As três mostram a prévia antes de trocar, como o "Trazer dieta de PDF": Word e PDF leem o arquivo e a folha mostra o texto lido (`PreviaFolhaDocumento`, "Escolher outro" / "Trazer para o editor"); Colar mostra a prévia ao vivo. A resposta que chega com a folha fechada é descartada | Executor, pela leitura do pedido ("prévia antes de trocar") |
| 4 | Rota do PDF | `POST /contratos/modelos/importar-pdf` (multipart `arquivo`), `CONTRATO_ALTERAR`, `@ExigeContratos`, `Cache-Control: no-store`, mesma resposta do Word (`nomeSugerido`, `html` saneado pelo `SanitizadorHtmlRico`) | Pedido |
| 5 | Limites do PDF | Bytes: o mesmo teto do Word (2 MB no importador; na prática o corpo de 1 MB da API corta antes). Páginas: 30 (contrato real tem 2 a 15 páginas; 30 dá folga e limita CPU por página). Tempo: 10 s, checado a cada operador do conteúdo da página (a abertura do arquivo fica fora do prazo, limitada pelo tamanho). Texto: 100.000 caracteres (o `TEXTO_MAXIMO` do modelo; acima disso o modelo não salvaria). Memória do PDFBox só em RAM com teto | Executor |
| 6 | Códigos de erro (422) | `PDF_SEM_TEXTO` (escaneado: "Este PDF é uma imagem…"), `PDF_PROTEGIDO` (qualquer PDF criptografado, inclusive só com senha de dono, como o `RenderizadorPdfContrato` já faz), `PDF_PAGINAS_DEMAIS`, `PDF_INVALIDO` (não é PDF, corrompido, grande, tempo, texto longo). A mensagem clara vem da API e o app mostra pelo `textoDoErro` | Executor |
| 7 | Leitura do PDF | Linhas por página com tamanho de fonte e negrito (nome da fonte com Bold/Black/Heavy/Semibold ou peso ≥ 600); tira número de página e cabeçalho/rodapé repetido (2 primeiras e 2 últimas linhas, dígitos normalizados, em todas as páginas, com 2 ou mais páginas); junta as linhas depois disso, atravessando a quebra de página: linha sem fim de frase + próxima minúscula = mesmo parágrafo; seguida de maiúscula, número ou tag só junta se a linha anterior chegou a 85% da largura do texto (percentil 90 do fim das linhas) e o espaço é o normal ou a seguinte abre a página — campos curtos ("Nome: #ALUNO.NOME#") e o bloco de assinatura ficam separados; marcador de lista (`-`, `•`, `1.`, `1)`) sempre começa parágrafo. Título h2: fonte ≥ 1,15× a do corpo (moda por caractere) ou linha toda em negrito, até 120 caracteres. Negrito inline vira `<strong>` | Executor |
| 8 | Colar texto | Regra pura em `app/src/dominio/textoColadoDoContrato.ts`: parágrafos por linha (linha em branco também separa; linha de continuação minúscula junta), título h2 para MAIÚSCULAS curtas (sem contar as `#TAGS#`) e "1. Título" curto sem pontuação final (linha com `#TAG#` nunca é título: "CPF: #ALUNO.CPF#" é dado), listas `- `/`• `/`* ` viram `ul` e `1)` vira `ol`; `#TAGS#` intactas; texto escapado; a folha passa pelo `sanitizarHtmlEditor` | Executor |
| 9 | Ajustes da revisão de segurança | Corte de glifos em `processTextPosition` (2× 100.000, com o prazo checado ali, antes de o PDFBox guardar o glifo); 2 leituras de PDF por vez na API (`Semaphore` sem espera, 503 `PDF_IMPORTACAO_OCUPADA` "Outro arquivo está sendo lido agora…" com `Retry-After: 1` pelo `TratadorDoPdfOcupado`); balde próprio por usuário `importacaoDeContrato` (30 por hora, Word e PDF juntos; o da importação assistida é de outra cota); `org.apache.pdfbox`/`fontbox` em ERROR no log; o app recusa arquivo acima de 1 MB antes de enviar e traduz o 413 `CORPO_EXCEDIDO` do `GlobalExceptionHandler` da plataforma para a mesma mensagem | Coordenador (revisão de segurança) |

## Passos
- [x] 1. API: `ImportadorPdfContrato` + rota + `ImportadorPdfContratoTest` e `ContratoImportarPdfIntegrationTest` (e a rota no `ContratosDesligadosIntegrationTest`) — sem commit (estado local de 11/12)
- [x] 2. App: `dominio/textoColadoDoContrato.ts` com jest — sem commit
- [x] 3. App: botão "Importar", folha de opções, PDF e `FolhaColarTextoDoContrato` no editor; `EditorModeloDeContrato.test.tsx` — sem commit
- [x] 4. e2e `layouts-e-contratos.spec.ts` em 390 e 1280 (21 casos) e `sem-faixa-vazia` de Contratos — sem commit
- [x] 6. Ajustes da revisão de segurança (decisão 9) com testes: bomba de form XObject (422 em tempo limitado), vaga ocupada (503), balde (429) e arquivo de 1 MB no app — sem commit
- [x] 5. Ajuda (`ajuda/conteudo.ts`), guias gerados (`node scripts/guias/gerar.mjs`) e linha do AGENTS.md — sem commit

## Fora do escopo
- Lista no PDF (o marcador fica como texto do parágrafo), tabelas, imagens e alinhamento do PDF.
- Leitura de PDF escaneado por imagem (a importação assistida tem essa opção à parte).

## O que ficou para trás
- Bomba de Flate num content stream: o pior caso é 2 vagas × (64 MB do cache + 200 mil glifos), sem prova contra Flate; frente própria, que vale também para o ler-dieta e o `RenderizadorPdfContrato`. O prazo de 10 s não cobre o `Loader.loadPDF`.
- O limite de 2 MB do Word e do PDF nunca é alcançado em produção: o corpo da API corta em 1 MB antes (413 `CORPO_EXCEDIDO`, tratado no app).
- Lista no PDF (marcador vira texto do parágrafo).
