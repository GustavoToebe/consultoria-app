# Treinos concluídos na ficha e "Ver treino" (acabamento de 22/12)

Situação: Em andamento (pronta para o próximo lote) · Onde: branch `treinos-concluidos-22-12` · Atualizado: 22/12/2026

## Objetivo
Na ficha › Acompanhamento, o treinador vê num cartão por treino o que o aluno fez, o que fala de dor e o que falta ver, e abre
o "Ver treino" com o prescrito ao lado do feito e a carga anterior.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Quem decide que um texto fala de dor | o servidor (`DorNaNota`); o app não tem segunda lista | execução |
| 2 | "Marcar todos como vistos" | só com `REGISTRO_REAGIR` e `ALUNO_SENSIVEL_LER`; nunca marca treino com dor | execução |
| 3 | "Não fez" × "Sem registro" | "Não fez" só em treino parcial e em exercício que pede marcação | execução |
| 4 | Comentário, dor e mídia sem `ALUNO_SENSIVEL_LER` | não saem da API | regra do projeto (LGPD) |

## Passos
- [x] 1. API: dados de acompanhamento na lista, visto em lote e comparação (sem migration) — commit `0202b54fd`
- [x] 2. App: cartão, painel, Ajuda e regras — commit `0202b54fd`
- [ ] 3. PR com a CI verde e merge — commit/run: —

Verificado em 22/12, depois de juntar o lote (merge `3bf3ec1d2`): tsc e eslint sem erro; jest dos tocados 1750 testes (15
estouraram 5 s com a máquina carregada; as 2 suítes, sozinhas, 36 de 36); 5 classes da API sem falha; 155 e2e da área e 35 do
guarda "sem faixa vazia" (Início, tutorial, Acompanhamento) passaram. As 3 falhas de 26 px sob o calendário do Início, vistas
antes do merge, não se repetem.

## Fora do escopo
- App do aluno; "Ver treino" aberto pelo Início continua sem o rodapé do "Visto".

## O que ficou para trás
- Não conferido em aparelho (Android nativo).
