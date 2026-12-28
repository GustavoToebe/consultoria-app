package br.com.treinos.api.gamificacao.regras;

import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.MonthDay;
import java.time.temporal.ChronoUnit;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumMap;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.UUID;

/**
 * A regra inteira da gamificação (plano {@code gamificacao-ranks-e-emblemas-22-12}): pura, sem banco nem relógio. Recebe tudo o
 * que o aluno registrou e devolve o que <b>deveria existir</b>: o extrato de XP, as datas de cada contador e a sequência. Quem
 * grava só a diferença é o motor, então treino novo, treino reaberto, registro atrasado e carga inicial são o mesmo caminho.
 * Datas em Brasília; semana de segunda a domingo.
 */
public final class Calculo {

    public static final int XP_TREINO_COMPLETO = 10;
    public static final int XP_TREINO_PARCIAL = 5;
    public static final int XP_SEMANA_CUMPRIDA = 20;
    public static final int XP_RECORDE = 15;
    public static final int RECORDES_COM_XP_POR_DIA = 2;
    public static final int TETO_DE_DIAS_SEM_DIA_FIXO = 5;
    public static final int SEMANAS_POR_FOLGA = 8;
    public static final int MAXIMO_DE_FOLGAS = 2;
    public static final int DIAS_PARADO_DO_RETORNO = 21;
    /** A semana de exemplo das estimativas da explicação: 4 treinos completos, a semana cumprida e um recorde. */
    public static final int TREINOS_DA_SEMANA_DE_EXEMPLO = 4;
    public static final int XP_DA_SEMANA_DE_EXEMPLO =
            TREINOS_DA_SEMANA_DE_EXEMPLO * XP_TREINO_COMPLETO + XP_SEMANA_CUMPRIDA + XP_RECORDE;

    // Na temporada (plano temporadas): no máximo 100 por semana.
    public static final int XP_TREINOS_NA_SEMANA = 70;
    public static final int XP_RECORDE_NA_TEMPORADA = 5;
    public static final int RECORDES_COM_XP_POR_SEMANA = 2;
    public static final int XP_MAXIMO_NA_SEMANA =
            XP_TREINOS_NA_SEMANA + XP_SEMANA_CUMPRIDA + RECORDES_COM_XP_POR_SEMANA * XP_RECORDE_NA_TEMPORADA;
    public static final int XP_DA_SEMANA_DE_EXEMPLO_NA_TEMPORADA =
            XP_TREINOS_NA_SEMANA + XP_SEMANA_CUMPRIDA + XP_RECORDE_NA_TEMPORADA;

    private Calculo() {
    }

    /** {@code resultado} é {@code COMPLETA} ou {@code PARCIAL}. */
    public record Treino(LocalDate data, String resultado, UUID versaoId, UUID sessaoUid) {
    }

    /**
     * Os treinos previstos por uma versão do plano numa semana do plano: todas as sessões TREINO e as que têm dia fixo.
     * {@code diasFixos} = dias distintos da semana entre as de dia fixo (a meta da temporada, que conta um treino por dia).
     */
    public record SemanaDaVersao(Set<UUID> sessoes, Set<UUID> comDiaFixo, int diasFixos) {
        /** Uma sessão de dia fixo por dia. */
        public SemanaDaVersao(Set<UUID> sessoes, Set<UUID> comDiaFixo) {
            this(sessoes, comDiaFixo, comDiaFixo.size());
        }
    }

    /**
     * Período em que houve plano de treino; {@code fim} nulo = sem data para acabar. {@code versaoId} e {@code publicadoEm} dizem a
     * partir de quando a meta da semana é a desta versão (nulos: o período só conta na sequência).
     */
    public record Periodo(LocalDate inicio, LocalDate fim, UUID versaoId, LocalDate publicadoEm) {
        public Periodo(LocalDate inicio, LocalDate fim) {
            this(inicio, fim, null, null);
        }

