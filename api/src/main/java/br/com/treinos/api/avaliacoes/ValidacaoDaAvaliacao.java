package br.com.treinos.api.avaliacoes;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.avaliacoes.AvaliacaoFisicaDtos.AvaliacaoRequest;
import br.com.treinos.api.web.FaixaDeData;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Regras da avaliação física, sem banco (testável sem Docker). Espelho em {@code app/src/dominio/avaliacaoFisica.ts}:
 * mudou uma, mude a outra. As mensagens nunca repetem o valor digitado (dado sensível).
 */
final class ValidacaoDaAvaliacao {

    static final int OBSERVACAO_MAXIMA = 1000;

    private ValidacaoDaAvaliacao() { }

    /** O que vai para a entidade: medidas com uma casa decimal e observação sem espaços nas pontas (vazia = nula). */
    record Valida(LocalDate data, Medidas medidas, String observacao, Unidade unidade) { }

    /** Problemas por campo; lista vazia = válida. */
    static List<ApiError.FieldError> problemas(AvaliacaoRequest r, LocalDate hoje) {
        return problemas(r, hoje, false);
    }

    /** {@code temFotos}: a avaliação que já tem foto pode ser editada sem nenhuma medida. */
    static List<ApiError.FieldError> problemas(AvaliacaoRequest r, LocalDate hoje, boolean temFotos) {
        List<ApiError.FieldError> erros = new ArrayList<>();
        if (r.data() == null) {
            erros.add(new ApiError.FieldError("data", "Informe a data da avaliação."));
        } else if (!FaixaDeData.REGISTRO.aceita(r.data(), hoje)) {
            erros.add(new ApiError.FieldError("data", FaixaDeData.REGISTRO.mensagem("Data da avaliação", hoje)));
        }
        Medidas medidas = r.medidas() == null ? Medidas.VAZIAS : r.medidas();
        if (!problemasDasMedidas(medidas, unidadeDe(r), erros) && !temFotos) {
            erros.add(new ApiError.FieldError("medidas", "Preencha ao menos uma medida."));
        }
        if (r.observacao() != null && r.observacao().strip().length() > OBSERVACAO_MAXIMA) {
            erros.add(new ApiError.FieldError("observacao", "Use no máximo " + OBSERVACAO_MAXIMA + " caracteres."));
        }
        return erros;
    }

    static Unidade unidadeDe(AvaliacaoRequest r) {
        return r.unidade() == null ? Unidade.CM : r.unidade();
    }

    /** Faixa e casa decimal de cada medida preenchida; devolve se há alguma. A mesma regra vale para a coleta. */
    static boolean problemasDasMedidas(Medidas medidas, Unidade unidade, List<ApiError.FieldError> erros) {
        boolean alguma = false;
        for (var e : medidas.porCampo().entrySet()) {
            BigDecimal v = e.getValue();
            if (v == null) continue;
            alguma = true;
            if (v.compareTo(unidade.minimo) < 0 || v.compareTo(unidade.maximo) > 0) {
                erros.add(new ApiError.FieldError("medidas." + e.getKey(),
                        "Use um valor entre " + unidade.minimo + " e " + unidade.maximo + " " + unidade.rotulo + "."));
            } else if (v.stripTrailingZeros().scale() > 1) {
                erros.add(new ApiError.FieldError("medidas." + e.getKey(), "Use no máximo uma casa decimal."));
            }
        }
        return alguma;
    }

    /** Uma casa decimal em tudo o que foi preenchido. */
    static Medidas arredondadas(Medidas medidas) {
        Map<String, BigDecimal> m = new LinkedHashMap<>();
        (medidas == null ? Medidas.VAZIAS : medidas).porCampo()
                .forEach((campo, v) -> m.put(campo, v == null ? null : v.setScale(1, RoundingMode.UNNECESSARY)));
        return Medidas.de(m);
    }

    static String limpa(String observacao) {
        return observacao == null || observacao.isBlank() ? null : observacao.strip();
    }

    /** Só depois de {@link #problemas} vazio. */
    static Valida normalizar(AvaliacaoRequest r) {
        return new Valida(r.data(), arredondadas(r.medidas()), limpa(r.observacao()), unidadeDe(r));
    }
}
