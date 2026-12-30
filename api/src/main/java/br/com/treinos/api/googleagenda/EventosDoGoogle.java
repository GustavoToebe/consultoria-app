package br.com.treinos.api.googleagenda;

import br.com.treinos.api.agenda.RecorrenciaDeEvento;
import br.com.treinos.api.agenda.TipoDeRecorrencia;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Compromisso;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Excecao;
import br.com.treinos.api.googleagenda.GoogleAgendaRepositorio.Serie;
import br.com.treinos.api.web.Fuso;

import java.time.LocalDate;
import java.time.LocalTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.temporal.Temporal;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.stream.Collectors;

/**
 * O único ponto que monta o que sai do app. Compromisso e retorno vão só com o tipo, nunca nome, observação ou contato; o
 * evento pessoal leva o título escrito, a menos que a opção esteja desligada (aí quem chama o tira e vai "Compromisso").
 * A série de um evento pessoal vai como uma regra do Google (RRULE); a ocorrência cancelada ou remarcada vira data de
 * exceção (EXDATE) e a remarcada vai como um evento à parte.
 */
final class EventosDoGoogle {

    private static final String[] DIAS = {"MO", "TU", "WE", "TH", "FR", "SA", "SU"};
    private static final DateTimeFormatter DATA = DateTimeFormatter.BASIC_ISO_DATE;
    private static final DateTimeFormatter DATA_E_HORA = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss");

    private EventosDoGoogle() { }

    static GoogleCliente.Evento compromisso(String id, Compromisso k) {
        String titulo = switch (k.tipo()) {
            case "CONSULTA" -> "Consulta";
            case "RETORNO" -> "Retorno";
            case "AVALIACAO" -> "Avaliação";
            default -> "Compromisso";
        };
        return new GoogleCliente.Evento(id, titulo, k.local(), k.link() == null ? null : "Link da chamada: " + k.link(),
                k.inicio(), k.fim(), List.of());
    }

    /** Evento pessoal, avulso ou a série inteira. */
    static GoogleCliente.Evento serie(String id, Serie s, List<Excecao> excecoes) {
        return pessoal(id, s.titulo(), s.data(), s.hora(), s.duracao(), s.local(), regra(s, excecoes));
    }

    /**
     * A série ainda tem ocorrência a mostrar? Com todas excluídas ou remarcadas, o evento da série sai do Google (as
     * remarcadas vão por conta própria).
     */
    static boolean temOcorrencia(Serie s, List<Excecao> excecoes) {
        if ("NENHUMA".equals(s.recorrencia())) {
            return true;
        }
        Set<LocalDate> fora = excecoes.stream().filter(EventosDoGoogle::foraDaSerie).map(Excecao::dataOriginal)
                .collect(Collectors.toSet());
        return RecorrenciaDeEvento.sobra(s.data(), TipoDeRecorrencia.valueOf(s.recorrencia()), s.dias(), s.ate(), s.vezes(),
                fora);
    }

    /** Uma ocorrência remarcada: campo nulo herda da série e local vazio apaga (como {@code EventoAgendaService}). */
    static GoogleCliente.Evento ocorrencia(String id, Serie s, Excecao x) {
        boolean diaInteiro = x.diaInteiro() != null ? x.diaInteiro() : s.hora() == null;
        String local = x.local() == null ? s.local() : x.local().isEmpty() ? null : x.local();
        return pessoal(id, x.titulo() != null ? x.titulo() : s.titulo(), x.dataNova() != null ? x.dataNova() : x.dataOriginal(),
                diaInteiro ? null : x.hora() != null ? x.hora() : s.hora(),
                x.duracao() != null ? x.duracao() : s.duracao(), local, List.of());
    }

    /** O retorno só tem data: vai como dia inteiro, sem local nem link. */
    static GoogleCliente.Evento retorno(String id, LocalDate data) {
        return new GoogleCliente.Evento(id, "Retorno", null, null, data, data.plusDays(1), List.of());
    }

    /** A ocorrência mudou algo que vai ao Google? Descrição não conta; o título só quando ele vai (senão já veio tirado). */
    static boolean muda(Excecao x) {
        return !x.cancelada() && (x.dataNova() != null || x.diaInteiro() != null || x.hora() != null || x.duracao() != null
                || x.local() != null || x.titulo() != null);
    }

    /** Excluída ou remarcada: a data sai da série. */
    private static boolean foraDaSerie(Excecao x) {
        return x.cancelada() || muda(x);
    }

    private static GoogleCliente.Evento pessoal(String id, String titulo, LocalDate data, LocalTime hora, Integer duracao,
                                                String local, List<String> recorrencia) {
        Temporal inicio = data;
        Temporal fim = data.plusDays(1);
        if (hora != null && duracao != null) {
            inicio = data.atTime(hora).atZone(Fuso.BRASILIA).toInstant();
            fim = data.atTime(hora).atZone(Fuso.BRASILIA).toInstant().plusSeconds(duracao * 60L);
        }
        return new GoogleCliente.Evento(id, titulo == null ? "Compromisso" : titulo, local, null, inicio, fim, recorrencia);
    }

    static List<String> regra(Serie s, List<Excecao> excecoes) {
        if ("NENHUMA".equals(s.recorrencia())) {
            return List.of();
        }
        StringBuilder regra = new StringBuilder("RRULE:FREQ=").append(switch (s.recorrencia()) {
            case "DIARIA" -> "DAILY";
            case "MENSAL" -> "MONTHLY";
            case "ANUAL" -> "YEARLY";
            case "DIAS_UTEIS" -> "WEEKLY;BYDAY=MO,TU,WE,TH,FR";
            default -> "WEEKLY;BYDAY=" + dias(s.dias());
        });
        if (s.ate() != null) {
            regra.append(";UNTIL=").append(s.hora() == null ? DATA.format(s.ate()) : DATA_E_HORA.format(
                    s.ate().atTime(23, 59, 59).atZone(Fuso.BRASILIA).withZoneSameInstant(ZoneOffset.UTC)) + "Z");
        }
        if (s.vezes() != null) {
            regra.append(";COUNT=").append(s.vezes());
        }
        List<String> linhas = new ArrayList<>(List.of(regra.toString()));
        for (Excecao x : excecoes) {
            if (foraDaSerie(x)) {
                linhas.add(s.hora() == null ? "EXDATE;VALUE=DATE:" + DATA.format(x.dataOriginal())
                        : "EXDATE;TZID=" + Fuso.BRASILIA.getId() + ":" + DATA_E_HORA.format(x.dataOriginal().atTime(s.hora())));
            }
        }
        return linhas;
    }

    /** Máscara de 7 bits: bit 0 = segunda ... bit 6 = domingo. */
    private static String dias(int mascara) {
        List<String> nomes = new ArrayList<>();
        for (int i = 0; i < DIAS.length; i++) {
            if ((mascara & (1 << i)) != 0) {
                nomes.add(DIAS[i]);
            }
        }
        return String.join(",", nomes);
    }
}