        private LocalDate vigenteDesde() {
            return publicadoEm.isAfter(inicio) ? publicadoEm : inicio;
        }
    }

    public record Recorde(LocalDate data, String exercicio) {
    }

    /** Um registro de corrida, esteira ou caminhada com distância. */
    public record CardioAPe(LocalDate data, int metros) {
    }

    /** Uma pasta concluída pelo treinador. */
    public record Ciclo(LocalDate inicio, LocalDate fim, LocalDate concluidaEm) {
    }

    /**
     * @param versoes      por versão, as semanas do plano (uma só sem treino por semanas)
     * @param series       uma data por série feita
     * @param publicacao   dia da primeira publicação ou comentário; nulo = nunca
     * @param enquetes     um dia por enquete votada
     */
    public record Fatos(List<Treino> treinos, Map<UUID, List<SemanaDaVersao>> versoes, List<Periodo> planos, List<Recorde> recordes,
                        List<LocalDate> series, List<LocalDate> mobilidade, List<LocalDate> dieta, List<LocalDate> agua,
                        List<Ciclo> ciclos, List<LocalDate> atualizacoesNoPrazo, LocalDate publicacao, List<LocalDate> enquetes,
                        List<CardioAPe> cardios) {
    }

    public record Lancamento(String chave, String origem, int pontos, LocalDate data) {
    }

    public record Sequencia(int atual, int maior, int folgas) {
    }

    /**
     * @param lancamentos XP de treino, semana e recorde (o dos emblemas sai de quem os tem, {@link #lancamentoDo})
     * @param datas       por critério, a data de cada degrau do contador, em ordem
     */
    public record Resultado(List<Lancamento> lancamentos, Map<Criterio, List<LocalDate>> datas, Sequencia sequencia) {

        /** O dia em que o emblema foi ganho, ou nulo se ainda não. */
        public LocalDate ganhoEm(Emblema emblema) {
            List<LocalDate> degraus = datas.getOrDefault(emblema.criterio(), List.of());
            return degraus.size() >= emblema.alvo() ? degraus.get(emblema.alvo() - 1) : null;
        }

        /** Quanto falta andar: na sequência vale a atual, não a maior já feita. */
        public int progresso(Emblema emblema) {
            int feito = emblema.criterio() == Criterio.SEQUENCIA ? sequencia.atual()
                    : datas.getOrDefault(emblema.criterio(), List.of()).size();
            return Math.min(feito, emblema.alvo());
        }
    }

    public static Lancamento lancamentoDo(Emblema emblema, LocalDate data) {
        return new Lancamento("EMBLEMA:" + emblema.name(), "EMBLEMA", emblema.xp(), data);
    }

