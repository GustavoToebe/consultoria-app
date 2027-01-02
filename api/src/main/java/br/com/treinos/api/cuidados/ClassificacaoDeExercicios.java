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
 * Regiões e marcas de cada exercício do sistema, pelo nome ({@code regioes/classificacao.json}, gerado por
 * {@code scripts/catalogo/gerar_regioes.py}). É <b>classificação técnica</b>: nunca apresentar como conferida por um
 * profissional. Quem não está aqui tem as regiões não informadas.
 */
@Component
class ClassificacaoDeExercicios {

    record Regioes(Set<Regiao> principais, Set<Regiao> apoio, Set<String> marcas) {
    }

    record Arquivo(String versao, String origem, Map<String, Regioes> exercicios) {
    }

    private final Map<String, Regioes> porNome;

    ClassificacaoDeExercicios(JsonMapper json) throws IOException {
        try (InputStream entrada = new ClassPathResource("regioes/classificacao.json").getInputStream()) {
            porNome = json.readValue(entrada, Arquivo.class).exercicios().entrySet().stream()
                    .collect(Collectors.toUnmodifiableMap(e -> CruzamentoDeAlergenos.chave(e.getKey()), Map.Entry::getValue));
        }
    }

    /** Nulo: regiões não informadas. */
    Regioes de(String nome) {
        return porNome.get(CruzamentoDeAlergenos.chave(nome));
    }

    Set<String> nomes() {
        return porNome.keySet();
    }
}
