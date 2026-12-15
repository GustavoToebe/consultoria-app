# Cartão da série do aluno: cinco ajustes (vídeo de uso real)

Situação: Em andamento · Onde: branch `front/cartao-serie-ajustes` · Atualizado: 14/12/2026

## Objetivo
Registrar a série com menos atrito no celular: aviso sem ícone, meta centralizada acima dos campos, repetições com um
toque, "Editar" que nunca desmarca a série e botão "Editar" do tamanho do ✓. Só JS/UI (sobe por OTA, sem APK).
Substitui o pedido antigo dos "5 ajustes no cartão da série" da fila da Coordenação.

## Decisões
| # | Decisão | Valor | Quem decidiu |
| --- | --- | --- | --- |
| D1 | Aviso "Meta de X repetições atingida!" | sem o ícone de alvo; o texto usa a largura toda | Gustavo, 14/12 |
| D2 | Frase "Digite … para marcar a série." | sai a linha visível inteira (`FRASE_DO_MOTIVO`, também carga e placas); o motivo continua no nome acessível do ✓ | Gustavo, 14/12 (a linha de carga/placas sai junto por ser a mesma constante) |
| D3 | Meta | sai do cabeçalho; centralizada e em destaque logo acima dos campos | Gustavo, 14/12 |
| D4 | Botões rápidos de repetições | só com o campo vazio: faixa = mínimo e máximo; número fixo = um; só "até a falha"/AMRAP = nenhum. O toque preenche, não marca. Na prévia do treinador preenchem só a memória da prévia, como o digitar (o ✓ segue desabilitado). Regra pura `dominio/telaDoExercicio.repsRapidas` | Gustavo, 14/12 |
| D5 | Editar | o botão da direita vira "Salvar" (botão, não checkbox): fecha a edição com a série feita. "Cancelar" regrava os valores de antes da edição (só se mudou). A edição continua gravando a cada tecla, como antes (nenhuma regra de registro muda); desmarcar só com o cartão fechado | Gustavo, 14/12 (mecânica: snapshot e regravar, para não mudar a gravação) |
| D6 | Botão "Editar" | 52 px e o raio do ✓; abaixo de 340 px de linha, só o lápis (nome "Editar série N") | Gustavo, 14/12 |

## Passos
- [ ] 1. Tela (`LinhaDaSerie`, `PartesDaSerie`) e regra `repsRapidas` — commit: —
- [ ] 2. jest e e2e do aluno da área; PR e merge — run: —

## Fora do escopo
- `CartaoSerieComEtapas` (Cluster/Rest-pause) e o cardio: o pedido é do cartão da série simples.

## O que ficou para trás
- —