    public static Resultado calcular(Fatos f, LocalDate hoje) {
        Map<Criterio, List<LocalDate>> datas = new EnumMap<>(Criterio.class);
        List<Lancamento> lancamentos = new ArrayList<>();

        TreeMap<LocalDate, Integer> melhorDoDia = new TreeMap<>();
        f.treinos().forEach(t -> melhorDoDia.merge(t.data(), valor(t.resultado()), Math::max));
        melhorDoDia.forEach((dia, pontos) -> lancamentos.add(new Lancamento("TREINO:" + dia, "TREINO", pontos, dia)));
        List<LocalDate> dias = List.copyOf(melhorDoDia.keySet());
        datas.put(Criterio.DIAS_DE_TREINO, dias);

        List<LocalDate> cumpridas = semanasCumpridas(f);
        cumpridas.forEach(dia -> lancamentos.add(new Lancamento("SEMANA:" + segunda(dia), "SEMANA", XP_SEMANA_CUMPRIDA, dia)));
        datas.put(Criterio.SEMANAS_CUMPRIDAS, cumpridas.stream().sorted().toList());

        TreeMap<LocalDate, TreeSet<String>> recordes = new TreeMap<>();
        f.recordes().forEach(r -> recordes.computeIfAbsent(r.data(), k -> new TreeSet<>()).add(r.exercicio()));
        recordes.forEach((dia, exercicios) -> exercicios.stream().limit(RECORDES_COM_XP_POR_DIA)
                .forEach(e -> lancamentos.add(new Lancamento("RECORDE:" + dia + ":" + e, "RECORDE", XP_RECORDE, dia))));
        datas.put(Criterio.DIAS_DE_RECORDE, List.copyOf(recordes.keySet()));

        List<LocalDate> degrausDaSequencia = new ArrayList<>();
        Sequencia sequencia = sequencia(dias, f.planos(), hoje, degrausDaSequencia);
        datas.put(Criterio.SEQUENCIA, degrausDaSequencia);

        datas.put(Criterio.SERIES, ordenadas(f.series()));
        datas.put(Criterio.DIAS_DE_MOBILIDADE, distintas(f.mobilidade()));
        datas.put(Criterio.DIAS_DE_DIETA, distintas(f.dieta()));
        datas.put(Criterio.DIAS_DE_AGUA, distintas(f.agua()));
        datas.put(Criterio.CICLOS_FECHADOS, ciclosFechados(f.ciclos(), cumpridas));
        datas.put(Criterio.ATUALIZACOES_NO_PRAZO, ordenadas(f.atualizacoesNoPrazo()));
        datas.put(Criterio.PUBLICACOES, f.publicacao() == null ? List.of() : List.of(f.publicacao()));
        datas.put(Criterio.ENQUETES, ordenadas(f.enquetes()));
        datas.put(Criterio.MESES_DE_CASA, mesesDeCasa(dias));
        datas.put(Criterio.VOLTOU, voltou(dias));
        datas.put(Criterio.VIRADA, dias.stream().filter(d -> MonthDay.from(d).equals(MonthDay.of(12, 31))
                || MonthDay.from(d).equals(MonthDay.of(1, 1))).limit(1).toList());
        datas.put(Criterio.ANO_INTEIRO, anoInteiro(dias));
        // Cardio não entra em treino, semana nem XP: só nestes dois contadores.
        List<LocalDate> kmNumSo = new ArrayList<>();
        List<LocalDate> kmSomados = new ArrayList<>();
        long metros = 0;
        for (CardioAPe c : f.cardios().stream().sorted(Comparator.comparing(CardioAPe::data)).toList()) {
            metros += c.metros();
            while (kmNumSo.size() < c.metros() / 1000) {
                kmNumSo.add(c.data());
            }
            while (kmSomados.size() < metros / 1000) {
                kmSomados.add(c.data());
            }
        }
        datas.put(Criterio.KM_NUM_CARDIO, kmNumSo);
        datas.put(Criterio.KM_DE_CARDIO, kmSomados);
        return new Resultado(lancamentos, datas, sequencia);
    }

