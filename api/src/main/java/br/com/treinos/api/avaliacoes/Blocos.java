package br.com.treinos.api.avaliacoes;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.fotos.VistaDaFoto;

import java.net.URI;
import java.net.URISyntaxException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** O que um formulário pede (perímetros, vistas, unidade, instruções e vídeo): a mesma regra na configuração e na coleta. */
final class Blocos {

    static final int INSTRUCOES_MAXIMO = 1000;
    static final int VIDEO_MAXIMO = 500;

    private Blocos() { }

    record Validos(List<String> medidas, List<VistaDaFoto> vistas, Unidade unidade, String instrucoes, String videoUrl) { }

    static String juntar(List<String> chaves) {
        return String.join(",", chaves);
    }

    static List<String> separar(String chaves) {
        return chaves == null || chaves.isBlank() ? List.of() : Arrays.asList(chaves.split(","));
    }

    /**
     * Confere e normaliza (ordem do catálogo, sem repetir). {@code exigirAlgo}: a coleta precisa pedir pelo menos uma medida ou
     * foto; a configuração, pelo menos uma medida. Problemas vão para {@code erros}.
     */
    static Validos validar(List<String> medidas, List<VistaDaFoto> vistas, Unidade unidade, String instrucoes, String videoUrl,
                           boolean aceitaSoFotos, List<ApiError.FieldError> erros) {
        List<String> m = medidas == null ? List.of() : medidas;
        List<VistaDaFoto> v = vistas == null ? List.of() : vistas;
        if (m.stream().anyMatch(c -> c == null || !Medidas.CAMPOS.contains(c))) {
            erros.add(new ApiError.FieldError("medidas", "Há uma medida que não existe."));
        }
        if (v.stream().anyMatch(java.util.Objects::isNull)) {
            erros.add(new ApiError.FieldError("vistas", "Há uma vista que não existe."));
        }
        List<String> ordenadas = Medidas.CAMPOS.stream().filter(m::contains).toList();
        List<VistaDaFoto> vistasOrdenadas = Arrays.stream(VistaDaFoto.values()).filter(v::contains).toList();
        if (ordenadas.isEmpty() && (!aceitaSoFotos || vistasOrdenadas.isEmpty())) {
            erros.add(new ApiError.FieldError("medidas", aceitaSoFotos ? "Peça ao menos uma medida ou foto." : "Escolha ao menos uma medida."));
        }
        String texto = ValidacaoDaAvaliacao.limpa(instrucoes);
        if (texto != null && texto.length() > INSTRUCOES_MAXIMO) {
            erros.add(new ApiError.FieldError("instrucoes", "Use no máximo " + INSTRUCOES_MAXIMO + " caracteres."));
        }
        String video = ValidacaoDaAvaliacao.limpa(videoUrl);
        if (video != null && !linkSeguro(video)) {
            erros.add(new ApiError.FieldError("videoUrl", "Informe um link que comece com https://."));
        }
        return new Validos(ordenadas, vistasOrdenadas, unidade == null ? Unidade.CM : unidade, texto, video);
    }

    private static boolean linkSeguro(String link) {
        if (link.length() > VIDEO_MAXIMO) {
            return false;
        }
        try {
            URI u = new URI(link);
            return "https".equalsIgnoreCase(u.getScheme()) && u.getHost() != null && u.getUserInfo() == null;
        } catch (URISyntaxException e) {
            return false;
        }
    }

    static List<ApiError.FieldError> erros() {
        return new ArrayList<>();
    }
}
