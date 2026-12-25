package br.com.treinos.api.posts;

/** O andamento como fica no {@code jsonb} {@code geracao}; sem nenhum texto do post. */
record EstadoDaGeracao(Integer pagina, int paginas, int prontas, Long creditos, String codigo) {
}