    /**
     * O XP de treino, semana e recorde pela regra da temporada, só de {@link Temporada#INICIO} em diante. Treinos: até 70 por semana,
     * proporcional à meta, arredondando o acumulado (um treino por dia, o melhor; parcial vale meio; além da meta, nada). Recorde: os
     * dois primeiros da semana.
     */
    public static List<Lancamento> daTemporada(Fatos f) {
        List<Lancamento> lancamentos = new ArrayList<>();
        TreeMap<LocalDate, List<Treino>> porSemana = new TreeMap<>();
        f.treinos().stream().filter(t -> !t.data().isBefore(Temporada.INICIO)).sorted(Comparator.comparing(Treino::data))
                .forEach(t -> porSemana.computeIfAbsent(segunda(t.data()), k -> new ArrayList<>()).add(t));
        List<Periodo> vigencias = f.planos().stream().filter(p -> p.versaoId() != null)
                .sorted(Comparator.comparing(Periodo::vigenteDesde)).toList();
        porSemana.forEach((segunda, semana) -> {
            List<SemanaDaVersao> previstas = previstas(f, vigencias, segunda, semana);
            int meta = previstas.stream().mapToInt(Calculo::meta).min().orElse(TETO_DE_DIAS_SEM_DIA_FIXO);
            TreeMap<LocalDate, Integer> meios = new TreeMap<>();
            semana.forEach(t -> meios.merge(t.data(), "COMPLETA".equals(t.resultado()) ? 2
                    : "PARCIAL".equals(t.resultado()) ? 1 : 0, Math::max));
            int feitos = 0;
            int pago = 0;
            for (Map.Entry<LocalDate, Integer> dia : meios.entrySet()) {
                feitos = Math.min(2 * meta, feitos + dia.getValue());
                // round(70 × feitos / (2 × meta)) em inteiros
                int ate = (XP_TREINOS_NA_SEMANA * feitos + meta) / (2 * meta);
                if (ate > pago) {
                    lancamentos.add(new Lancamento("TREINO:" + dia.getKey(), "TREINO", ate - pago, dia.getKey()));
                    pago = ate;
                }
            }
            // Plano trocado no meio da semana: os dias fixos das versões não se completam; valem os dias contra a menor meta.
            LocalDate cumprida = previstas.size() > 1
                    ? semana.stream().map(Treino::data).distinct().skip(meta - 1L).findFirst().orElse(null)
                    : cumpridaEm(semana, previstas);
            if (cumprida != null) {
                lancamentos.add(new Lancamento("SEMANA:" + segunda, "SEMANA", XP_SEMANA_CUMPRIDA, cumprida));
            }
        });
        Map<LocalDate, Integer> recordesDaSemana = new HashMap<>();
        f.recordes().stream().filter(r -> !r.data().isBefore(Temporada.INICIO))
                .sorted(Comparator.comparing(Recorde::data).thenComparing(Recorde::exercicio)).distinct()
                .filter(r -> recordesDaSemana.merge(segunda(r.data()), 1, Integer::sum) <= RECORDES_COM_XP_POR_SEMANA)
                .forEach(r -> lancamentos.add(new Lancamento("RECORDE:" + r.data() + ":" + r.exercicio(), "RECORDE",
                        XP_RECORDE_NA_TEMPORADA, r.data())));
        return lancamentos;
    }

    /**
     * As versões que dão a meta da semana: as treinadas e as vigentes em algum dia dela (plano trocado no meio: vale a menor).
     * Sem nenhuma com treino, a do último plano. shortcut: a vigência vai da publicação (ou do {@code inicio}) até a publicação
     * seguinte; plano agendado sem {@code inicio} conta desde a publicação.
     */
    private static List<SemanaDaVersao> previstas(Fatos f, List<Periodo> vigencias, LocalDate segunda, List<Treino> semana) {
        LocalDate domingo = segunda.plusDays(6);
        Set<UUID> versoes = new LinkedHashSet<>();
        semana.forEach(t -> versoes.add(t.versaoId()));
        for (int i = 0; i < vigencias.size(); i++) {
            LocalDate desde = vigencias.get(i).vigenteDesde();
            LocalDate ate = i + 1 < vigencias.size() ? vigencias.get(i + 1).vigenteDesde() : null;
            if (!desde.isAfter(domingo) && (ate == null || (ate.isAfter(segunda) && ate.isAfter(desde)))) {
                versoes.add(vigencias.get(i).versaoId());
            }
        }
        Set<UUID> feitas = new HashSet<>();
        semana.forEach(t -> feitas.add(t.sessaoUid()));
        List<SemanaDaVersao> previstas = comTreino(f, versoes, feitas);
        for (int i = vigencias.size() - 1; previstas.isEmpty() && i >= 0; i--) {
            if (!vigencias.get(i).vigenteDesde().isAfter(domingo)) {
                previstas = comTreino(f, List.of(vigencias.get(i).versaoId()), feitas);
            }
        }
        return previstas;
    }

