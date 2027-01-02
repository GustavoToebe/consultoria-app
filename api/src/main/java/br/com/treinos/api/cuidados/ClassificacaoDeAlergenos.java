package br.com.treinos.api.cuidados;

import br.com.treinos.api.cuidados.CuidadoSaude.Alergeno;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * O que cada alimento do sistema contém, pelo nome ({@code alergenos/classificacao.json}, gerado por
 * {@code scripts/catalogo/gerar_alergenos.py}). <b>Revisão por IA, sem nutricionista</b>: nunca apresentar como conferida por
 * um profissional. Só guarda os "Sim": quem não está aqui é "não conferido".
 */
@Component
class ClassificacaoDeAlergenos {

    record Arquivo(String versao, String origem, Map<String, List<Alergeno>> alimentos) {
    }

    private final Map<String, Set<Alergeno>> porNome;

    ClassificacaoDeAlergenos(JsonMapper json) throws IOException {
        try (InputStream entrada = new ClassPathResource("alergenos/classificacao.json").getInputStream()) {
            porNome = json.readValue(entrada, Arquivo.class).alimentos().entrySet().stream().collect(Collectors.toUnmodifiableMap(
                    e -> CruzamentoDeAlergenos.chave(e.getKey()), e -> Set.copyOf(e.getValue())));
        }
    }

    Set<Alergeno> de(String nome) {
        return porNome.getOrDefault(CruzamentoDeAlergenos.chave(nome), Set.of());
    }
}
