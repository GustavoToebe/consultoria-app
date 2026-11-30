package br.com.treinos.api.receitas;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * Mobilidade e alongamento: seções (ex.: "Alongamentos", "Mobilidade") com itens que trazem o nome, a prescrição em
 * texto ("2 x 20s cada lado"), o link do vídeo e uma observação opcional. É o conteúdo do modelo (receita {@code MOBILIDADE}) e do plano de
 * mobilidade da pasta. Como no restante dos planos, o rascunho aceita conteúdo incompleto: as regras de publicação
 * (seção, nome, uid, vídeo) ficam no {@code ValidadorMobilidade}; o modelo as confere ao gravar, em
 * {@code ReceitaService}. Os {@code uid} são opcionais no JSON (modelos importados não têm) e obrigatórios na
 * publicação.
 */
public record ConteudoMobilidade(
        @Size(max = 2000) String orientacoes,
        @NotNull @Size(max = 10) List<@NotNull @Valid Secao> secoes) {

    public record Secao(UUID uid, @Size(max = 80) String titulo,
                        @NotNull @Size(max = 40) List<@NotNull @Valid Item> itens) { }

    /**
     * {@code observacao}: texto opcional do treinador para o aluno, até {@link #OBSERVACAO_MAXIMO} caracteres depois do
     * strip; em branco vira nulo aqui, então toda leitura (corpo, rascunho, versão publicada antes do campo) sai igual.
     * Armadilha: quem reconstrói o item ({@code comUidsNovos}, {@code comVideos}) tem de levar a observação.
     */
    public record Item(UUID uid, @Size(max = 120) String nome, @Size(max = 120) String prescricao,
                       @Size(max = 500) String videoUrl, @Size(max = OBSERVACAO_MAXIMO) String observacao) {
        public Item {
            observacao = observacao == null || observacao.isBlank() ? null : observacao.strip();
        }
    }

    public static final int OBSERVACAO_MAXIMO = 300;

    public static ConteudoMobilidade vazio() {
        return new ConteudoMobilidade(null, List.of());
    }

    /** Todo uid sorteado de novo: replicar e criar de um modelo nunca reaproveitam identificador. */
    public ConteudoMobilidade comUidsNovos() {
        return new ConteudoMobilidade(orientacoes, secoes.stream().map(s -> new Secao(UUID.randomUUID(), s.titulo(),
                s.itens().stream().map(i -> new Item(UUID.randomUUID(), i.nome(), i.prescricao(), i.videoUrl(), i.observacao()))
                        .toList())).toList());
    }

    /** Aplica {@code normalizar} ao vídeo de cada item e devolve o conteúdo com o que ela retornou. */
    public ConteudoMobilidade comVideos(UnaryOperator<String> normalizar) {
        return new ConteudoMobilidade(orientacoes, secoes.stream().map(s -> new Secao(s.uid(), s.titulo(),
                s.itens().stream().map(i -> new Item(i.uid(), i.nome(), i.prescricao(), normalizar.apply(i.videoUrl()), i.observacao()))
                        .toList())).toList());
    }
}