    private static List<SemanaDaVersao> comTreino(Fatos f, Collection<UUID> versoes, Set<UUID> feitas) {
        return versoes.stream().map(v -> daSemana(f.versoes().getOrDefault(v, List.of()), feitas))
                .filter(w -> w != null && !w.sessoes().isEmpty()).toList();
    }

    private static int meta(SemanaDaVersao w) {
        return w.comDiaFixo().isEmpty() ? Math.min(w.sessoes().size(), TETO_DE_DIAS_SEM_DIA_FIXO) : w.diasFixos();
    }

    /** O dia do treino que fechou a semana, ou nulo. */
    private static LocalDate cumpridaEm(List<Treino> semana, List<SemanaDaVersao> previstas) {
        Set<UUID> feitas = new HashSet<>();
        Set<LocalDate> dias = new HashSet<>();
        for (Treino t : semana) {
            feitas.add(t.sessaoUid());
            dias.add(t.data());
            if (previstas.stream().anyMatch(w -> cumpre(w, feitas, dias.size()))) {
                return t.data();
            }
        }
        return null;
    }

    private static int valor(String resultado) {
        return "COMPLETA".equals(resultado) ? XP_TREINO_COMPLETO : "PARCIAL".equals(resultado) ? XP_TREINO_PARCIAL : 0;
    }

    private static LocalDate segunda(LocalDate dia) {
        return dia.with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
    }

    /**
     * O dia em que cada semana foi cumprida (uma por semana). Com dia fixo no plano: todas as sessões de dia fixo feitas, em
     * qualquer dia da semana. Sem dia fixo: tantos dias de treino quantas sessões o plano tem, até 5.
     */
    private static List<LocalDate> semanasCumpridas(Fatos f) {
        Map<LocalDate, List<Treino>> porSemana = new TreeMap<>();
        f.treinos().stream().sorted(Comparator.comparing(Treino::data))
                .forEach(t -> porSemana.computeIfAbsent(segunda(t.data()), k -> new ArrayList<>()).add(t));
        List<LocalDate> cumpridas = new ArrayList<>();
        for (List<Treino> semana : porSemana.values()) {
            Set<UUID> feitasNaSemana = new HashSet<>();
            semana.forEach(t -> feitasNaSemana.add(t.sessaoUid()));
            List<SemanaDaVersao> previstas = semana.stream().map(Treino::versaoId).distinct()
                    .map(v -> daSemana(f.versoes().getOrDefault(v, List.of()), feitasNaSemana))
                    .filter(w -> w != null && !w.sessoes().isEmpty()).toList();
            LocalDate cumprida = cumpridaEm(semana, previstas);
            if (cumprida != null) {
                cumpridas.add(cumprida);
            }
        }
        return cumpridas;
    }

    /** Treino por semanas: vale a semana do plano que mais tem sessões feitas nesta semana do calendário. */
    private static SemanaDaVersao daSemana(List<SemanaDaVersao> semanas, Set<UUID> feitas) {
        return semanas.stream()
                .max(Comparator.comparingLong(w -> feitas.stream().filter(w.sessoes()::contains).count()))
                .orElse(null);
    }

    private static boolean cumpre(SemanaDaVersao w, Set<UUID> feitas, int dias) {
        return w.comDiaFixo().isEmpty() ? dias >= Math.min(w.sessoes().size(), TETO_DE_DIAS_SEM_DIA_FIXO)
                : feitas.containsAll(w.comDiaFixo());
    }

