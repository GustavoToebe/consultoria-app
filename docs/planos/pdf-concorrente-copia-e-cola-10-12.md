# Plano 1 — Copia e cola: trazer o PDF do concorrente direto para o editor (treino e dieta) — 10/12/2026

**Situação (10/12/2026):** treino por colagem **feito** (commit `fcfea15d`, só app: o quarto formato em `importarTreinoDeTexto.ts`, com teste e e2e); "Trazer dieta de PDF" **feito** (rota `ler-dieta`, folha no editor de dieta, testes e e2e; commit `abbf814b`). Pendente: conferência com PDF real e o opcional "Trazer treino de PDF".

## Objetivo

Com um aluno aberto, o treinador traz o treino ou a dieta do PDF do concorrente para o **rascunho** em um passo,
sem passar pela importação assistida. Nada é publicado sozinho.

## Treino: "Colar treino (Docs / PDF)" passa a entender o formato

Hoje (medido em 10/12): acha os 4 treinos, **0 séries** em 30 exercícios, cabeçalho virando exercício.

- Em `app/src/dominio/importarTreinoDeTexto.ts`, um quarto formato, detectado pela assinatura (2 ou mais linhas
  com `N aquec, N prep, N válidas`) antes dos três atuais. Especificação e mapeamento:
  [pdf-concorrente-formato-do-treino-10-12.md](pdf-concorrente-formato-do-treino-10-12.md).
- Só app, sem API. A folha `FolhaImportarDeTexto` e o "Trazer para o editor" não mudam.
- **Superset:** o texto colado não traz a borda. Quando a frase da borda aparece, a prévia avisa: "Este PDF marca
  superset com uma borda, que não vem no texto colado. Crie os grupos no editor ou envie o PDF."
- Testes: casos novos em `importarTreinoDeTexto.test.ts` (exemplo do formato, quebra de página com cabeçalho
  repetido, `obs:` em duas linhas, exercício sem repetições, nome com parênteses, mais de um dia) e um caso em
  `e2e/importar-treino-de-texto.spec.ts`.

## Dieta: colar texto não serve; o botão recebe o arquivo

Na dieta, a borda laranja marca **substituições** (escolher um). No texto colado ela some e os substitutos
viriam somados: a dieta ficaria errada. Por isso o atalho da dieta **recebe o PDF**, não o texto.

- Botão novo no editor de dieta, ao lado de "Modelos prontos": **"Trazer dieta de PDF"** (web; `DIETA_ALTERAR`).
- O app manda o arquivo a uma rota nova, só de leitura: `POST /importacoes/assistidas/ler-dieta` (multipart
  `arquivo`; mesmas permissões e limites da importação assistida; **não grava nada**, não cria sessão; resposta
  `no-store`). Ela usa o leitor de formato conhecido do Plano 2 e devolve a dieta lida (refeições, itens, água,
  variações, avisos) com os alimentos já ligados à biblioteca onde o nome bate.
- A folha mostra a prévia ("5 refeições · 14 alimentos · 6 grupos de substituição") e "Trazer para o editor", que
  só altera o rascunho, com Desfazer, como no treino. PDF fora do formato conhecido: mensagem dizendo para usar a
  importação assistida (que tem a IA), sem tentar adivinhar.
- O arquivo e a dieta lida ficam só na memória da tela (LGPD: dieta é dado sensível; nada em log).
- **Depende do Plano 2** (leitura da borda no `ExtratorPdf` e leitor de formato conhecido). Fazer depois dele.
- Testes: unitário da rota com PDF fictício gerado no teste; e2e com API simulada.

Opcional, na mesma rota: "Trazer treino de PDF" no editor de treino, para pegar também o superset pela borda.
Só vale depois de confirmar o desenho num PDF de treino que tenha superset.

## Ordem

1. Treino por colagem (só app, independente): pode ir primeiro.
2. Plano 2 (migração).
3. "Trazer dieta de PDF" (este plano, parte da dieta).

## Decisões para o Gustavo

- D1: nas telas e no código o formato não leva o nome do concorrente ("formato conhecido")? (recomendo)
- D3: linha "Dias:" com mais de um dia deixa a sessão sem dia fixo, com aviso? (recomendo)
- D7: na dieta, aceitar o atalho por arquivo no lugar de colar texto? (recomendo; colar texto somaria os
  substitutos)
