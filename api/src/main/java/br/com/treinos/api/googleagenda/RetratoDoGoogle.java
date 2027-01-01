package br.com.treinos.api.googleagenda;

import br.com.treinos.api.agenda.EventoDeForaService.Quando;
import br.com.treinos.api.agenda.TipoDeRecorrencia;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.web.Fuso;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.time.temporal.ChronoUnit;
import java.time.temporal.Temporal;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;

/**
 * O retrato de um evento, igual para o que o app envia e para o que o Google devolve: é por ele que se sabe o que mudou e de
 * que lado (e que o que o app mandou não volta como novidade). Título e local ficam só como hash. Também lê a regra de
 * repetição do Google e diz o que o app sabe representar.
 */
record RetratoDoGoogle(String titulo, String local, String quando) {

    private static final Map<String, DayOfWeek> DIAS = Map.of("MO", DayOfWeek.MONDAY, "TU", DayOfWeek.TUESDAY, "WE",
            DayOfWeek.WEDNESDAY, "TH", DayOfWeek.THURSDAY, "FR", DayOfWeek.FRIDAY, "SA", DayOfWeek.SATURDAY, "SU",
            DayOfWeek.SUNDAY);
    private static final Set<DayOfWeek> UTEIS = EnumSet.range(DayOfWeek.MONDAY, DayOfWeek.FRIDAY);
    private static final DateTimeFormatter DATA_E_HORA = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss");
    static final int DURACAO_MINIMA = 5;
    static final int DURACAO_MAXIMA = 1440;

    /** A repetição guardada é uma que o app não tem (ficaram as linhas do Google, não uma {@link Regra}). */
    boolean regraSemEquivalente() {
        return quando.contains("|") && !quando.contains("|Regra[");
    }

    static RetratoDoGoogle de(GoogleCliente.Evento e) {
        return de(e.titulo(), e.descricao(), e.local(), e.inicio(), e.fim(), e.recorrencia());
    }

    static RetratoDoGoogle de(GoogleCliente.Lido g) {
        return de(g.titulo(), null, g.local(), g.inicio(), g.fim(), g.recorrencia());
    }

    private static RetratoDoGoogle de(String titulo, String descricao, String local, Temporal inicio, Temporal fim,
                                      List<String> recorrencia) {
        String quando = inicio + "/" + fim;
        if (!recorrencia.isEmpty()) {
            quando += "|" + ler(recorrencia, inicio).map(Object::toString)
                    .orElseGet(() -> String.join(";", new TreeSet<>(recorrencia)));
        }
        return new RetratoDoGoogle(hash(titulo == null ? "" : titulo, descricao), hash(local == null ? "" : local, null), quando);
    }

    private static String hash(String a, String b) {
        return OpaqueTokenGenerator.hash(b == null ? a : a + "\n" + b);
    }

    /** O dia (de Brasília) de um início do Google. */
    static LocalDate dia(Temporal t) {
        return t instanceof LocalDate d ? d : ((Instant) t).atZone(Fuso.BRASILIA).toLocalDate();
    }

    /**
     * Horário e repetição como o app os guarda; vazio = o app não representa (mais de um dia, mais de 24 horas, menos de 5
     * minutos, intervalo, "segunda terça do mês" ou série em fuso que troca o dia).
     */
    static Optional<Quando> representavel(GoogleCliente.Lido g) {
        LocalDate data;
        java.time.LocalTime hora = null;
        Integer duracao = null;
        if (g.inicio() instanceof LocalDate d) {
            if (!d.plusDays(1).equals(g.fim())) {
                return Optional.empty();
            }
            data = d;
        } else {
            long minutos = ChronoUnit.MINUTES.between((Instant) g.inicio(), (Instant) g.fim());
            if (minutos < DURACAO_MINIMA || minutos > DURACAO_MAXIMA) {
                return Optional.empty();
            }
            ZonedDateTime aqui = ((Instant) g.inicio()).atZone(Fuso.BRASILIA);
            data = aqui.toLocalDate();
            hora = aqui.toLocalTime().truncatedTo(ChronoUnit.MINUTES);
            duracao = (int) minutos;
        }
        if (g.recorrencia().isEmpty()) {
            return Optional.of(avulso(data, hora, duracao));
        }
        if (hora != null && g.fuso() != null && !equivalente(g.fuso(), (Instant) g.inicio())) {
            return Optional.empty();
        }
        LocalDate dia = data;
        java.time.LocalTime h = hora;
        Integer minutos = duracao;
        return ler(g.recorrencia(), g.inicio()).map(r -> r.vezes() != null && r.vezes() < 2 ? avulso(dia, h, minutos)
                : new Quando(dia, h, minutos, r.tipo(), r.dias(), r.ate(), r.vezes(), r.fora()));
    }

    private static Quando avulso(LocalDate data, java.time.LocalTime hora, Integer duracao) {
        return new Quando(data, hora, duracao, TipoDeRecorrencia.NENHUMA, Set.of(), null, null, Set.of());
    }