    /**
     * Semanas seguidas com treino. A semana em andamento não quebra; semana sem plano não conta nem quebra; a cada 8 seguidas
     * ganha uma folga (guarda 2), gasta sozinha numa semana vazia. {@code degraus[k-1]} = dia em que chegou a k semanas.
     */
    private static Sequencia sequencia(List<LocalDate> dias, List<Periodo> planos, LocalDate hoje, List<LocalDate> degraus) {
        if (dias.isEmpty()) {
            return new Sequencia(0, 0, 0);
        }
        Map<LocalDate, LocalDate> primeiroDaSemana = new HashMap<>();
        dias.forEach(d -> primeiroDaSemana.merge(segunda(d), d, (a, b) -> a.isBefore(b) ? a : b));
        int atual = 0;
        int folgas = 0;
        LocalDate corrente = segunda(hoje);
        for (LocalDate s = segunda(dias.getFirst()); !s.isAfter(corrente); s = s.plusWeeks(1)) {
            LocalDate dia = primeiroDaSemana.get(s);
            if (dia != null) {
                atual++;
                if (atual % SEMANAS_POR_FOLGA == 0) {
                    folgas = Math.min(MAXIMO_DE_FOLGAS, folgas + 1);
                }
                if (atual > degraus.size()) {
                    degraus.add(dia);
                }
            } else if (!s.equals(corrente) && temPlano(planos, s)) {
                if (folgas > 0) {
                    folgas--;
                } else {
                    atual = 0;
                }
            }
        }
        return new Sequencia(atual, degraus.size(), folgas);
    }

    private static boolean temPlano(List<Periodo> planos, LocalDate segunda) {
        LocalDate domingo = segunda.plusDays(6);
        return planos.stream().anyMatch(p -> !p.inicio().isAfter(domingo) && (p.fim() == null || !p.fim().isBefore(segunda)));
    }

    /** Pastas concluídas com 80% ou mais das semanas cumpridas. Sem início ou fim não dá para contar as semanas: fica de fora. */
    private static List<LocalDate> ciclosFechados(List<Ciclo> ciclos, List<LocalDate> cumpridas) {
        Set<LocalDate> semanas = new HashSet<>();
        cumpridas.forEach(d -> semanas.add(segunda(d)));
        List<LocalDate> fechados = new ArrayList<>();
        for (Ciclo c : ciclos) {
            if (c.inicio() == null || c.fim() == null || c.concluidaEm() == null) {
                continue;
            }
            LocalDate ate = c.fim().isBefore(c.concluidaEm()) ? c.fim() : c.concluidaEm();
            if (ate.isBefore(c.inicio())) {
                continue;
            }
            long total = ChronoUnit.WEEKS.between(segunda(c.inicio()), segunda(ate)) + 1;
            long feitas = segunda(c.inicio()).datesUntil(segunda(ate).plusDays(1), java.time.Period.ofWeeks(1))
                    .filter(semanas::contains).count();
            if (feitas * 5 >= total * 4) {
                fechados.add(c.concluidaEm());
            }
        }
        return ordenadas(fechados);
    }

    /** O degrau m é o primeiro treino feito m meses (ou mais) depois do primeiro: só conta quem continua treinando. */
    private static List<LocalDate> mesesDeCasa(List<LocalDate> dias) {
        List<LocalDate> meses = new ArrayList<>();
        for (LocalDate d : dias) {
            while (!d.isBefore(dias.getFirst().plusMonths(meses.size() + 1L))) {
                meses.add(d);
            }
        }
        return meses;
    }

    private static List<LocalDate> voltou(List<LocalDate> dias) {
        for (int i = 1; i < dias.size(); i++) {
            if (ChronoUnit.DAYS.between(dias.get(i - 1), dias.get(i)) >= DIAS_PARADO_DO_RETORNO) {
                return List.of(dias.get(i));
            }
        }
        return List.of();
    }

    private static List<LocalDate> anoInteiro(List<LocalDate> dias) {
        Map<Integer, Set<Integer>> meses = new HashMap<>();
        for (LocalDate d : dias) {
            Set<Integer> doAno = meses.computeIfAbsent(d.getYear(), k -> new HashSet<>());
            if (doAno.add(d.getMonthValue()) && doAno.size() == 12) {
                return List.of(d);
            }
        }
        return List.of();
    }

    private static List<LocalDate> ordenadas(Collection<LocalDate> datas) {
        return datas.stream().sorted().toList();
    }

    private static List<LocalDate> distintas(Collection<LocalDate> datas) {
        return datas.stream().distinct().sorted().toList();
    }
}
