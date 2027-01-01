package br.com.treinos.api.googleagenda;

import org.junit.jupiter.api.Test;
import org.springframework.boot.context.properties.bind.BindException;
import org.springframework.boot.context.properties.bind.Binder;
import org.springframework.boot.context.properties.source.MapConfigurationPropertySource;
import org.springframework.boot.env.YamlPropertySourceLoader;
import org.springframework.core.env.MapPropertySource;
import org.springframework.core.env.StandardEnvironment;
import org.springframework.core.io.ClassPathResource;

import java.io.IOException;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** A chave e a lista como chegam das variáveis de ambiente. */
class GoogleAgendaOutrasPropertiesTest {

    private static final UUID TESTE = UUID.randomUUID();
    private static final UUID OUTRA = UUID.randomUUID();

    private static GoogleAgendaOutrasProperties de(String habilitado, String consultorias) {
        return new Binder(new MapConfigurationPropertySource(Map.of("treinos.google-agenda.outras.habilitado", habilitado,
                "treinos.google-agenda.outras.consultorias", consultorias)))
                .bindOrCreate("treinos.google-agenda.outras", GoogleAgendaOutrasProperties.class);
    }

    @Test
    void listaVaziaOuAusenteNaoLiberaNinguem() {
        assertThat(de("false", "").liberadaPara(TESTE)).isFalse();
        assertThat(new GoogleAgendaOutrasProperties(false, null).liberadaPara(TESTE)).isFalse();
    }

    @Test
    void comAChaveDesligadaSoAsDaLista() {
        GoogleAgendaOutrasProperties lista = de("false", " " + TESTE + " ,");
        assertThat(lista.liberadaPara(TESTE)).isTrue();
        assertThat(lista.liberadaPara(OUTRA)).isFalse();
        assertThat(de("true", "").liberadaPara(OUTRA)).isTrue();
    }

    /** Os nomes das variáveis como o application.yml os lê; id malformado impede a subida. */
    @Test
    void asVariaveisDoAmbienteChegamPeloApplicationYml() throws IOException {
        assertThat(doYml(Map.of("TREINOS_GOOGLE_AGENDA_OUTRAS_CONSULTORIAS", TESTE + "," + OUTRA)).consultorias())
                .containsExactlyInAnyOrder(TESTE, OUTRA);
        assertThat(doYml(Map.of("TREINOS_GOOGLE_AGENDA_OUTRAS_HABILITADO", "true")).habilitado()).isTrue();
        GoogleAgendaOutrasProperties semNada = doYml(Map.of());
        assertThat(semNada.habilitado()).isFalse();
        assertThat(semNada.consultorias()).isEmpty();
        assertThatThrownBy(() -> doYml(Map.of("TREINOS_GOOGLE_AGENDA_OUTRAS_CONSULTORIAS", "nao-e-um-id")))
                .isInstanceOf(BindException.class);
    }

    private static GoogleAgendaOutrasProperties doYml(Map<String, Object> variaveis) throws IOException {
        var ambiente = new StandardEnvironment();
        ambiente.getPropertySources().addFirst(new MapPropertySource("variaveis", variaveis));
        new YamlPropertySourceLoader().load("yml", new ClassPathResource("application.yml"))
                .forEach(ambiente.getPropertySources()::addLast);
        return Binder.get(ambiente).bindOrCreate("treinos.google-agenda.outras", GoogleAgendaOutrasProperties.class);
    }
}
