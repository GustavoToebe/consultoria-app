package br.com.treinos.api.consultoria;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.Esforco;
import br.com.treinos.api.treino.ConteudoTreino.Tecnica;
import br.com.treinos.api.web.Buscas;

import java.math.BigDecimal;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Metodologia: as regras de série de um plano de treino (modelo {@code METODOLOGIA}, copiada em
 * {@code ConteudoTreino.metodologia}). Cada tipo de série tem um código estável (o que a série grava), um nome exibido e
 * um papel fixo (aquecimento, preparação, trabalho, pós-trabalho ou outro), e carrega as próprias regras: faixa de
 * repetições, carga e esforço padrão, a regra de percentuais por
 * quantidade (só preparação: 3 FS = 50/70/85–90) e a explicação que o aluno lê. As técnicas (rest pause, cluster,
 * drop-set, myo-reps, partial reps e forced reps) e as combinações de exercícios (superset, circuito...) são fixas; a
 * metodologia dá a cada uma o nome exibido, a explicação e, nas técnicas, os valores padrão. A metodologia só preenche
 * padrões no editor (ao criar a série ou trocar o tipo): o aluno, o PDF e o validador leem os números gravados na série e
 * usam a metodologia só para nomes e explicações. Percentual é sempre da carga da série de trabalho (WS); 1RM não existe.
 */
