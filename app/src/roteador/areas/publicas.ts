/** Pedaço da web com as páginas abertas por link (inscrição, loja, reserva, convites, termos). */
export const telas = require.context(
  '../../app',
  true,
  /^\.\/(?!(?:aluno|treinador|montador|\(entrada\))\/)(?!(?:_layout|index|entrar|\+not-found)\.tsx$).*\.tsx$/,
);
