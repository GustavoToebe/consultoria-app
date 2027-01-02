package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Regiao;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * Regiões e marcas de cada exercício e movimento de mobilidade do sistema, pelo nome ({@code regioes/classificacao.json}, gerado por
 * {@code scripts/catalogo/gerar_regioes.py}). É <b>classificação técnica</b>: nunca apresentar como conferida por um
 * profissional. Quem não está aqui tem as regiões não informadas.
 */
@Component
class ClassificacaoDeExercicios {

    record Regioes(Set<Regiao> principais, Set<Regiao> apoio, Set<String> marcas) {
    }

    record Arquivo(String versao, String origem, Map<String, Regioes> exercicios, Map<String, Regioes> mobilidade) {
    }

    private final Map<String, Regioes> porNome;
    private final Map<String, Regioes> daMobilidade;

    ClassificacaoDeExercicios(JsonMapper json) throws IOException {
        try (InputStream entrada = new ClassPathResource("regioes/classificacao.json").getInputStream()) {
            Arquivo arquivo = json.readValue(entrada, Arquivo.class);
            porNome = porChave(arquivo.exercicios());
            daMobilidade = porChave(arquivo.mobilidade());
        }
    }

    private static Map<String, Regioes> porChave(Map<String, Regioes> nomes) {
        return nomes.entrySet().stream()
                .collect(Collectors.toUnmodifiableMap(e -> CruzamentoDeAlergenos.chave(e.getKey()), Map.Entry::getValue));
    }

    /** O movimento da mobilidade pelo nome (os da biblioteca do app); nulo: escrito à mão, regiões não informadas. */
    Regioes deMobilidade(String nome) {
        return nome == null ? null : daMobilidade.get(CruzamentoDeAlergenos.chave(nome));
    }

    Set<String> movimentos() {
        return daMobilidade.keySet();
    }

    /** Nulo: regiões não informadas. */
    Regioes de(String nome) {
        return porNome.get(CruzamentoDeAlergenos.chave(nome));
    }

    Set<String> nomes() {
        return porNome.keySet();
    }
}