public record ConfiguracaoConsultoria(
        List<TipoDeSerie> tipos,
        List<TecnicaDaMetodologia> tecnicas,
        List<Combinacao> combinacoes,
        BigDecimal arredondamentoKg,
        String instrucoesTreino,
        String rodapePdf,
        @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
        RegraDeProgressao regraDeProgressao
) {

    /** Quando o app sugere subir a carga. Ausente (metodologia antiga) = {@link #ATINGIR_TOPO}. */
    public enum RegraDeProgressao { ATINGIR_TOPO, ULTRAPASSAR_FAIXA, SUPERAR_VOLUME }

    public ConfiguracaoConsultoria(List<TipoDeSerie> tipos, List<TecnicaDaMetodologia> tecnicas,
                                   List<Combinacao> combinacoes, BigDecimal arredondamentoKg, String instrucoesTreino,
                                   String rodapePdf) {
        this(tipos, tecnicas, combinacoes, arredondamentoKg, instrucoesTreino, rodapePdf, null);
    }

    public RegraDeProgressao regraDeProgressaoEfetiva() {
        return regraDeProgressao == null ? RegraDeProgressao.ATINGIR_TOPO : regraDeProgressao;
    }

    /** Para que a série serve. Decide a carga/esforço sugeridos no editor e qual tipo dá nome ao "% da WS". */
    public enum Papel { AQUECIMENTO, PREPARACAO, TRABALHO, POS_TRABALHO, OUTRO }

    /** Faixa de repetições de um tipo de série (mínima e máxima; iguais = número fixo, como "3x3"). */
    public record Repeticoes(Integer min, Integer max) { }

    /** Faixa de percentual da WS; máximo nulo = valor único ("85%"), senão "85 a 90%". */
    public record Faixa(Integer min, Integer max) { }

    /**
     * Um tipo de série. {@code codigo} (até 30, {@code [A-Z0-9_]}, único na metodologia) é o que a série grava; {@code nome} é
     * o exibido. {@code cargaPadrao} e {@code esforcoPadrao} são o que o editor sugere ao criar a série;
     * {@code regraPercentuais} (só {@code PREPARACAO}): chave = quantas séries de preparação há no exercício
     * ("1" a "10"), valor = o percentual de cada uma, em ordem. {@code explicacao} é o que o aluno lê ao tocar no tipo.
     * {@code cor} (opcional, {@code #RRGGBB}) é a cor escolhida pelo treinador; a chave sai do JSON quando nula, porque o
     * pacote offline dos apps já instalados recusa chave desconhecida.
     */
    public record TipoDeSerie(String codigo, String nome, Papel papel, Repeticoes repeticoes, Carga cargaPadrao,
                              Esforco esforcoPadrao, Map<String, List<Faixa>> regraPercentuais,
                              String explicacao,
                              @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                              Boolean somenteGuia,
                              @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL)
                              String cor) {

        /** Aquecimento não leva esforço (decisão de 23/12): o padrão gravado antes dela some na leitura. */
        public TipoDeSerie {
            esforcoPadrao = papel == Papel.AQUECIMENTO ? null : esforcoPadrao;
        }

        public TipoDeSerie(String codigo, String nome, Papel papel, Repeticoes repeticoes, Carga cargaPadrao,
                           Esforco esforcoPadrao, Map<String, List<Faixa>> regraPercentuais, String explicacao) {
            this(codigo, nome, papel, repeticoes, cargaPadrao, esforcoPadrao, regraPercentuais, explicacao, null, null);
        }

        public TipoDeSerie(String codigo, String nome, Papel papel, Repeticoes repeticoes, Carga cargaPadrao,
                           Esforco esforcoPadrao, Map<String, List<Faixa>> regraPercentuais, String explicacao,
                           Boolean somenteGuia) {
            this(codigo, nome, papel, repeticoes, cargaPadrao, esforcoPadrao, regraPercentuais, explicacao, somenteGuia, null);
        }

        /** Aquecimento e preparação são só guia por padrão (sem registro de carga); {@code false} pede o registro. */
        public boolean somenteGuiaEfetivo() {
            return (papel == Papel.AQUECIMENTO || papel == Papel.PREPARACAO) && !Boolean.FALSE.equals(somenteGuia);
        }
    }

    /** O que a metodologia diz de uma técnica fixa: nome exibido ("Muscle Round"), explicação e padrão parcial. */
    public record TecnicaDaMetodologia(String tipo, String nome, String explicacao, Tecnica padrao) { }

    /** O que a metodologia diz de uma combinação de exercícios fixa: nome exibido e explicação. */
    public record Combinacao(String tipo, String nome, String explicacao) { }

    public ConfiguracaoConsultoria {
        tipos = tipos == null ? List.of() : tipos;
        tecnicas = tecnicas == null ? List.of() : tecnicas;
        combinacoes = combinacoes == null ? List.of() : combinacoes;
    }

    private static final Set<BigDecimal> ARREDONDAMENTOS = Set.of(new BigDecimal("0.25"), new BigDecimal("0.5"),
            BigDecimal.ONE, new BigDecimal("2.5"));

    /** Código de um tipo de série: letras maiúsculas, dígitos e sublinhado, de 1 a 30. Espelho em {@code dominio/tiposDeSerie.ts}. */
    private static final Pattern CODIGO_DO_TIPO = Pattern.compile("[A-Z0-9_]{1,30}");

    /** Cor de um tipo de série: {@code #RRGGBB}. Espelho em {@code dominio/coresDeSerie.ts}. */
    private static final Pattern COR_DO_TIPO = Pattern.compile("#[0-9A-Fa-f]{6}");

    /** Nomes que são técnica, não tipo de série, na forma de {@link #chaveDeTipo}. Espelho em {@code dominio/tiposDeSerie.ts}. */
    public static final Set<String> NOMES_DE_TECNICA = Set.of("cluster", "rest pause", "restpause", "drop set", "dropset",
            "myo reps", "myoreps", "partial reps", "partialreps", "forced reps", "forcedreps", "negativa", "super slow",
            "superslow", "21s", "piramide crescente", "piramidecrescente", "piramide decrescente", "piramidedecrescente",
            "piramide truncada", "piramidetruncada", "dupla progressao", "duplaprogressao", "gvt", "gvt (10×10)",
            "gvt (10x10)", "gvt 10x10", "fst 7", "fst7", "especializacao", "emom");

    /** Nomes que são combinação de exercícios, não tipo de série, na forma de {@link #chaveDeTipo}. */
    public static final Set<String> NOMES_DE_COMBINACAO = Set.of("superset", "super set", "agonista antagonista",
            "agonistaantagonista", "tri set", "triset", "giant set", "giantset", "circuito", "pre exaustao",
            "preexaustao", "pos exaustao", "posexaustao");

    /** Nome do primeiro tipo de trabalho: dá nome ao "% da WS" no editor e no painel do aluno. */
    public String tipoTrabalho() {
        return tipos.stream().filter(t -> t != null && t.papel() == Papel.TRABALHO && t.nome() != null)
                .map(t -> t.nome().trim()).findFirst().orElse(null);
    }

    /** Código do primeiro tipo de trabalho (o que a série de trabalho grava em {@code tipo}). */
    public String codigoTrabalho() {
        return tipos.stream().filter(t -> t != null && t.papel() == Papel.TRABALHO && t.codigo() != null)
                .map(t -> t.codigo().trim()).findFirst().orElse(null);
    }

    /** Tipo pelo código (sem espaços nas pontas), ou {@code null}. */
    public TipoDeSerie tipoPorCodigo(String codigo) {
        if (codigo == null) {
            return null;
        }
        String procurado = codigo.trim();
        return tipos.stream().filter(t -> t != null && t.codigo() != null && t.codigo().trim().equals(procurado))
                .findFirst().orElse(null);
    }

    /** Tipo pelo nome exibido (sem espaços nas pontas), ou {@code null}. */
    public TipoDeSerie tipo(String nome) {
        if (nome == null) {
            return null;
        }
        String procurado = nome.trim();
        return tipos.stream().filter(t -> t != null && t.nome() != null && t.nome().trim().equals(procurado))
                .findFirst().orElse(null);
    }

    /** O que a metodologia diz da técnica ({@code REST_PAUSE}, {@code CLUSTER}...), ou {@code null}. */
    public TecnicaDaMetodologia tecnica(String tipo) {
        return tecnicas.stream().filter(t -> t != null && t.tipo() != null && t.tipo().equals(tipo)).findFirst()
                .orElse(null);
    }

    /** O que a metodologia diz da combinação ({@code SUPERSET}, {@code CIRCUITO}...), ou {@code null}. */
    public Combinacao combinacao(String tipo) {
        return combinacoes.stream().filter(c -> c != null && c.tipo() != null && c.tipo().equals(tipo)).findFirst()
                .orElse(null);
    }

    /** A mesma metodologia sem a cor escolhida em cada tipo (pacote do aluno com a chave desligada). */
    public ConfiguracaoConsultoria semCoresDosTipos() {
        return new ConfiguracaoConsultoria(tipos.stream().map(t -> new TipoDeSerie(t.codigo(), t.nome(), t.papel(),
                t.repeticoes(), t.cargaPadrao(), t.esforcoPadrao(), t.regraPercentuais(), t.explicacao(), t.somenteGuia()))
                .toList(), tecnicas, combinacoes, arredondamentoKg, instrucoesTreino, rodapePdf, regraDeProgressao);
    }

    /** A mesma metodologia com outras instruções do treino. */
    public ConfiguracaoConsultoria comInstrucoes(String instrucoes) {
        return new ConfiguracaoConsultoria(tipos, tecnicas, combinacoes, arredondamentoKg, instrucoes, rodapePdf,
                regraDeProgressao);
    }

    /** Chave de comparação de um nome de tipo: sem acento, minúsculas, hífen/travessão/NBSP viram espaço, espaços colapsados. */
    public static String chaveDeTipo(String tipo) {
        return Buscas.semAcento(tipo == null ? "" : tipo.replaceAll("[\\-–— \\u202F ]", " "));
    }

    /**
     * Regra da lista de tipos da consultoria (receita METODOLOGIA): além de {@link #validar}, nome de técnica ou de
     * combinação (fixo ou o nome exibido configurado) não entra como tipo. A cópia dentro do plano passa só por
     * {@link #validar}: a lista fica onde o treinador a edita.
     */
    public static void validarComoMetodologia(ConfiguracaoConsultoria c) {
        validar(c);
        Set<String> nomesDeTecnica = new HashSet<>(NOMES_DE_TECNICA);
        for (TecnicaDaMetodologia t : c.tecnicas()) {
            nomesDeTecnica.add(chaveDeTipo(t.nome()));
        }
        Set<String> nomesDeCombinacao = new HashSet<>(NOMES_DE_COMBINACAO);
        for (Combinacao k : c.combinacoes()) {
            nomesDeCombinacao.add(chaveDeTipo(k.nome()));
        }
        for (TipoDeSerie t : c.tipos()) {
            String chave = chaveDeTipo(t.nome());
            if (nomesDeTecnica.contains(chave)) {
                throw new BadRequestException("\"" + t.nome().trim()
                        + "\" é uma técnica, não um tipo de série: escolha a técnica na própria série.");
            }
            if (nomesDeCombinacao.contains(chave)) {
                throw new BadRequestException("\"" + t.nome().trim()
                        + "\" é uma combinação de exercícios, não um tipo de série: use o grupo da sessão.");
            }
        }
    }

    /** "Cluster", "Rest-pause", "DROP SET"... são técnicas da série, não tipos. */
    public static boolean nomeDeTecnica(String tipo) {
        return NOMES_DE_TECNICA.contains(chaveDeTipo(tipo));
    }

    /** "Superset", "Circuito", "Pré-exaustão"... são combinações de exercícios, não tipos. */
    public static boolean nomeDeCombinacao(String tipo) {
        return NOMES_DE_COMBINACAO.contains(chaveDeTipo(tipo));
    }

    /**
     * Valores de um plano sem metodologia vinculada e da metodologia criada com a consultoria (as regras do Saraiva, nos
     * cinco tipos). Espelho em {@code dominio/metodologiaPadrao.ts}: mudou um, mude o outro.
     */
    public static ConfiguracaoConsultoria padrao() {
        Map<String, List<Faixa>> regra = new LinkedHashMap<>();
        regra.put("1", List.of(new Faixa(85, null)));
        regra.put("2", List.of(new Faixa(70, null), new Faixa(85, 90)));
        regra.put("3", List.of(new Faixa(50, null), new Faixa(70, null), new Faixa(85, 90)));
        List<TipoDeSerie> tipos = List.of(
                new TipoDeSerie("WARM_UP", "Aquecimento", Papel.AQUECIMENTO, new Repeticoes(10, 15), null, null, null,
                        "Série leve, só para preparar o movimento. Fica longe da falha."),
                new TipoDeSerie("FEEDER", "FS", Papel.PREPARACAO, new Repeticoes(3, 5), percentual(85, null), null,
                        regra, "Feeder set: série de reconhecimento. Aumente a carga a cada série, dentro das "
                        + "repetições, para chegar à carga da série de trabalho. Não chega na falha."),
                new TipoDeSerie("WORKING", "WS", Papel.TRABALHO, new Repeticoes(3, 6),
                        Carga.de(ConteudoTreino.CARGA_TRABALHO), Esforco.deRir(0), null,
                        "Working set: a série de trabalho, com a carga máxima do dia nas repetições propostas. "
                                + "Se passar das repetições, aumente a carga na semana seguinte."),
                new TipoDeSerie("BACK_OFF", "Back off", Papel.POS_TRABALHO, new Repeticoes(6, 8), percentual(85, null),
                        Esforco.deRir(0), null,
                        "Depois da série de trabalho, com menos carga. No padrão, 85% da carga da série de trabalho."),
                // Depois da WS na lista: tipoTrabalho()/codigoTrabalho() pegam o primeiro tipo de trabalho (a WS).
                // Carga "% acima da série anterior" automática (o app sugere pela modalidade: máquina 5% a 10%, livre
                // 1% a 5%). Não é CARGA_TRABALHO: não vira a referência do "% da WS" nem a "última carga".
                new TipoDeSerie("TOP_SET", "Top set", Papel.TRABALHO, new Repeticoes(6, 8),
                        Carga.de(ConteudoTreino.ACIMA_DA_ANTERIOR), Esforco.deRir(0), null,
                        "Quando estiver escrito Top set na série do seu treino, significa que a carga dessa série deve "
                                + "ser maior que a da série anterior. Máquinas: 5% a 10% acima da série anterior. "
                                + "Livres: 1% a 5% acima da série anterior."));
        List<TecnicaDaMetodologia> tecnicas = List.of(
                new TecnicaDaMetodologia(ConteudoTreino.REST_PAUSE, "Rest pause",
                        "Faça a série, pause de 15 a 20 segundos e continue com a mesma carga até a falha. "
                                + "O padrão usa 20 segundos.",
                        Tecnica.restPause(20, null, 1)),
                new TecnicaDaMetodologia(ConteudoTreino.CLUSTER, "Cluster",
                        "Muscle Round: a série é dividida em blocos de repetições com a mesma carga e uma pausa de "
                                + "10 a 15 segundos entre os blocos. O padrão usa 15 segundos.",
                        Tecnica.cluster(null, 15, null)),
                new TecnicaDaMetodologia(ConteudoTreino.DROP_SET, "Drop-set",
                        "Ao terminar a série, reduza a carga e continue sem descanso.",
                        Tecnica.dropSet(1, null, null, null)),
                new TecnicaDaMetodologia(ConteudoTreino.MYO_REPS, "Myo-reps",
                        "Uma série de ativação até perto da falha e, depois de poucas respirações, várias mini-séries "
                                + "curtas com a mesma carga.",
                        Tecnica.myoReps(null, null, null, 5)),
                new TecnicaDaMetodologia(ConteudoTreino.PARTIAL_REPS, "Partial reps",
                        "Ao chegar à falha, continue com repetições parciais, sem completar o movimento.",
                        Tecnica.partialReps(null, ConteudoTreino.LIVRE)),
                new TecnicaDaMetodologia(ConteudoTreino.FORCED_REPS, "Forced reps",
                        "Ao chegar à falha, um parceiro ajuda só o necessário para você fazer mais repetições.",
                        Tecnica.vazia(ConteudoTreino.FORCED_REPS)));
        List<Combinacao> combinacoes = List.of(
                new Combinacao(ConteudoTreino.SUPERSET, "Superset",
                        "Dois exercícios feitos em sequência, sem descanso entre eles. O descanso vem depois do par."),
                new Combinacao(ConteudoTreino.AGONISTA_ANTAGONISTA, "Agonista-antagonista",
                        "Dois exercícios de músculos opostos (por exemplo, peito e costas) feitos em sequência, sem "
                                + "descanso entre eles."),
                new Combinacao(ConteudoTreino.TRI_SET, "Tri-set",
                        "Três exercícios feitos em sequência, sem descanso entre eles. O descanso vem depois do trio."),
                new Combinacao(ConteudoTreino.GIANT_SET, "Giant set",
                        "Quatro ou mais exercícios feitos em sequência, sem descanso entre eles."),
                new Combinacao(ConteudoTreino.CIRCUITO, "Circuito",
                        "Três ou mais exercícios feitos em sequência e repetidos pelo número de voltas, com o descanso "
                                + "depois de cada volta."),
                new Combinacao(ConteudoTreino.PRE_EXAUSTAO, "Pré-exaustão",
                        "Dois exercícios em sequência: primeiro um que isola o músculo e depois o composto. Cada série "
                                + "mantém o próprio descanso."),
                new Combinacao(ConteudoTreino.POS_EXAUSTAO, "Pós-exaustão",
                        "Dois exercícios em sequência: primeiro o composto e depois um que isola o músculo. Cada série "
                                + "mantém o próprio descanso."));
        return new ConfiguracaoConsultoria(tipos, tecnicas, combinacoes, new BigDecimal("0.5"), "", "");
    }

    private static Carga percentual(int min, Integer max) {
        return Carga.percentual(ConteudoTreino.PERCENTUAL_WS, min, max);
    }

    /** Chave da regra de percentuais: a quantidade de séries, "1" a "10", sem zero à esquerda nem sinal. */
    private static final Pattern CHAVE_DA_REGRA = Pattern.compile("10|[1-9]");

    public static void validar(ConfiguracaoConsultoria c) {
        if (c == null || c.tipos().isEmpty() || c.tipos().size() > 20) {
            throw new BadRequestException("Informe de 1 a 20 tipos de série.");
        }
        Set<String> nomes = new HashSet<>();
        Set<String> codigos = new HashSet<>();
        boolean temTrabalho = false;
        for (TipoDeSerie t : c.tipos()) {
            if (t == null || t.nome() == null || t.nome().isBlank() || t.nome().length() > 30
                    || !nomes.add(chaveDeTipo(t.nome()))) {
                throw new BadRequestException("Tipos de série: sem nomes vazios, repetidos (mesmo com outra caixa, acento ou hífen) ou com mais de 30 letras.");
            }
            String nome = t.nome().trim();
            if (t.codigo() == null || !CODIGO_DO_TIPO.matcher(t.codigo()).matches() || !codigos.add(t.codigo())) {
                throw new BadRequestException("O tipo \"" + nome
                        + "\" precisa de um código único de até 30 letras maiúsculas, números ou sublinhado.");
            }
            if (t.papel() == null) {
                throw new BadRequestException("O tipo \"" + nome
                        + "\" precisa de um papel: aquecimento, preparação, trabalho, pós-trabalho ou outro.");
            }
            temTrabalho |= t.papel() == Papel.TRABALHO;
            Repeticoes r = t.repeticoes();
            if (r != null && (r.min() == null || r.max() == null || r.min() < 0 || r.max() > 500 || r.max() < r.min())) {
                throw new BadRequestException("Repetições de " + nome
                        + ": informe mínima e máxima de 0 a 500, com a máxima maior ou igual à mínima.");
            }
            carga(nome, t.cargaPadrao());
            esforco(nome, t.esforcoPadrao());
            if (Boolean.TRUE.equals(t.somenteGuia()) && t.papel() != Papel.AQUECIMENTO && t.papel() != Papel.PREPARACAO) {
                throw new BadRequestException("Só guia vale apenas para aquecimento e preparação (" + nome + ").");
            }
            regra(t, nome);
            if (t.cor() != null && !COR_DO_TIPO.matcher(t.cor()).matches()) {
                throw new BadRequestException("Cor de " + nome + ": use o formato #RRGGBB.");
            }
            if (t.explicacao() != null && t.explicacao().length() > 500) {
                throw new BadRequestException("Explicação de " + nome + " com no máximo 500 caracteres.");
            }
        }
        if (!temTrabalho) {
            throw new BadRequestException("A metodologia precisa de pelo menos um tipo de série de trabalho.");
        }
        tecnicas(c.tecnicas());
        combinacoes(c.combinacoes(), c.tecnicas());
        if (c.arredondamentoKg() == null || ARREDONDAMENTOS.stream().noneMatch(a -> a.compareTo(c.arredondamentoKg()) == 0)) {
            throw new BadRequestException("Arredondamento precisa ser 0,25, 0,5, 1 ou 2,5 kg.");
        }
        if (c.instrucoesTreino() != null && c.instrucoesTreino().length() > 20000) {
            throw new BadRequestException("Instruções do treino com no máximo 20.000 caracteres.");
        }
        if (c.rodapePdf() != null && c.rodapePdf().length() > 500) {
            throw new BadRequestException("Rodapé do PDF com no máximo 500 caracteres.");
        }
    }

    /** Carga padrão de um tipo de série. */
    private static void carga(String nome, Carga carga) {
        if (carga == null) {
            return;
        }
        Map<String, String> problemas = carga.problemas();
        if (!problemas.isEmpty()) {
            throw new BadRequestException("Carga padrão de " + nome + ": " + problemas.values().iterator().next());
        }
    }

    /** Esforço padrão: se informado, precisa de RIR ou de RPE (e de um só). */
    private static void esforco(String nome, Esforco esforco) {
        if (esforco == null) {
            return;
        }
        if (esforco.vazio()) {
            throw new BadRequestException("Esforço padrão de " + nome + ": informe o RIR ou o RPE.");
        }
        Map<String, String> problemas = esforco.problemas();
        if (!problemas.isEmpty()) {
            throw new BadRequestException("Esforço padrão de " + nome + ": " + problemas.values().iterator().next());
        }
    }

    /** Regra de percentuais: só em tipo de preparação; "n" séries pedem n faixas de 1 a 200 (máximo >= mínimo). */
    private static void regra(TipoDeSerie t, String nome) {
        Map<String, List<Faixa>> regra = t.regraPercentuais();
        if (regra == null || regra.isEmpty()) {
            return;
        }
        if (t.papel() != Papel.PREPARACAO) {
            throw new BadRequestException("Regra de percentuais só em tipo de preparação (" + nome + ").");
        }
        for (Map.Entry<String, List<Faixa>> e : regra.entrySet()) {
            if (e.getKey() == null || !CHAVE_DA_REGRA.matcher(e.getKey()).matches()) {
                throw new BadRequestException("Regra de " + nome + ": a chave é a quantidade de séries (1 a 10).");
            }
            int quantidade = Integer.parseInt(e.getKey());
            List<Faixa> faixas = e.getValue();
            if (faixas == null || faixas.size() != quantidade
                    || faixas.stream().anyMatch(f -> !faixaValida(f))) {
                String series = quantidade == 1 ? "1 série precisa" : quantidade + " séries precisam";
                String percentuais = quantidade == 1 ? "1 percentual" : quantidade + " percentuais";
                throw new BadRequestException("Regra de " + nome + ": " + series + " de " + percentuais
                        + " de 1 a 200, com o máximo maior ou igual ao mínimo.");
            }
        }
    }

    private static boolean faixaValida(Faixa f) {
        return f != null && f.min() != null && f.min() >= 1 && f.min() <= 200
                && (f.max() == null || (f.max() >= f.min() && f.max() <= 200));
    }

    /**
     * De zero a dezessete técnicas do catálogo, sem repetir o tipo. O nome é único e não pode ser o de uma combinação.
     * Colisão com nome de tipo fica em {@link #validarComoMetodologia}: a cópia do plano pode ter um tipo com o nome
     * de uma técnica. O padrão só existe nas seis estruturadas.
     */
    private static void tecnicas(List<TecnicaDaMetodologia> tecnicas) {
        Set<String> vistas = new HashSet<>();
        Set<String> nomes = new HashSet<>();
        for (TecnicaDaMetodologia t : tecnicas) {
            if (t == null || t.tipo() == null || !ConteudoTreino.TECNICAS.contains(t.tipo())) {
                throw new BadRequestException("Técnica desconhecida.");
            }
            if (!vistas.add(t.tipo())) {
                throw new BadRequestException("Técnicas: sem repetir.");
            }
            if (t.nome() == null || t.nome().isBlank() || t.nome().length() > 30) {
                throw new BadRequestException("Nome da técnica " + t.tipo() + ": de 1 a 30 letras.");
            }
            String chave = chaveDeTipo(t.nome());
            if (!nomes.add(chave) || NOMES_DE_COMBINACAO.contains(chave)) {
                throw new BadRequestException("Nome da técnica \"" + t.nome().trim()
                        + "\" já é de um tipo, de outra técnica ou de uma combinação.");
            }
            if (t.explicacao() != null && t.explicacao().length() > 500) {
                throw new BadRequestException("Explicação da técnica " + t.nome().trim() + " com no máximo 500 caracteres.");
            }
            if (ConteudoTreino.DESCRITIVAS.contains(t.tipo())) {
                if (t.padrao() != null) {
                    throw new BadRequestException("Padrão da técnica " + t.nome().trim()
                            + ": técnica descritiva não tem padrão.");
                }
                continue;
            }
            if (t.padrao() != null) {
                if (!t.tipo().equals(t.padrao().tipo())) {
                    throw new BadRequestException("Padrão da técnica " + t.nome().trim() + ": é de outra técnica.");
                }
                Map<String, String> problemas = t.padrao().problemasDosValores();
                if (!problemas.isEmpty()) {
                    throw new BadRequestException("Padrão da técnica " + t.nome().trim() + ": "
                            + problemas.values().iterator().next());
                }
            }
        }
        if (tecnicas.size() > ConteudoTreino.TECNICAS.size()) {
            throw new BadRequestException("Técnicas: no máximo " + ConteudoTreino.TECNICAS.size() + ".");
        }
    }

    /**
     * De zero a sete combinações do catálogo, sem repetir o tipo, com nome exibido (até 30) e explicação (até 500).
     * O nome não pode ser o de uma técnica. Colisão com nome de tipo fica em {@link #validarComoMetodologia}.
     */
    private static void combinacoes(List<Combinacao> combinacoes, List<TecnicaDaMetodologia> tecnicas) {
        Set<String> nomesDeTecnica = new HashSet<>(NOMES_DE_TECNICA);
        for (TecnicaDaMetodologia t : tecnicas) {
            if (t != null && t.nome() != null) {
                nomesDeTecnica.add(chaveDeTipo(t.nome()));
            }
        }
        Set<String> vistas = new HashSet<>();
        Set<String> nomes = new HashSet<>();
        for (Combinacao k : combinacoes) {
            if (k == null || k.tipo() == null || !ConteudoTreino.TECNICAS_DE_GRUPO.contains(k.tipo())) {
                throw new BadRequestException("Combinações: uma de cada do catálogo (superset, agonista-antagonista, "
                        + "tri-set, giant set, circuito, pré-exaustão e pós-exaustão), sem tipo desconhecido.");
            }
            if (!vistas.add(k.tipo())) {
                throw new BadRequestException("Combinações: sem repetir.");
            }
            if (k.nome() == null || k.nome().isBlank() || k.nome().length() > 30) {
                throw new BadRequestException("Nome da combinação " + k.tipo() + ": de 1 a 30 letras.");
            }
            String chave = chaveDeTipo(k.nome());
            if (!nomes.add(chave) || nomesDeTecnica.contains(chave)) {
                throw new BadRequestException("Nome da combinação \"" + k.nome().trim()
                        + "\" já é de um tipo, de uma técnica ou de outra combinação.");
            }
            if (k.explicacao() != null && k.explicacao().length() > 500) {
                throw new BadRequestException("Explicação da combinação " + k.nome().trim()
                        + " com no máximo 500 caracteres.");
            }
        }
        if (combinacoes.size() > ConteudoTreino.TECNICAS_DE_GRUPO.size()) {
            throw new BadRequestException("Combinações: no máximo " + ConteudoTreino.TECNICAS_DE_GRUPO.size() + ".");
        }
    }
}
