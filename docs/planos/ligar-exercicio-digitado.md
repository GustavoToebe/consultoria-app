# Ligar à biblioteca o exercício digitado (item 52)

Situação: Em andamento · Onde: branch troca-de-exercicio-52 · Atualizado: 02/01/2027

## Objetivo
O nome digitado no treino passa a valer como exercício da biblioteca (histórico, recordes, troca) sem publicar versão nova.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| 1 | Onde mora a ligação | ao lado do plano, por nome dentro do plano ou do modelo; a versão publicada não muda | dono |
| 2 | Pontos | sem recálculo retroativo: série até o dia da ligação não é recorde, só base dos dias seguintes | dono |
| 3 | Quem liga | quem publica treino (`TREINO_PUBLICAR`); criar a partir do catálogo pede `BIBLIOTECA_ALTERAR` | dono |
| 4 | Nome que o aluno vê | o escrito pelo treinador | dono |
| 5 | Modelos | entram, contados à parte | dono |
| 6 | Editor | aviso sem impedir publicar (parte 4) | dono |
| 7 | Sugestão | dicionário, biblioteca; catálogo padrão só sem sugestão segura ("Do catálogo padrão"); calculada no app | dono |

## Passos
- [x] 1. Banco e regra (`api/.../ligacoes`, V672 provisória) — commit/run: —
- [x] 2. Etiqueta nas séries antigas, recordes e pontos — commit/run: —
- [x] 3. App do aluno (pacote no meio do treino; id desfeito) — commit/run: —
- [x] 4. Tela do treinador: nomes sem ligação, sugestão (`dominio/sugestaoDaLigacao`), confirmação, desfazer, aviso de troca livre
  desligada e de dois nomes no mesmo exercício; "Lembrar para as próximas vezes" desligado por padrão; depois de desfazer, recarregar os planos e modelos (a versão sobe) — commit/run: —
- [x] 5. Importação e "Colar treino", aviso no editor — commit/run: —

## Fora do escopo
- Nada é ligado sozinho nem a troca livre é ligada por consultoria.

## O que ficou para trás
- Importação assistida: nome igual ao da biblioteca não vira termo e hoje é gravado sem `exercicioId`; o app conta e avisa, ligar na gravação é da API.
- `app/public/guias/guia-treinador.pdf` por gerar (`scripts/guias/gerar.mjs`, precisa de navegador).
- Telas 4 e 5 ainda não vistas renderizadas: conferir 390 e 1280 px, claro e escuro, antes de publicar.
- Desfeita e religada a outro exercício, uma troca livre legítima do aluno para o exercício antigo vira o atual.
- No dia da ligação o app pode comemorar um recorde que o servidor não pontua.
