package br.com.treinos.api.googleagenda;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * "Mostrar minhas outras agendas" (só leitura). Desligada por padrão e sempre dependente de
 * {@code TREINOS_GOOGLE_AGENDA_HABILITADO}: vale para todos com {@code TREINOS_GOOGLE_AGENDA_OUTRAS_HABILITADO=true} ou, com ela
 * desligada, só para as consultorias de {@code TREINOS_GOOGLE_AGENDA_OUTRAS_CONSULTORIAS} (ids separados por vírgula; vazia ou
 * ausente = ninguém). Fora disso as rotas respondem 503 e o Google não recebe pedido dos escopos de leitura.
 */
@ConfigurationProperties("treinos.google-agenda.outras")
public record GoogleAgendaOutrasProperties(boolean habilitado, Set<UUID> consultorias) {

    public GoogleAgendaOutrasProperties {
        // Vírgula sobrando vira item nulo na conversão.
        consultorias = consultorias == null ? Set.of()
                : consultorias.stream().filter(Objects::nonNull).collect(Collectors.toUnmodifiableSet());
    }

    boolean liberadaPara(UUID consultoriaId) {
        return habilitado || consultorias.contains(consultoriaId);
    }
}