    /** Fuso sem horário de verão pela frente e no mesmo dia de Brasília: a regra cai nos mesmos dias. */
    private static boolean equivalente(String fuso, Instant inicio) {
        if (fuso.equals(Fuso.BRASILIA.getId())) {
            return true;
        }
        try {
            ZoneId zona = ZoneId.of(fuso);
            return zona.getRules().nextTransition(Instant.now()) == null
                    && inicio.atZone(zona).toLocalDate().equals(inicio.atZone(Fuso.BRASILIA).toLocalDate());
        } catch (java.time.DateTimeException e) {
            return false;
        }
    }

    record Regra(TipoDeRecorrencia tipo, Set<DayOfWeek> dias, LocalDate ate, Integer vezes, Set<LocalDate> fora) { }

    /** Uma RRULE simples (com as EXDATE); vazio = algo que o app não tem (RDATE, INTERVAL, ordinal, duas regras). */
    static Optional<Regra> ler(List<String> linhas, Temporal inicio) {
        String regra = null;
        Set<LocalDate> fora = new TreeSet<>();
        try {
            for (String linha : linhas) {
                if (linha.startsWith("RRULE:") && regra == null) {
                    regra = linha.substring("RRULE:".length());
                } else if (linha.startsWith("EXDATE")) {
                    String[] partes = linha.split(":", 2);
                    for (String valor : partes[1].split(",")) {
                        fora.add(data(valor, inicio, false));
                    }
                } else {
                    return Optional.empty();
                }
            }
            return regra == null ? Optional.empty() : regra(regra, inicio, fora);
        } catch (RuntimeException e) {
            return Optional.empty();
        }
    }

    private static Optional<Regra> regra(String texto, Temporal inicio, Set<LocalDate> fora) {
        Map<String, String> p = new HashMap<>();
        for (String parte : texto.split(";")) {
            String[] kv = parte.split("=", 2);
            p.put(kv[0], kv[1]);
        }
        String freq = p.remove("FREQ");
        String intervalo = p.remove("INTERVAL");
        String ate = p.remove("UNTIL");
        String vezes = p.remove("COUNT");
        String byday = p.remove("BYDAY");
        p.remove("WKST");
        LocalDate dia = dia(inicio);
        String doMes = p.remove("BYMONTHDAY");
        String mes = p.remove("BYMONTH");
        if (!p.isEmpty() || (intervalo != null && !"1".equals(intervalo))
                || (doMes != null && !(("MONTHLY".equals(freq) || "YEARLY".equals(freq))
                && doMes.equals(String.valueOf(dia.getDayOfMonth()))))
                || (mes != null && !("YEARLY".equals(freq) && mes.equals(String.valueOf(dia.getMonthValue()))))
                || (byday != null && !"WEEKLY".equals(freq))) {
            return Optional.empty();
        }
        Set<DayOfWeek> dias = EnumSet.noneOf(DayOfWeek.class);
        TipoDeRecorrencia tipo = switch (freq) {
            case "DAILY" -> TipoDeRecorrencia.DIARIA;
            case "MONTHLY" -> TipoDeRecorrencia.MENSAL;
            case "YEARLY" -> TipoDeRecorrencia.ANUAL;
            case "WEEKLY" -> {
                if (byday == null) {
                    dias.add(dia.getDayOfWeek());
                } else {
                    for (String nome : byday.split(",")) {
                        DayOfWeek d = DIAS.get(nome);
                        if (d == null) {
                            throw new IllegalArgumentException();
                        }
                        dias.add(d);
                    }
                }
                yield dias.equals(UTEIS) ? TipoDeRecorrencia.DIAS_UTEIS : TipoDeRecorrencia.SEMANAL;
            }
            default -> null;
        };
        if (tipo == null) {
            return Optional.empty();
        }
        if (tipo != TipoDeRecorrencia.SEMANAL) {
            dias.clear();
        }
        return Optional.of(new Regra(tipo, dias, ate == null ? null : data(ate, inicio, true),
                vezes == null ? null : Integer.valueOf(vezes), fora));
    }

    /**
     * {@code yyyyMMdd}, {@code yyyyMMddTHHmmss[Z]}. Como "até", um instante antes do horário do evento vale o dia anterior.
     */
    private static LocalDate data(String valor, Temporal inicio, boolean ate) {
        if (valor.length() == 8) {
            return LocalDate.parse(valor, DateTimeFormatter.BASIC_ISO_DATE);
        }
        boolean utc = valor.endsWith("Z");
        LocalDateTime local = LocalDateTime.parse(utc ? valor.substring(0, valor.length() - 1) : valor, DATA_E_HORA);
        if (utc) {
            local = local.toInstant(ZoneOffset.UTC).atZone(Fuso.BRASILIA).toLocalDateTime();
        }
        if (ate && inicio instanceof Instant i && local.toLocalTime().isBefore(i.atZone(Fuso.BRASILIA).toLocalTime())) {
            return local.toLocalDate().minusDays(1);
        }
        return local.toLocalDate();
    }
}
