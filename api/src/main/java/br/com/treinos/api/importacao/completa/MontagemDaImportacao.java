package br.com.treinos.api.importacao.completa;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.Papel;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.TipoDeSerie;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.importacao.LeitorDePlanilha.Celula;
import br.com.treinos.api.importacao.LeitorDePlanilha.Linha;
import br.com.treinos.api.importacao.ValoresDeCelula;
import br.com.treinos.api.importacao.completa.CasamentoDeNomes.Nivel;
import br.com.treinos.api.importacao.completa.CasamentoDeNomes.Resultado;
import br.com.treinos.api.importacao.completa.LeitorDePrescricao.Prescricao;
import br.com.treinos.api.importacao.completa.LeituraDasAbas.AbaLida;
import br.com.treinos.api.importacao.completa.LeituraDasAbas.Leitura;
import br.com.treinos.api.importacao.completa.LigacaoDeAbas.AbaReconhecida;
import br.com.treinos.api.importacao.completa.LigacaoDeAbas.Ligacao;
import br.com.treinos.api.importacao.completa.PlanilhaCompletaDtos.PartePulada;
import br.com.treinos.api.importacao.completa.PlanilhaCompletaDtos.Pendencias;
import br.com.treinos.api.importacao.completa.PlanilhaCompletaDtos.Problema;
import br.com.treinos.api.importacao.completa.RespostasDaPlanilha.NomeResolvido;
import br.com.treinos.api.importacao.completa.ReconhecimentoDeAbas.Reconhecimento;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.Carga;
import br.com.treinos.api.treino.ConteudoTreino.Esforco;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.web.Emails;
import br.com.treinos.api.web.Formatos;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Predicate;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Monta, sem banco e sem gravar nada, o que a importação da planilha completa vai criar: alunos novos, pesos, exercícios
 * novos na biblioteca e, por aluno, uma pasta com o treino e a dieta em <b>rascunho</b> (formato exato de
 * {@link ConteudoTreino} e {@link ConteudoDieta}). A prévia e a confirmação chamam a mesma montagem; a confirmação a roda
 * de novo depois de criar os exercícios, para os planos ligarem aos ids novos.
 *
 * <p>Regras que valem para tudo (as mesmas do {@code planos-lib.mjs}): valor ausente é nulo, nunca zero; nada é
 * inventado (série sem quantidade não nasce, carga em kg e técnica escrita ficam na observação com o texto da planilha);
 * nada some calado: o que ficou de fora, foi cortado ou não foi entendido vira um problema com aba, linha, campo e tipo,
 * nunca o valor. A tabela de alimentos de terceiros não é usada.
 *
 * <p>Sem resposta do treinador: exercício e alimento ligam à biblioteca só quando o casamento é {@code CERTO}; o
 * provável fica com o nome da planilha (pendência); suplemento que a biblioteca de suplementos reconhece vai para a
 * Suplementação, o que a de ergogênicos reconhece ou nenhuma reconhece vai para Medicação e ergogênicos (o conservador,
 * como no script); a ligação ambígua não liga (pendência).
 */
public final class MontagemDaImportacao {

    public static final String TITULO_PASTA = br.com.treinos.api.planos.TituloDoPlanoPublicado.NOME_PADRAO_DA_IMPORTACAO + " (rascunho)";
    private static final int NOME_ALUNO = 120;
    private static final int OBJETIVO = 200;
    private static final int OBSERVACOES_ALUNO = 4000;
    private static final int OBS_PESO = 300;
    private static final int SESSOES = 20;
    private static final int SESSAO_NOME = 80;
    private static final int EXERCICIOS_POR_SESSAO = 40;
    private static final int EXERCICIO_NOME = 120;
    private static final int EXERCICIO_OBS = 1000;
    private static final int ORIENTACOES_TREINO = 8000;
    private static final int GRUPO = 60;
    private static final int REFEICOES = 12;
    private static final int REFEICAO_NOME = 80;
    private static final int REFEICAO_OBS = 1000;
    private static final int OPCOES = 6;
    private static final int ROTULO = 10;
    private static final int ITENS = 40;
    private static final int ITEM_NOME = 160;
    private static final int ORIENTACOES = 30;
    private static final int ORIENTACAO_TITULO = 80;
    private static final int ORIENTACAO_TEXTO = 2000;
    private static final int OBSERVACOES_DIETA = 8000;
    private static final int SUPLEMENTOS = 40;
    private static final int CAMPO_SUPLEMENTO = 120;
    private static final int OBS_SUPLEMENTO = 500;
    private static final BigDecimal NUTRIENTE_MAXIMO = new BigDecimal("99999");
    private static final Pattern DIAS = Pattern.compile("^(segunda|terca|quarta|quinta|sexta|sabado|domingo)(?![a-z])");
    private static final Map<String, Integer> NUMERO_DO_DIA = Map.of("segunda", 1, "terca", 2, "quarta", 3, "quinta", 4,
            "sexta", 5, "sabado", 6, "domingo", 7);
    private static final Pattern DOSE = Pattern.compile("\\b\\d+(?:[.,]\\d+)*\\s*(?:mg|mcg|ug|g|kg|ml|l|ui|iu|kcal|cap|caps|"
            + "capsulas?|cps|comp|comprimidos?|tab|tabs|tabletes?|scoops?|doses?|gotas?|saches?|porcoes?|unid|unidades?|un|x)\\b");
    /** Colunas que identificam a linha (código, aluno, situação e data) e não viram texto de orientação. */
    private static final Set<Campo> IDENTIFICACAO = EnumSet.of(Campo.CODIGO, Campo.ALUNO_CODIGO, Campo.PLANO_CODIGO,
            Campo.ROTINA_CODIGO, Campo.ALUNO, Campo.ATIVO, Campo.STATUS, Campo.DATA, Campo.DATA_INICIO, Campo.TITULO);

    public record ExercicioDaBiblioteca(UUID id, String nome, String modalidade, String videoUrl) {
    }

    public record AlimentoDaBiblioteca(UUID id, String nome) {
    }

    /** Aluno que já existe na consultoria, com as datas que já têm peso (o peso de uma data nunca é sobrescrito). */
    public record AlunoExistente(UUID id, String nome, String email, boolean anonimizado, Set<LocalDate> datasDePeso) {
    }

    public record Permissoes(boolean sensivel, boolean biblioteca, boolean treino, boolean dieta, boolean ergogenicos) {
    }

    /**
     * O que a montagem precisa saber da consultoria. {@code metodologia} = a padrão (nula = a de série do sistema, só para
     * os códigos dos tipos); {@code vagas} = vagas de aluno ativo livres (nulo = sem limite); {@code vagasDoImportador} =
     * quantos alunos ativos o importador (que vira o responsável de todo aluno novo) ainda comporta no limite dele (nulo = sem limite;
     * <b>pode ser negativo</b> se ele já passou do limite, D4: só vale a recusa quando é zero ou menos).
     */
    public record Contexto(List<ExercicioDaBiblioteca> exercicios, List<AlimentoDaBiblioteca> alimentos,
                           List<String> suplementos, List<String> ergogenicos, List<AlunoExistente> alunos,
                           ConteudoTreino.Metodologia metodologia, Long vagas, Long vagasDoImportador, Permissoes permissoes,
                           LocalDate hoje, Predicate<String> videoValido) {
        /** Sem limite por treinador (testes da montagem e quem não tem importador). */
        public Contexto(List<ExercicioDaBiblioteca> exercicios, List<AlimentoDaBiblioteca> alimentos,
                        List<String> suplementos, List<String> ergogenicos, List<AlunoExistente> alunos,
                        ConteudoTreino.Metodologia metodologia, Long vagas, Permissoes permissoes, LocalDate hoje,
                        Predicate<String> videoValido) {
            this(exercicios, alimentos, suplementos, ergogenicos, alunos, metodologia, vagas, null, permissoes, hoje,
                    videoValido);
        }
    }

    /**
     * Dono das linhas: o aluno novo (linha na aba de alunos), o que já existe, ou o aluno novo que só tem o nome (o nome
     * da aba de um aluno ou o título de um bloco; {@code chave} = o nome comparável).
     */
    public record Dono(Integer linha, UUID existente, String chave) {
        public Dono(Integer linha, UUID existente) {
            this(linha, existente, null);
        }

        public String chaveEstavel() {
            if (linha != null) {
                return "linha:" + linha;
            }
            if (chave != null && !chave.isBlank()) {
                return "nome:" + chave;
            }
            if (existente != null) {
                return "aluno:" + existente;
            }
            return "";
        }

        @Override
        public String toString() {
            return "Dono[linha=" + linha + "]"; // nunca a chave (é o nome do aluno)
        }
    }

    /** {@code linha} = a linha na aba de alunos (nulo no aluno que veio do nome da aba ou do título de um bloco). */
    public record AlunoNovo(Dono dono, String nome, String email, String telefone, String objetivo, String observacoes,
                            boolean ativo) {
        public Integer linha() {
            return dono.linha();
        }

        @Override
        public String toString() {
            return "AlunoNovo[linha=" + dono.linha() + "]"; // nunca o nome, o e-mail nem o telefone
        }
    }

    public record PesoNovo(Dono dono, LocalDate data, BigDecimal kg, String observacao) {
        @Override
        public String toString() {
            return "PesoNovo"; // peso é dado sensível
        }
    }

    public record ExercicioNovo(String nome, String grupo, String videoUrl) {
    }

    public record PlanosDoAluno(Dono dono, String nome, ConteudoTreino treino, ConteudoDieta dieta) {
        @Override
        public String toString() {
            return "PlanosDoAluno"; // dieta e treino são do aluno
        }
    }

    /**
     * {@code abasComNomeDeAluno} = o nome de cada aba da planilha e o "Aba N" que o histórico guarda no lugar dele (o nome da
     * aba pode ser o de um aluno).
     */
    public record Montagem(List<AlunoNovo> alunosNovos, int alunosReaproveitados, List<PesoNovo> pesos, int pesosIniciais,
                           int pesosJaRegistrados, List<ExercicioNovo> exerciciosNovos, List<PlanosDoAluno> planos,
                           int suplementosSensiveisPulados, int faixasRecuperadasDeData, List<Problema> problemas, int linhas,
                           List<PartePulada> partesPuladas, Pendencias pendencias, Map<String, String> abasComNomeDeAluno) {
        @Override
        public String toString() {
            return "Montagem"; // só contagens saem daqui por texto
        }

        /**
         * A montagem sem os alunos ignorados pelo treinador na amostra: cadastros novos, planos (com a dieta e os
         * suplementos deles) e pesos desses donos saem. Os exercícios novos são da biblioteca (da aba de lista ou
         * respondidos com "criar"), não de um aluno, e ficam. Os problemas da leitura continuam todos (são do arquivo).
         * {@code pesosIniciais} nunca passa do que sobrou de pesos; {@code alunosReaproveitados} desconta os já
         * existentes ignorados.
         */
        public Montagem semDonos(Set<Dono> ignorados) {
            if (ignorados.isEmpty()) {
                return this;
            }
            List<PesoNovo> pesosRestantes = pesos.stream().filter(p -> !ignorados.contains(p.dono())).toList();
            long existentesIgnorados = ignorados.stream().filter(d -> d.existente() != null).count();
            return new Montagem(alunosNovos.stream().filter(a -> !ignorados.contains(a.dono())).toList(),
                    (int) Math.max(0, alunosReaproveitados - existentesIgnorados), pesosRestantes,
                    Math.min(pesosIniciais, pesosRestantes.size()), pesosJaRegistrados, exerciciosNovos,
                    planos.stream().filter(p -> !ignorados.contains(p.dono())).toList(), suplementosSensiveisPulados,
                    faixasRecuperadasDeData, problemas, linhas, partesPuladas, pendencias, abasComNomeDeAluno);
        }
    }

    private MontagemDaImportacao() {
    }

    public static Montagem montar(Leitura leitura, RespostasDaPlanilha respostas, Contexto contexto) {
        return new Execucao(leitura, respostas, contexto).executar();
    }

    /**
     * Nome de suplemento comparável, como o {@code nomeDeSuplementoNormalizado} do script: sem acento, minúsculo, sem o
     * que está entre parênteses e sem dose ou unidade ("Creatina (5g) - 5 g" = "creatina").
     */
    public static String nomeDeSuplemento(String nome) {
        String t = Normalizacao.semAcento(nome == null ? "" : nome).toLowerCase(Locale.ROOT);
        t = t.replaceAll("\\([^)]*(?:\\)|$)", " ");
        t = DOSE.matcher(t).replaceAll(" ");
        return t.replaceAll("[^a-z0-9]+", " ").strip();
    }

    /**
     * Situação do aluno novo pela célula de status, pela regra única de sim/não ({@link ValoresDeCelula#simNao}): vazia,
     * "sim" ou "ativo" = ativo ({@code true}); "não" ou "inativo" = inativo ({@code false}); qualquer outra palavra
     * ("Pausado", "Cancelado", "Em dia") = {@code null}, dúvida que só a resposta do treinador decide (15/12, no lugar da D7).
     */
    static Boolean situacaoDaCelula(Celula c) {
        return switch (ValoresDeCelula.simNao(c)) {
            case SIM, VAZIO -> true;
            case NAO -> false;
            case INVALIDO -> null;
        };
    }

    /** A palavra da situação comparável (sem acento, caixa nem espaço sobrando): a chave da dúvida e da resposta. */
    static String chaveDaSituacao(String palavra) {
        return Normalizacao.chaveDoNome(palavra);
    }

    /**
     * A palavra da célula de situação como volta ao treinador: uma linha, até o tamanho que a resposta aceita; célula com
     * erro de fórmula vira "Célula com erro" (também é dúvida).
     */
    static String palavraDaSituacao(Celula c) {
        if (c == null || c.erro()) {
            return "Célula com erro";
        }
        String t = c.texto() == null ? "" : c.texto().replaceAll("\\s+", " ").strip();
        return t.length() > RespostasDaPlanilha.TEXTO_MAXIMO ? t.substring(0, RespostasDaPlanilha.TEXTO_MAXIMO).strip() : t;
    }

    /** Dia da semana só quando o nome do treino começa por ele ("Segunda - Costas"); senão nulo (sem dia fixo). */
    static Integer diaDaSemana(String nome) {
        Matcher m = DIAS.matcher(Normalizacao.chaveDoNome(nome));
        return m.find() ? NUMERO_DO_DIA.get(m.group(1)) : null;
    }

    /** Uma montagem: o estado de uma chamada. */
    private static final class Execucao {
        private final Leitura leitura;
        private final RespostasDaPlanilha respostas;
        private final Contexto ctx;
        private final List<Problema> problemas = new ArrayList<>();
        private final List<AbaReconhecida> abas;
        private final Map<Integer, Ligacao> porFilha = new HashMap<>();
        private final Map<Integer, Map<Integer, Linha>> linhasPorNumero = new HashMap<>();
        private final Map<Integer, Dono> alunosPorLinha = new HashMap<>();
        private final Map<Dono, String> nomes = new HashMap<>();
        private final Map<Dono, Object[]> pesoInicial = new LinkedHashMap<>(); // a ordem da planilha (a amostra a usa)
        private final Map<Integer, Set<Integer>> cabecalhosEscolhidos = new HashMap<>();
        private final Map<String, Integer> respostasDeLigacao;
        private final Map<String, NomeResolvido> respostasDeExercicio;
        private final Map<String, NomeResolvido> respostasDeAlimento;
        private final Map<String, String> respostasDeSuplemento;
        private final Map<String, Boolean> respostasDeSituacao;
        /** Palavras de situação sem resposta que deixaram algum aluno novo de fora. */
        private final Set<String> situacoesSemResposta = new HashSet<>();
        private final CasamentoDeNomes.Indice bibliotecaDeExercicios;
        private final Map<String, ExercicioDaBiblioteca> exercicioPorNome = new HashMap<>();
        private final Map<UUID, ExercicioDaBiblioteca> exercicioPorId = new HashMap<>();
        private final CasamentoDeNomes.Indice bibliotecaDeAlimentos;
        private final Map<String, AlimentoDaBiblioteca> alimentoPorNome = new HashMap<>();
        private final Map<UUID, AlimentoDaBiblioteca> alimentoPorId = new HashMap<>();
        /** Um casamento por nome (pela chave): a semelhança percorre a biblioteca inteira e o mesmo nome se repete nas linhas. */
        private final Map<String, Resultado> casamentosDeExercicio = new HashMap<>();
        private final Map<String, Resultado> casamentosDeAlimento = new HashMap<>();
        private final ConfiguracaoConsultoria metodologia;
        private final Set<String> exerciciosProvaveis = new HashSet<>();
        private final Set<String> alimentosProvaveis = new HashSet<>();
        private final Set<String> suplementosPendentes = new HashSet<>();
        private final Map<String, ExercicioNovo> exerciciosNovos = new LinkedHashMap<>();
        private int ligacoesAmbiguas;
        private int faixasDeData;
        private int sensiveisPulados;
        private int alunosAbaIndice = -1;
        private final List<AlunoNovo> novos = new ArrayList<>();
        private int reaproveitados;
        private Long vagas;
        private Long vagasDoImportador;
        private final Map<String, List<AlunoExistente>> existentesPorNome = new HashMap<>();
        /** Aluno de cada nome de aba ou de bloco (a chave do nome), já resolvido. */
        private final Map<String, Achado> donosPorNome = new HashMap<>();
        /** Um só dono por aluno que já existe: o mesmo aluno por linha e por nome não pode virar dois (dois pastas, dois pesos no dia). */
        private final Map<UUID, Dono> donosDosExistentes = new HashMap<>();

        Execucao(Leitura leitura, RespostasDaPlanilha respostas, Contexto ctx) {
            this.leitura = leitura;
            this.respostas = respostas;
            this.ctx = ctx;
            this.abas = AnaliseDaPlanilha.reconhecerAbas(leitura, respostas.tiposDasAbas());
            LigacaoDeAbas.ligarTodas(abas).forEach(l -> porFilha.put(l.filha(), l));
            for (AbaReconhecida a : abas) {
                Map<Integer, Linha> porNumero = new HashMap<>();
                a.dados().forEach(l -> porNumero.put(l.numero(), l));
                linhasPorNumero.put(a.indice(), porNumero);
            }
            this.respostasDeLigacao = respostas.ligacoesPorLinha();
            this.respostasDeExercicio = respostas.exerciciosPorChave();
            this.respostasDeAlimento = respostas.alimentosPorChave();
            this.respostasDeSuplemento = respostas.suplementosPorNome();
            this.respostasDeSituacao = respostas.situacoesPorPalavra();
            this.bibliotecaDeExercicios = new CasamentoDeNomes.Indice(ctx.exercicios().stream().map(ExercicioDaBiblioteca::nome).toList());
            for (ExercicioDaBiblioteca e : ctx.exercicios()) {
                exercicioPorNome.putIfAbsent(e.nome(), e);
                exercicioPorId.put(e.id(), e);
            }
            this.bibliotecaDeAlimentos = new CasamentoDeNomes.Indice(ctx.alimentos().stream().map(AlimentoDaBiblioteca::nome).toList());
            for (AlimentoDaBiblioteca a : ctx.alimentos()) {
                alimentoPorNome.putIfAbsent(a.nome(), a);
                alimentoPorId.put(a.id(), a);
            }
            this.metodologia = ctx.metodologia() != null ? ctx.metodologia().configuracao() : ConfiguracaoConsultoria.padrao();
            this.vagas = ctx.vagas();
            this.vagasDoImportador = ctx.vagasDoImportador();
            for (AlunoExistente e : ctx.alunos()) {
                existentesPorNome.computeIfAbsent(Normalizacao.chaveDoNome(e.nome()), k -> new ArrayList<>()).add(e);
            }
        }

        Montagem executar() {
            alunos();
            List<PartePulada> puladas = new ArrayList<>();
            boolean temSensivel = abas.stream().anyMatch(a -> a.indice() == alunosAbaIndice
                    && (a.reconhecimento().tem(Campo.OBJETIVO) || a.reconhecimento().tem(Campo.OBSERVACAO)));
            if (temSensivel && !ctx.permissoes().sensivel()) {
                puladas.add(new PartePulada("OBJETIVO_E_OBSERVACOES", "ALUNO_SENSIVEL_ALTERAR"));
            }

            List<PesoNovo> pesos = new ArrayList<>();
            int[] iniciaisEJa = {0, 0};
            boolean temPesos = abas.stream().anyMatch(a -> a.tipo() == TipoDeAba.PESOS && !a.dados().isEmpty())
                    || !pesoInicial.isEmpty();
            if (temPesos && !ctx.permissoes().sensivel()) {
                puladas.add(new PartePulada("PESOS", "ALUNO_SENSIVEL_ALTERAR"));
            } else if (temPesos) {
                iniciaisEJa = pesos(pesos);
            }

            listaDeExercicios(puladas);

            Map<Dono, ConteudoTreino> treinos = new LinkedHashMap<>();
            boolean temTreino = abas.stream().anyMatch(a -> a.tipo() == TipoDeAba.TREINO && !a.dados().isEmpty());
            if (temTreino && !ctx.permissoes().treino()) {
                puladas.add(new PartePulada("TREINO", "PASTA_ALTERAR e TREINO_ALTERAR"));
            } else if (temTreino) {
                treinos(treinos);
            }
            Map<Dono, ConteudoDieta> dietas = new LinkedHashMap<>();
            boolean temDieta = abas.stream().anyMatch(a -> (a.tipo() == TipoDeAba.DIETA || a.tipo() == TipoDeAba.SUPLEMENTOS)
                    && !a.dados().isEmpty());
            if (temDieta && !ctx.permissoes().dieta()) {
                puladas.add(new PartePulada("DIETA", "PASTA_ALTERAR e DIETA_ALTERAR"));
            } else if (temDieta) {
                dietas(dietas);
                if (sensiveisPulados > 0) {
                    puladas.add(new PartePulada("MEDICACAO_E_ERGOGENICOS", "ERGOGENICO_ALTERAR"));
                }
            }
            List<PlanosDoAluno> planos = new ArrayList<>();
            Set<Dono> donos = new java.util.LinkedHashSet<>(treinos.keySet());
            donos.addAll(dietas.keySet());
            for (Dono d : donos) {
                planos.add(new PlanosDoAluno(d, nomes.get(d), treinos.get(d), dietas.get(d)));
            }
            int linhas = abas.stream().filter(a -> a.tipo() != TipoDeAba.DESCONHECIDA).mapToInt(a -> a.dados().size()).sum();
            Pendencias pendencias = new Pendencias(exerciciosProvaveis.size(), alimentosProvaveis.size(), ligacoesAmbiguas,
                    suplementosPendentes.size(), situacoesSemResposta.size());
            Map<String, String> abasComNome = new LinkedHashMap<>();
            // Sempre "Aba N": a heurística de nome de aluno erra ("Treino Ana (2025)"), e o histórico não leva nome de pessoa.
            for (AbaReconhecida a : abas) {
                abasComNome.put(a.nome(), "Aba " + (a.indice() + 1));
            }
            return new Montagem(List.copyOf(novos), reaproveitados, List.copyOf(pesos), iniciaisEJa[0], iniciaisEJa[1],
                    List.copyOf(exerciciosNovos.values()), List.copyOf(planos), sensiveisPulados, faixasDeData,
                    List.copyOf(problemas), linhas, List.copyOf(puladas), pendencias, Map.copyOf(abasComNome));
        }

        private void problema(AbaReconhecida aba, int linha, Campo campo, String tipo) {
            problemas.add(new Problema(aba.nome(), linha, campo == null ? null : campo.name(), tipo));
        }

        // ------------------------------------------------------------------------------------------------ alunos

        /** Alunos da primeira aba de alunos (a mãe das ligações); os que já existiam contam como reaproveitados. */
        private void alunos() {
            AbaReconhecida aba = abas.stream().filter(a -> a.tipo() == TipoDeAba.ALUNOS).findFirst().orElse(null);
            if (aba == null) {
                return;
            }
            alunosAbaIndice = aba.indice();
            Reconhecimento r = aba.reconhecimento();
            int cCodigo = r.coluna(Campo.CODIGO);
            Set<String> codigos = new HashSet<>();
            Map<String, Dono> pessoas = new HashMap<>();
            Map<String, List<AlunoExistente>> porEmail = new HashMap<>();
            for (AlunoExistente e : ctx.alunos()) {
                if (e.email() != null && !e.email().isBlank()) {
                    porEmail.computeIfAbsent(Emails.normalizar(e.email()), _ -> new ArrayList<>()).add(e);
                }
            }
            for (Linha l : aba.dados()) {
                String codigo = AnaliseDaPlanilha.texto(l, cCodigo).toLowerCase(Locale.ROOT);
                if (cCodigo >= 0 && codigo.isEmpty()) {
                    problema(aba, l.numero(), Campo.CODIGO, "ALUNO_SEM_CODIGO");
                    continue;
                }
                if (cCodigo >= 0 && !codigos.add(codigo)) {
                    problema(aba, l.numero(), Campo.CODIGO, "CODIGO_REPETIDO");
                    continue;
                }
                String nome = linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.ALUNO)));
                if (nome.isEmpty()) {
                    problema(aba, l.numero(), Campo.ALUNO, "ALUNO_SEM_NOME");
                    continue;
                }
                if (nome.length() > NOME_ALUNO) {
                    problema(aba, l.numero(), Campo.ALUNO, "NOME_LONGO_DEMAIS");
                    continue;
                }
                String email = AnaliseDaPlanilha.texto(l, r.coluna(Campo.EMAIL)).toLowerCase(Locale.ROOT);
                if (AnaliseDaPlanilha.SEM_EMAIL.contains(email)) {
                    email = "";
                }
                if (!email.isEmpty() && (!AnaliseDaPlanilha.EMAIL.matcher(email).matches() || email.length() > 254)) {
                    problema(aba, l.numero(), Campo.EMAIL, "EMAIL_INVALIDO");
                    email = "";
                }
                AlunoExistente existente = null;
                if (!email.isEmpty()) {
                    List<AlunoExistente> porEmailCandidatos = porEmail.getOrDefault(Emails.normalizar(email), List.of());
                    if (porEmailCandidatos.size() == 1) {
                        existente = porEmailCandidatos.getFirst();
                    } else if (porEmailCandidatos.size() > 1) {
                        String chaveNome = Normalizacao.chaveDoNome(nome);
                        List<AlunoExistente> casamNome = porEmailCandidatos.stream()
                                .filter(e -> Normalizacao.chaveDoNome(e.nome()).equals(chaveNome))
                                .toList();
                        if (casamNome.size() == 1) {
                            existente = casamNome.getFirst();
                        } else {
                            problema(aba, l.numero(), Campo.EMAIL, "ALUNO_EMAIL_COMPARTILHADO_AMBIGUO");
                            continue;
                        }
                    }
                }
                if (existente == null) {
                    List<AlunoExistente> mesmos = existentesPorNome.getOrDefault(Normalizacao.chaveDoNome(nome), List.of());
                    if (mesmos.size() > 1) {
                        problema(aba, l.numero(), Campo.ALUNO, "ALUNO_EXISTENTE_AMBIGUO");
                        continue;
                    }
                    existente = mesmos.isEmpty() ? null : mesmos.getFirst();
                    // Mesmo nome, e-mail preenchido dos dois lados e diferente: pode ser outra pessoa. Não reaproveita; entra
                    // como aluno novo e o treinador confere na prévia (sem e-mail de um dos lados, o nome único basta).
                    if (existente != null && !email.isEmpty() && existente.email() != null && !existente.email().isBlank()
                            && !Emails.normalizar(existente.email()).equals(Emails.normalizar(email))) {
                        problema(aba, l.numero(), Campo.EMAIL, "NOME_IGUAL_EMAIL_DIFERENTE");
                        existente = null;
                    }
                }
                if (existente != null && existente.anonimizado()) {
                    problema(aba, l.numero(), Campo.ALUNO, "ALUNO_ANONIMIZADO");
                    continue;
                }
                // A mesma pessoa em duas linhas: só a primeira entra (senão viram dois alunos novos ou dois donos do mesmo).
                String pessoa = existente != null ? "id:" + existente.id()
                        : !email.isEmpty() ? "email:" + email : "nome:" + Normalizacao.chaveDoNome(nome);
                Dono primeiro = pessoas.get(pessoa);
                if (primeiro != null) {
                    problema(aba, l.numero(), Campo.ALUNO, "ALUNO_REPETIDO");
                    alunosPorLinha.put(l.numero(), primeiro); // o que se liga a esta linha vai para o mesmo aluno
                    continue;
                }
                Dono dono;
                if (existente != null) {
                    dono = donoDoExistente(existente.id(), l.numero(), Normalizacao.chaveDoNome(nome));
                } else {
                    Celula celulaDaSituacao = LigacaoDeAbas.celula(l, r.coluna(Campo.STATUS));
                    Boolean situacao = situacaoDaCelula(celulaDaSituacao);
                    if (situacao == null) {
                        String palavra = chaveDaSituacao(palavraDaSituacao(celulaDaSituacao));
                        situacao = respostasDeSituacao.get(palavra);
                        if (situacao == null) {
                            // Nada de padrão silencioso: sem resposta o aluno não entra (nem gasta vaga).
                            problema(aba, l.numero(), Campo.STATUS, "SITUACAO_SEM_RESPOSTA");
                            situacoesSemResposta.add(palavra);
                            continue;
                        }
                    }
                    boolean ativo = situacao;
                    if (ativo) {
                        String recusa = reservarVaga();
                        if (recusa != null) {
                            problema(aba, l.numero(), Campo.ALUNO, recusa);
                            continue;
                        }
                    }
                    dono = new Dono(l.numero(), null, Normalizacao.chaveDoNome(nome));
                    novos.add(new AlunoNovo(dono, nome, email.isEmpty() ? null : email, telefone(aba, l),
                            sensivel(aba, l, Campo.OBJETIVO, OBJETIVO), sensivel(aba, l, Campo.OBSERVACAO, OBSERVACOES_ALUNO),
                            ativo));
                }
                pessoas.put(pessoa, dono);
                alunosPorLinha.put(l.numero(), dono);
                nomes.put(dono, nome);
                guardarPesoInicial(aba, l, dono);
            }
        }

        /**
         * O aluno de uma aba de um aluno ou de um bloco, pelo nome (uma vez por nome): o da aba de alunos da planilha com
         * esse nome; senão o que já existe na consultoria com esse nome (só um); senão um aluno novo, só com o nome
         * (ativo, sem convite, conta a vaga do plano). Nome que aparece em mais de um aluno não liga nada.
         */
        private Achado donoPorNome(String nome) {
            String limpo = linhaUnica(nome);
            if (limpo.isEmpty()) {
                return new Achado(null, "BLOCO_SEM_ALUNO");
            }
            if (limpo.length() > NOME_ALUNO) {
                return new Achado(null, "NOME_LONGO_DEMAIS");
            }
            String k = Normalizacao.chaveDoNome(limpo);
            return donosPorNome.computeIfAbsent(k, x -> resolverPorNome(limpo, x));
        }

        private Achado resolverPorNome(String nome, String chave) {
            AbaReconhecida abaDeAlunos = alunosAbaIndice < 0 ? null : abas.get(alunosAbaIndice);
            if (abaDeAlunos != null) {
                int coluna = abaDeAlunos.reconhecimento().coluna(Campo.ALUNO);
                List<Linha> mesmas = abaDeAlunos.dados().stream()
                        .filter(l -> chave.equals(Normalizacao.chaveDoNome(AnaliseDaPlanilha.texto(l, coluna)))).toList();
                // Linhas repetidas da mesma pessoa (só a primeira virou dono) não tornam o nome ambíguo.
                Set<Dono> donos = new HashSet<>();
                mesmas.forEach(l -> donos.add(alunosPorLinha.get(l.numero())));
                if (mesmas.size() > 1 && (donos.size() > 1 || donos.contains(null))) {
                    return new Achado(null, "ALUNO_DO_BLOCO_AMBIGUO");
                }
                if (!mesmas.isEmpty()) {
                    Dono d = alunosPorLinha.get(mesmas.getFirst().numero());
                    return d == null ? new Achado(null, "ALUNO_FORA") : new Achado(d, null);
                }
            }
            List<AlunoExistente> mesmos = existentesPorNome.getOrDefault(chave, List.of());
            if (mesmos.size() > 1) {
                return new Achado(null, "ALUNO_EXISTENTE_AMBIGUO");
            }
            if (mesmos.size() == 1) {
                AlunoExistente e = mesmos.getFirst();
                if (e.anonimizado()) {
                    return new Achado(null, "ALUNO_ANONIMIZADO");
                }
                Dono d = donoDoExistente(e.id(), null, chave);
                nomes.putIfAbsent(d, nome);
                return new Achado(d, null);
            }
            String recusa = reservarVaga();
            if (recusa != null) {
                return new Achado(null, recusa);
            }
            Dono d = new Dono(null, null, chave);
            novos.add(new AlunoNovo(d, nome, null, null, null, null, true));
            nomes.put(d, nome);
            return new Achado(d, null);
        }

        /** O dono do aluno que já existe (um só por id; conta como reaproveitado uma vez). */
        private Dono donoDoExistente(UUID id, Integer linha, String chave) {
            Dono d = donosDosExistentes.get(id);
            if (d == null) {
                d = new Dono(linha, id, chave);
                donosDosExistentes.put(id, d);
                reaproveitados++;
            }
            return d;
        }

        /**
         * Reserva a vaga de um aluno novo ativo: a do plano e a do importador (D7). {@code null} = reservou; senão o código do
         * problema, e nenhuma das duas é consumida.
         */
        private String reservarVaga() {
            if (vagas != null && vagas <= 0) {
                return "LIMITE_DO_PLANO";
            }
            if (vagasDoImportador != null && vagasDoImportador <= 0) {
                return "LIMITE_DO_TREINADOR";
            }
            if (vagas != null) {
                vagas--;
            }
            if (vagasDoImportador != null) {
                vagasDoImportador--;
            }
            return null;
        }

        private String telefone(AbaReconhecida aba, Linha l) {
            String t = AnaliseDaPlanilha.texto(l, aba.reconhecimento().coluna(Campo.TELEFONE));
            if (t.isEmpty()) {
                return null;
            }
            try {
                return Formatos.telefone(t);
            } catch (BadRequestException e) {
                problema(aba, l.numero(), Campo.TELEFONE, "TELEFONE_INVALIDO");
                return null;
            }
        }

        /** Objetivo e observações do aluno: só com ALUNO_SENSIVEL_ALTERAR (sem ela ficam fora, sem problema por linha). */
        private String sensivel(AbaReconhecida aba, Linha l, Campo campo, int maximo) {
            if (!ctx.permissoes().sensivel()) {
                return null;
            }
            String t = bloco(AnaliseDaPlanilha.texto(l, aba.reconhecimento().coluna(campo)));
            if (t.length() > maximo) {
                problema(aba, l.numero(), campo, "TEXTO_LONGO_DEMAIS");
                return null;
            }
            return t.isEmpty() ? null : t;
        }

        private void guardarPesoInicial(AbaReconhecida aba, Linha l, Dono dono) {
            Reconhecimento r = aba.reconhecimento();
            Celula peso = LigacaoDeAbas.celula(l, r.coluna(Campo.PESO_INICIAL));
            if (ReconhecimentoDeAbas.vazia(peso)) {
                return;
            }
            Celula inicio = LigacaoDeAbas.celula(l, r.coluna(Campo.DATA_INICIO));
            BigDecimal kg = AnaliseDaPlanilha.pesoKg(peso);
            LocalDate data = ReconhecimentoDeAbas.vazia(inicio) ? null : AnaliseDaPlanilha.data(inicio, leitura.data1904());
            if (kg == null) {
                problema(aba, l.numero(), Campo.PESO_INICIAL, "PESO_INICIAL_INVALIDO");
            } else if (ReconhecimentoDeAbas.vazia(inicio)) {
                problema(aba, l.numero(), Campo.DATA_INICIO, "PESO_INICIAL_SEM_DATA");
            } else if (data == null) {
                problema(aba, l.numero(), Campo.DATA_INICIO, "DATA_INICIO_INVALIDA");
            } else if (data.isAfter(ctx.hoje())) {
                problema(aba, l.numero(), Campo.DATA_INICIO, "DATA_INICIO_NO_FUTURO");
            } else {
                pesoInicial.put(dono, new Object[] {data, kg});
            }
        }

        // ------------------------------------------------------------------------------------- dono de cada linha

        private record Achado(Dono dono, String motivo) {
        }

        /** O aluno dono de uma linha, seguindo as ligações (linha de treino → rotina → aluno); sem dono, o motivo. */
        private Achado dono(int abaIndice, Linha l) {
            if (abaIndice == alunosAbaIndice) {
                Dono d = alunosPorLinha.get(l.numero());
                return d == null ? new Achado(null, "ALUNO_FORA") : new Achado(d, null);
            }
            Ligacao lg = porFilha.get(abaIndice);
            if (lg == null) {
                return new Achado(null, "ABA_SEM_LIGACAO");
            }
            if (AnaliseDaPlanilha.texto(l, lg.colunaFilha()).isEmpty()) {
                return new Achado(null, "SEM_REFERENCIA");
            }
            Integer mae = lg.maes().get(l.numero());
            if (mae == null) {
                List<Integer> candidatas = lg.candidatas().get(l.numero());
                if (candidatas == null) {
                    return new Achado(null, "LINHA_SEM_LIGACAO");
                }
                Integer escolhida = respostasDeLigacao.get(abaIndice + ":" + l.numero());
                if (escolhida == null || !candidatas.contains(escolhida)) {
                    return new Achado(null, "LIGACAO_AMBIGUA");
                }
                mae = escolhida;
            }
            AbaReconhecida abaMae = abas.get(lg.mae());
            if (abaMae.tipo() == TipoDeAba.ALUNOS) {
                Dono d = abaMae.indice() == alunosAbaIndice ? alunosPorLinha.get(mae) : null;
                return d == null ? new Achado(null, "ALUNO_FORA") : new Achado(d, null);
            }
            if (!escolhidos(abaMae).contains(mae)) {
                return new Achado(null, "CABECALHO_NAO_USADO");
            }
            return dono(abaMae.indice(), linhasPorNumero.get(abaMae.indice()).get(mae));
        }

        /**
         * Linhas de rotina (ou de plano de dieta) que valem: uma por aluno. Com a coluna "Ativo", só as ativas; mais de uma
         * para o mesmo aluno = nenhuma (nunca escolhe), como o {@code ativosPorAluno} do script.
         */
        private Set<Integer> escolhidos(AbaReconhecida aba) {
            Set<Integer> pronto = cabecalhosEscolhidos.get(aba.indice());
            if (pronto != null) {
                return pronto;
            }
            Set<Integer> escolhidos = new HashSet<>();
            cabecalhosEscolhidos.put(aba.indice(), escolhidos);
            int cAtivo = aba.reconhecimento().coluna(Campo.ATIVO);
            Map<Dono, List<Integer>> porDono = new LinkedHashMap<>();
            for (Linha l : aba.dados()) {
                Achado a = dono(aba.indice(), l);
                if (a.dono() == null) {
                    problema(aba, l.numero(), null, a.motivo());
                    continue;
                }
                if (cAtivo >= 0 && MontagemDeSeries.logico(LigacaoDeAbas.celula(l, cAtivo)) != MontagemDeSeries.Logico.SIM) {
                    problema(aba, l.numero(), Campo.ATIVO, "INATIVO_IGNORADO");
                    continue;
                }
                porDono.computeIfAbsent(a.dono(), k -> new ArrayList<>()).add(l.numero());
            }
            porDono.forEach((d, linhas) -> {
                if (linhas.size() == 1) {
                    escolhidos.add(linhas.getFirst());
                } else {
                    linhas.forEach(n -> problema(aba, n, Campo.ATIVO, "MAIS_DE_UM_ATIVO_PARA_O_ALUNO"));
                }
            });
            return escolhidos;
        }

        /**
         * Linhas das abas do tipo, por dono (na ordem das abas e das linhas); a linha sem dono vira problema. Na aba de um
         * aluno ou em blocos, cada bloco vai inteiro ao aluno do nome (o bloco sem aluno vira um problema só, na linha
         * do cabeçalho), e a linha leva a parte do bloco (com o título dele).
         */
        private Map<Dono, List<Object[]>> linhasPorDono(TipoDeAba tipo) {
            Map<Dono, List<Object[]>> porDono = new LinkedHashMap<>();
            for (AbaReconhecida aba : abas) {
                if (!aba.emTabela()) {
                    for (AbaReconhecida parte : aba.partes()) {
                        FormatoDasAbas.Bloco b = parte.bloco();
                        if (parte.tipo() != tipo || b == null || parte.dados().isEmpty()) {
                            continue;
                        }
                        Achado a = donoPorNome(b.aluno());
                        if (a.dono() == null) {
                            problema(parte, b.linhaDoCabecalho(), Campo.ALUNO, a.motivo());
                            continue;
                        }
                        for (Linha l : parte.dados()) {
                            porDono.computeIfAbsent(a.dono(), k -> new ArrayList<>()).add(new Object[] {parte, l});
                        }
                    }
                    continue;
                }
                if (aba.tipo() != tipo) {
                    continue;
                }
                for (Linha l : aba.dados()) {
                    Achado a = dono(aba.indice(), l);
                    if (a.dono() == null) {
                        if ("LIGACAO_AMBIGUA".equals(a.motivo())) {
                            ligacoesAmbiguas++;
                        }
                        if (!"CABECALHO_NAO_USADO".equals(a.motivo())) {
                            problema(aba, l.numero(), null, a.motivo());
                        }
                        continue;
                    }
                    porDono.computeIfAbsent(a.dono(), k -> new ArrayList<>()).add(new Object[] {aba, l});
                }
            }
            return porDono;
        }

        // ------------------------------------------------------------------------------------------------- pesos

        private int[] pesos(List<PesoNovo> pesos) {
            Map<UUID, AlunoExistente> existentes = new HashMap<>();
            ctx.alunos().forEach(e -> existentes.put(e.id(), e));
            // Pelo Dono inteiro: o toString dele só mostra a linha, e todo aluno sem linha na aba de alunos (o que já existe
            // e o novo que veio só do nome) sairia igual, juntando os pesos de alunos diferentes no mesmo dia.
            Set<Map.Entry<Dono, LocalDate>> vistos = new HashSet<>();
            int ja = 0;
            for (Map.Entry<Dono, List<Object[]>> e : linhasPorDono(TipoDeAba.PESOS).entrySet()) {
                Dono dono = e.getKey();
                for (Object[] par : e.getValue()) {
                    AbaReconhecida aba = (AbaReconhecida) par[0];
                    Linha l = (Linha) par[1];
                    Reconhecimento r = aba.reconhecimento();
                    Celula data = LigacaoDeAbas.celula(l, r.coluna(Campo.DATA));
                    Celula peso = LigacaoDeAbas.celula(l, r.coluna(Campo.PESO));
                    LocalDate dia = ReconhecimentoDeAbas.vazia(data) ? null : AnaliseDaPlanilha.data(data, leitura.data1904());
                    BigDecimal kg = ReconhecimentoDeAbas.vazia(peso) ? null : AnaliseDaPlanilha.pesoKg(peso);
                    if (ReconhecimentoDeAbas.vazia(data)) {
                        problema(aba, l.numero(), Campo.DATA, "SEM_DATA");
                    } else if (dia == null) {
                        problema(aba, l.numero(), Campo.DATA, "DATA_INVALIDA");
                    } else if (dia.isAfter(ctx.hoje())) {
                        problema(aba, l.numero(), Campo.DATA, "DATA_NO_FUTURO");
                    } else if (ReconhecimentoDeAbas.vazia(peso)) {
                        problema(aba, l.numero(), Campo.PESO, "SEM_PESO");
                    } else if (kg == null) {
                        problema(aba, l.numero(), Campo.PESO, "PESO_INVALIDO");
                    } else if (!vistos.add(Map.entry(dono, dia))) {
                        problema(aba, l.numero(), Campo.DATA, "PESO_REPETIDO");
                    } else if (dono.existente() != null && existentes.get(dono.existente()).datasDePeso().contains(dia)) {
                        ja++;
                    } else {
                        String obs = linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.OBSERVACAO)));
                        if (obs.length() > OBS_PESO) {
                            problema(aba, l.numero(), Campo.OBSERVACAO, "OBSERVACAO_LONGA_DEMAIS");
                            obs = "";
                        }
                        pesos.add(new PesoNovo(dono, dia, kg, obs.isEmpty() ? null : obs));
                    }
                }
            }
            int iniciais = 0;
            for (Map.Entry<Dono, Object[]> e : pesoInicial.entrySet()) {
                LocalDate dia = (LocalDate) e.getValue()[0];
                Dono dono = e.getKey();
                boolean jaTem = dono.existente() != null && existentes.get(dono.existente()).datasDePeso().contains(dia);
                if (vistos.add(Map.entry(dono, dia)) && !jaTem) {
                    pesos.add(new PesoNovo(dono, dia, (BigDecimal) e.getValue()[1], null));
                    iniciais++;
                }
            }
            return new int[] {iniciais, ja};
        }

        // -------------------------------------------------------------------------------------------- exercícios

        /**
         * Exercícios novos na biblioteca: os da aba de lista que a biblioteca não tem (pelo casamento certo) e os nomes de
         * treino respondidos com "criar". Sem BIBLIOTECA_ALTERAR, nenhum (e a parte aparece como pulada).
         */
        private void listaDeExercicios(List<PartePulada> puladas) {
            List<String[]> candidatos = new ArrayList<>();
            for (AbaReconhecida aba : abas) {
                if (aba.tipo() != TipoDeAba.LISTA_DE_EXERCICIOS) {
                    continue;
                }
                Reconhecimento r = aba.reconhecimento();
                for (Linha l : aba.dados()) {
                    String nome = linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.EXERCICIO)));
                    if (nome.isEmpty()) {
                        continue;
                    }
                    if (nome.length() > EXERCICIO_NOME) {
                        problema(aba, l.numero(), Campo.EXERCICIO, "NOME_DO_EXERCICIO_LONGO_DEMAIS");
                        continue;
                    }
                    String grupo = linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.GRUPO_MUSCULAR)));
                    if (grupo.length() > GRUPO) {
                        problema(aba, l.numero(), Campo.GRUPO_MUSCULAR, "TEXTO_LONGO_DEMAIS");
                        grupo = "";
                    }
                    String video = AnaliseDaPlanilha.texto(l, r.coluna(Campo.VIDEO));
                    if (!video.isEmpty() && !ctx.videoValido().test(video)) {
                        problema(aba, l.numero(), Campo.VIDEO, "VIDEO_NAO_ACEITO");
                        video = "";
                    }
                    candidatos.add(new String[] {nome, grupo.isEmpty() ? null : grupo, video.isEmpty() ? null : video});
                }
            }
            for (NomeResolvido n : respostas.exercicios()) {
                if ("CRIAR".equals(n.acao()) && linhaUnica(n.nome()).length() <= EXERCICIO_NOME) {
                    candidatos.add(new String[] {linhaUnica(n.nome()), null, null});
                }
            }
            List<ExercicioNovo> novos = new ArrayList<>();
            Set<String> chaves = new HashSet<>();
            for (String[] c : candidatos) {
                String k = semOrdem(c[0]);
                if (k.isEmpty() || casarExercicio(c[0], CasamentoDeNomes.chave(c[0])).nivel() == Nivel.CERTO
                        || !chaves.add(k)) {
                    continue;
                }
                novos.add(new ExercicioNovo(c[0], c[1], c[2]));
            }
            if (novos.isEmpty()) {
                return;
            }
            if (!ctx.permissoes().biblioteca()) {
                puladas.add(new PartePulada("EXERCICIOS", "BIBLIOTECA_ALTERAR"));
                return;
            }
            novos.forEach(e -> exerciciosNovos.put(semOrdem(e.nome()), e));
        }

        /**
         * O exercício da biblioteca de um nome do treino: resposta "biblioteca" (o id) ou "manter" vencem; depois o
         * casamento certo; a sugestão provável só com "aceitar". "Criar" liga quando o exercício já existe (na
         * confirmação, depois de criado).
         */
        private ExercicioDaBiblioteca exercicio(String nome) {
            String k = CasamentoDeNomes.chave(nome);
            NomeResolvido r = respostasDeExercicio.get(k);
            if (r != null && "BIBLIOTECA".equals(r.acao())) {
                return exercicioPorId.get(r.id());
            }
            if (r != null && "MANTER".equals(r.acao())) {
                return null;
            }
            Resultado c = casarExercicio(nome, k);
            if (c.nivel() == Nivel.CERTO) {
                return exercicioPorNome.get(c.candidato());
            }
            if (c.nivel() == Nivel.PROVAVEL) {
                if (r != null && "ACEITAR".equals(r.acao())) {
                    return exercicioPorNome.get(c.candidato());
                }
                if (r == null && !exerciciosNovos.containsKey(semOrdem(nome))) {
                    exerciciosProvaveis.add(k);
                }
            }
            return null;
        }

        private AlimentoDaBiblioteca alimento(String nome) {
            String k = CasamentoDeNomes.chave(nome);
            NomeResolvido r = respostasDeAlimento.get(k);
            if (r != null && "BIBLIOTECA".equals(r.acao())) {
                return alimentoPorId.get(r.id());
            }
            if (r != null && ("MANTER".equals(r.acao()) || "CRIAR".equals(r.acao()))) {
                return null;
            }
            Resultado c = casamentosDeAlimento.computeIfAbsent(k, x -> bibliotecaDeAlimentos.casar(nome));
            if (c.nivel() == Nivel.CERTO) {
                return alimentoPorNome.get(c.candidato());
            }
            if (c.nivel() == Nivel.PROVAVEL) {
                if (r != null && "ACEITAR".equals(r.acao())) {
                    return alimentoPorNome.get(c.candidato());
                }
                if (r == null) {
                    alimentosProvaveis.add(k);
                }
            }
            return null;
        }

        /** {@code chave} = {@code CasamentoDeNomes.chave(nome)}: o casamento só depende dela. */
        private Resultado casarExercicio(String nome, String chave) {
            return casamentosDeExercicio.computeIfAbsent(chave, x -> bibliotecaDeExercicios.casar(nome));
        }

        // ------------------------------------------------------------------------------------------------ treino

        private void treinos(Map<Dono, ConteudoTreino> saida) {
            for (Map.Entry<Dono, List<Object[]>> e : linhasPorDono(TipoDeAba.TREINO).entrySet()) {
                List<Object[]> linhas = e.getValue();
                AbaReconhecida primeiraAba = (AbaReconhecida) linhas.getFirst()[0];
                Map<String, List<Object[]>> porTreino = new LinkedHashMap<>();
                for (Object[] par : linhas) {
                    AbaReconhecida aba = (AbaReconhecida) par[0];
                    Linha l = (Linha) par[1];
                    Reconhecimento r = aba.reconhecimento();
                    String letra = linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.LETRA_TREINO))).toUpperCase(Locale.ROOT);
                    String nomeTreino = nomeDoTreino(aba, l);
                    if (r.tem(Campo.LETRA_TREINO) && letra.isEmpty()) {
                        problema(aba, l.numero(), Campo.LETRA_TREINO, "EXERCICIO_SEM_LETRA_DO_TREINO");
                        continue;
                    }
                    String chave = r.tem(Campo.LETRA_TREINO) ? letra : nomeTreino.toLowerCase(Locale.ROOT);
                    porTreino.computeIfAbsent(chave, k -> new ArrayList<>()).add(par);
                }
                List<String> ordemDasChaves = new ArrayList<>(porTreino.keySet());
                if (primeiraAba.reconhecimento().tem(Campo.LETRA_TREINO)) {
                    ordemDasChaves.sort(Comparator.naturalOrder());
                }
                List<Sessao> sessoes = new ArrayList<>();
                for (String chave : ordemDasChaves) {
                    List<Object[]> doTreino = porTreino.get(chave);
                    AbaReconhecida aba = (AbaReconhecida) doTreino.getFirst()[0];
                    Linha primeira = (Linha) doTreino.getFirst()[1];
                    if (sessoes.size() == SESSOES) {
                        problema(aba, primeira.numero(), null, "TREINOS_DEMAIS");
                        break;
                    }
                    Sessao s = sessao(chave, doTreino);
                    if (s != null) {
                        sessoes.add(s);
                    }
                }
                if (sessoes.isEmpty()) {
                    continue;
                }
                ConteudoTreino conteudo = new ConteudoTreino(null, orientacoesDaRotina(e.getKey()), List.copyOf(sessoes),
                        ctx.metodologia());
                saida.put(e.getKey(), conteudo);
            }
        }

        private Sessao sessao(String chave, List<Object[]> doTreino) {
            AbaReconhecida aba = (AbaReconhecida) doTreino.getFirst()[0];
            Linha primeira = (Linha) doTreino.getFirst()[1];
            Reconhecimento r = aba.reconhecimento();
            String nome = nomeDoTreino(aba, primeira);
            if (nome.isEmpty()) {
                nome = chave.isEmpty() ? "Treino" : "Treino " + chave;
                if (r.tem(Campo.NOME_TREINO) || r.tem(Campo.LETRA_TREINO)) {
                    problema(aba, primeira.numero(), Campo.NOME_TREINO, "TREINO_SEM_NOME");
                }
            }
            nome = cortar(aba, primeira.numero(), Campo.NOME_TREINO, nome, SESSAO_NOME);
            List<Object[]> ordenados = new ArrayList<>(doTreino);
            ordenados.sort(Comparator.comparing((Object[] p) -> {
                Reconhecimento rr = ((AbaReconhecida) p[0]).reconhecimento();
                MontagemDeSeries.Numero n = MontagemDeSeries.numero(LigacaoDeAbas.celula((Linha) p[1], rr.coluna(Campo.ORDEM)));
                return n.valor() == null ? BigDecimal.valueOf(Long.MAX_VALUE) : n.valor();
            }));
            List<ExercicioPlano> exercicios = new ArrayList<>();
            for (Object[] par : ordenados) {
                AbaReconhecida a = (AbaReconhecida) par[0];
                Linha l = (Linha) par[1];
                if (exercicios.size() == EXERCICIOS_POR_SESSAO) {
                    problema(a, l.numero(), null, "EXERCICIOS_DEMAIS_NO_TREINO");
                    break;
                }
                ExercicioPlano ex = exercicioDaLinha(a, l);
                if (ex != null) {
                    exercicios.add(ex);
                }
            }
            if (exercicios.isEmpty()) {
                return null;
            }
            return new Sessao(UUID.randomUUID(), nome, diaDaSemana(nome), ConteudoTreino.TREINO, null, null, null,
                    List.copyOf(exercicios), List.of());
        }

        /** O nome do treino da linha: a coluna "Nome do treino"; sem ela, o título do bloco (aba de um aluno ou blocos). */
        private String nomeDoTreino(AbaReconhecida aba, Linha l) {
            String nome = linhaUnica(AnaliseDaPlanilha.texto(l, aba.reconhecimento().coluna(Campo.NOME_TREINO)));
            FormatoDasAbas.Bloco b = aba.bloco();
            return nome.isEmpty() && b != null && b.titulo() != null ? linhaUnica(b.titulo()) : nome;
        }

        private ExercicioPlano exercicioDaLinha(AbaReconhecida aba, Linha l) {
            Reconhecimento r = aba.reconhecimento();
            String completo = linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.EXERCICIO)));
            if (completo.isEmpty()) {
                problema(aba, l.numero(), Campo.EXERCICIO, "EXERCICIO_SEM_NOME");
                return null;
            }
            List<String> obs = new ArrayList<>();
            String nome = completo;
            if (completo.length() > EXERCICIO_NOME) {
                // O nome inteiro não cabe; o começo vira o nome e o inteiro fica na observação (nada se perde).
                problema(aba, l.numero(), Campo.EXERCICIO, "NOME_DO_EXERCICIO_CORTADO");
                nome = completo.substring(0, EXERCICIO_NOME).strip();
                obs.add("Nome completo: " + completo);
            }
            String observacao = bloco(AnaliseDaPlanilha.texto(l, r.coluna(Campo.OBSERVACAO)));
            if (!observacao.isEmpty()) {
                obs.add(observacao);
            }
            String video = AnaliseDaPlanilha.texto(l, r.coluna(Campo.VIDEO));
            if (!video.isEmpty() && !ctx.videoValido().test(video)) {
                problema(aba, l.numero(), Campo.VIDEO, "VIDEO_NAO_ACEITO");
                video = "";
            }
            boolean formatoDeContagem = r.tem(Campo.SERIES_TRABALHO) || r.tem(Campo.SERIES_PREPARACAO)
                    || r.tem(Campo.TOP_SET) || r.tem(Campo.BACK_OFF);
            List<Serie> series = formatoDeContagem ? seriesPorContagem(aba, l) : seriesPorPrescricao(aba, l, obs);
            if (formatoDeContagem) {
                String descanso = linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.DESCANSO)));
                if (!descanso.isEmpty()) {
                    obs.add("Descanso: " + descanso);
                }
            }
            if (series.isEmpty()) {
                problema(aba, l.numero(), null, "EXERCICIO_SEM_SERIE");
            }
            String texto = String.join("\n", obs);
            if (texto.length() > EXERCICIO_OBS) {
                problema(aba, l.numero(), Campo.OBSERVACAO, "OBSERVACAO_CORTADA");
                texto = texto.substring(0, EXERCICIO_OBS).strip();
            }
            ExercicioDaBiblioteca par = exercicio(nome);
            String modalidade = par == null || ConteudoTreino.CARDIO.equals(par.modalidade()) ? null : par.modalidade();
            String videoUrl = !video.isEmpty() ? video : par == null ? null : par.videoUrl();
            return new ExercicioPlano(UUID.randomUUID(), par == null ? null : par.id(), nome, modalidade, videoUrl,
                    texto.isEmpty() ? null : texto, true, "kg", List.copyOf(series), null, null, null);
        }

        /** O formato com colunas de contagem (WS, FS, TS, BO): o {@code montarSeries} do script. */
        private List<Serie> seriesPorContagem(AbaReconhecida aba, Linha l) {
            Reconhecimento r = aba.reconhecimento();
            MontagemDeSeries.Entrada entrada = new MontagemDeSeries.Entrada(
                    MontagemDeSeries.numero(LigacaoDeAbas.celula(l, r.coluna(Campo.SERIES_TRABALHO))),
                    MontagemDeSeries.numero(LigacaoDeAbas.celula(l, r.coluna(Campo.SERIES_PREPARACAO))),
                    MontagemDeSeries.logico(LigacaoDeAbas.celula(l, r.coluna(Campo.TOP_SET))),
                    MontagemDeSeries.logico(LigacaoDeAbas.celula(l, r.coluna(Campo.BACK_OFF))),
                    MontagemDeSeries.percentual(LigacaoDeAbas.celula(l, r.coluna(Campo.BACK_OFF_PERCENTUAL))),
                    LeitorDePrescricao.faixaDeRepeticoes(LigacaoDeAbas.celula(l, r.coluna(Campo.REPETICOES)), leitura.data1904()));
            MontagemDeSeries.Resultado res = MontagemDeSeries.montar(entrada, metodologia);
            res.avisos().forEach(a -> problema(aba, l.numero(), null, a));
            if (res.faixaRecuperada()) {
                faixasDeData++;
            }
            return res.series();
        }

        /**
         * Formato livre (uma coluna de prescrição, ou séries e repetições separadas): o que o {@link LeitorDePrescricao}
         * entende das colunas da linha é juntado (o primeiro valor de cada coisa vale) e vira séries pelo
         * {@link MontagemDeSeries#porPrescricao}. O descanso vem da coluna "Descanso" (só tempo com unidade) ou do texto
         * da prescrição. O texto original vai para a observação sempre que algo dele não coube nas séries (carga em kg,
         * técnica, sobra), quando nenhuma série nasceu, ou quando a técnica entrou com o padrão da metodologia.
         */
        private List<Serie> seriesPorPrescricao(AbaReconhecida aba, Linha l, List<String> obs) {
            Reconhecimento r = aba.reconhecimento();
            Integer quantidade = null;
            Integer min = null;
            Integer max = null;
            List<Integer> piramide = null;
            boolean amrap = false;
            boolean falha = false;
            Integer duracao = null;
            Integer descanso = null;
            Integer rir = null;
            BigDecimal rpe = null;
            LeitorDePrescricao.TecnicaEscrita tecnica = null;
            boolean tecnicasDiferentes = false;
            List<String> foraDasSeries = new ArrayList<>();
            List<String> todos = new ArrayList<>();
            for (Campo campo : List.of(Campo.SERIES, Campo.PRESCRICAO, Campo.REPETICOES, Campo.CARGA)) {
                Celula c = LigacaoDeAbas.celula(l, r.coluna(campo));
                if (ReconhecimentoDeAbas.vazia(c) || c.erro()) {
                    continue;
                }
                todos.add(c.numero() ? c.texto() : linhaUnica(c.texto()));
                if (campo == Campo.SERIES && c.numero()) {
                    MontagemDeSeries.Numero n = MontagemDeSeries.numero(c);
                    boolean ok = n.valor() != null && n.valor().stripTrailingZeros().scale() <= 0
                            && n.valor().compareTo(BigDecimal.ONE) >= 0
                            && n.valor().compareTo(BigDecimal.valueOf(LeitorDePrescricao.SERIES_MAXIMAS)) <= 0;
                    if (ok && quantidade == null) {
                        quantidade = n.valor().intValueExact();
                    } else if (!ok) {
                        foraDasSeries.add(c.texto());
                    }
                    continue;
                }
                Prescricao p = LeitorDePrescricao.ler(c, leitura.data1904());
                if (p.faixaDeData()) {
                    faixasDeData++;
                }
                if (p.piramide() != null && piramide == null && min == null) {
                    piramide = p.piramide();
                    if (quantidade == null && campo != Campo.REPETICOES) {
                        quantidade = p.series();
                    }
                } else if (quantidade == null && p.series() != null) {
                    quantidade = p.series();
                }
                if (min == null && piramide == null && p.repsMin() != null) {
                    min = p.repsMin();
                    max = p.repsMax();
                }
                amrap |= p.amrap();
                falha |= p.ateAFalha();
                duracao = duracao == null ? p.duracaoSegundos() : duracao;
                descanso = descanso == null ? p.descansoSegundos() : descanso;
                rir = rir == null ? p.rir() : rir;
                rpe = rpe == null ? p.rpe() : rpe;
                if (p.tecnica() != null) {
                    tecnicasDiferentes |= tecnica != null && tecnica.tipo() != p.tecnica().tipo();
                    tecnica = tecnica == null ? p.tecnica() : tecnica;
                }
                boolean tudoNasSeries = p.cargaKg() == null && p.tecnicas().isEmpty() && p.sobra().isEmpty();
                if (!tudoNasSeries && !c.numero()) {
                    foraDasSeries.add(linhaUnica(c.texto()));
                }
            }
            Celula colunaDescanso = LigacaoDeAbas.celula(l, r.coluna(Campo.DESCANSO));
            String textoDescanso = ReconhecimentoDeAbas.vazia(colunaDescanso) || colunaDescanso.erro() ? ""
                    : linhaUnica(colunaDescanso.texto());
            Integer daColuna = colunaDescanso != null && !colunaDescanso.numero() ? LeitorDePrescricao.descanso(textoDescanso) : null;
            if (daColuna != null) {
                descanso = daColuna;
            }
            MontagemDeSeries.PorPrescricao res = MontagemDeSeries.porPrescricao(new MontagemDeSeries.Prescrita(quantidade, min,
                    max, piramide, amrap, falha, duracao, descanso, rir, rpe, tecnicasDiferentes ? null : tecnica), metodologia);
            res.avisos().forEach(a -> problema(aba, l.numero(), null, a));
            if (!textoDescanso.isEmpty() && (daColuna == null || res.series().isEmpty())) {
                obs.add("Descanso: " + textoDescanso);
            }
            obs.addAll(res.observacoes());
            List<String> texto = res.series().isEmpty() || res.manterTexto() ? todos : foraDasSeries;
            if (!texto.isEmpty()) {
                obs.add("Prescrição na planilha: " + String.join("; ", texto));
            }
            return res.series();
        }

        /** Orientações do treino: as colunas de texto da linha da rotina que não são identificação, com o título. */
        private String orientacoesDaRotina(Dono dono) {
            for (AbaReconhecida aba : abas) {
                if (aba.tipo() != TipoDeAba.ROTINAS) {
                    continue;
                }
                for (Integer n : escolhidos(aba)) {
                    Linha l = linhasPorNumero.get(aba.indice()).get(n);
                    if (dono.equals(dono(aba.indice(), l).dono())) {
                        String texto = String.join("\n\n", textosLivres(aba, l, IDENTIFICACAO));
                        return texto.isEmpty() ? null : cortar(aba, n, null, texto, ORIENTACOES_TREINO);
                    }
                }
            }
            return null;
        }

        /** "Título da coluna: texto" de cada célula de texto da linha fora das colunas {@code fora}. */
        private List<String> textosLivres(AbaReconhecida aba, Linha l, Set<Campo> fora) {
            List<String> cabecalho = cabecalho(aba);
            Set<Integer> excluidas = new HashSet<>();
            aba.reconhecimento().campos().forEach((campo, col) -> {
                if (fora.contains(campo)) {
                    excluidas.add(col);
                }
            });
            List<String> saida = new ArrayList<>();
            for (int i = 0; i < l.celulas().size(); i++) {
                Celula c = l.celulas().get(i);
                if (excluidas.contains(i) || c.numero() || c.erro() || c.texto().isBlank()
                        || "verdadeiro".equals(c.texto()) || "falso".equals(c.texto())) {
                    continue;
                }
                String titulo = i < cabecalho.size() ? cabecalho.get(i) : "";
                String texto = bloco(c.texto());
                saida.add(titulo.isEmpty() ? texto : titulo + ": " + texto);
            }
            return saida;
        }

        private List<String> cabecalho(AbaReconhecida aba) {
            int posicao = aba.reconhecimento().posicaoDoCabecalho();
            if (posicao < 0) {
                return List.of();
            }
            AbaLida lida = leitura.abas().get(aba.indice());
            return lida.linhas().get(posicao).celulas().stream().map(c -> c.numero() ? "" : linhaUnica(c.texto())).toList();
        }

        // ------------------------------------------------------------------------------------------------- dieta

        private void dietas(Map<Dono, ConteudoDieta> saida) {
            Map<Dono, List<Object[]>> itens = linhasPorDono(TipoDeAba.DIETA);
            Map<Dono, List<Object[]>> suplementos = linhasPorDono(TipoDeAba.SUPLEMENTOS);
            Set<Dono> donos = new java.util.LinkedHashSet<>(itens.keySet());
            donos.addAll(suplementos.keySet());
            for (Dono d : donos) {
                List<ConteudoDieta.Refeicao> refeicoes = refeicoes(itens.getOrDefault(d, List.of()));
                List<ConteudoDieta.Suplemento> suplementacao = new ArrayList<>();
                List<ConteudoDieta.Ergogenico> ergogenicos = new ArrayList<>();
                suplementos(suplementos.getOrDefault(d, List.of()), suplementacao, ergogenicos);
                if (refeicoes.isEmpty() && suplementacao.isEmpty() && ergogenicos.isEmpty()) {
                    continue;
                }
                List<ConteudoDieta.Orientacao> orientacoes = new ArrayList<>();
                String observacoes = cabecalhoDoPlano(d, orientacoes);
                saida.put(d, new ConteudoDieta(null, null, null, List.copyOf(refeicoes), List.copyOf(orientacoes), observacoes,
                        List.copyOf(suplementacao), ergogenicos.isEmpty() ? null : List.copyOf(ergogenicos)));
            }
        }

        /** Orientações (colunas de texto do plano) e observações gerais (a coluna de observação) da linha do plano. */
        private String cabecalhoDoPlano(Dono dono, List<ConteudoDieta.Orientacao> orientacoes) {
            for (AbaReconhecida aba : abas) {
                if (aba.tipo() != TipoDeAba.PLANOS_DE_DIETA) {
                    continue;
                }
                for (Integer n : escolhidos(aba)) {
                    Linha l = linhasPorNumero.get(aba.indice()).get(n);
                    if (!dono.equals(dono(aba.indice(), l).dono())) {
                        continue;
                    }
                    Set<Campo> fora = EnumSet.copyOf(IDENTIFICACAO);
                    fora.add(Campo.OBSERVACAO);
                    for (String t : textosLivres(aba, l, fora)) {
                        if (orientacoes.size() == ORIENTACOES) {
                            problema(aba, n, null, "ORIENTACOES_DEMAIS");
                            break;
                        }
                        int dois = t.indexOf(": ");
                        String titulo = dois > 0 ? t.substring(0, dois) : "Orientação";
                        String texto = dois > 0 ? t.substring(dois + 2) : t;
                        orientacoes.add(new ConteudoDieta.Orientacao(cortar(aba, n, null, titulo, ORIENTACAO_TITULO),
                                cortar(aba, n, null, texto, ORIENTACAO_TEXTO)));
                    }
                    String obs = bloco(AnaliseDaPlanilha.texto(l, aba.reconhecimento().coluna(Campo.OBSERVACAO)));
                    return obs.isEmpty() ? null : cortar(aba, n, Campo.OBSERVACAO, obs, OBSERVACOES_DIETA);
                }
            }
            return null;
        }

        private List<ConteudoDieta.Refeicao> refeicoes(List<Object[]> linhas) {
            Map<String, List<Object[]>> porRefeicao = new LinkedHashMap<>();
            Map<String, Integer> numeroDaRefeicao = new HashMap<>();
            for (Object[] par : linhas) {
                AbaReconhecida aba = (AbaReconhecida) par[0];
                Linha l = (Linha) par[1];
                Reconhecimento r = aba.reconhecimento();
                Celula ref = LigacaoDeAbas.celula(l, r.coluna(Campo.REFEICAO));
                String chave;
                if (!r.tem(Campo.REFEICAO)) {
                    chave = tituloDaRefeicao(aba, l).toLowerCase(Locale.ROOT);
                } else if (ReconhecimentoDeAbas.vazia(ref)) {
                    problema(aba, l.numero(), Campo.REFEICAO, "ITEM_SEM_REFEICAO");
                    continue;
                } else {
                    MontagemDeSeries.Numero n = MontagemDeSeries.numero(ref);
                    boolean inteiro = n.valor() != null && n.valor().stripTrailingZeros().scale() <= 0;
                    chave = inteiro ? "#" + n.valor().intValue() : linhaUnica(ref.texto()).toLowerCase(Locale.ROOT);
                    if (inteiro) {
                        numeroDaRefeicao.put(chave, n.valor().intValue());
                    }
                }
                porRefeicao.computeIfAbsent(chave, k -> new ArrayList<>()).add(par);
            }
            List<String> chaves = new ArrayList<>(porRefeicao.keySet());
            chaves.sort(Comparator.comparing((String k) -> numeroDaRefeicao.getOrDefault(k, Integer.MAX_VALUE)));
            List<ConteudoDieta.Refeicao> refeicoes = new ArrayList<>();
            for (String chave : chaves) {
                List<Object[]> daRefeicao = porRefeicao.get(chave);
                AbaReconhecida aba = (AbaReconhecida) daRefeicao.getFirst()[0];
                Linha primeira = (Linha) daRefeicao.getFirst()[1];
                if (refeicoes.size() == REFEICOES) {
                    problema(aba, primeira.numero(), null, "REFEICOES_DEMAIS");
                    break;
                }
                ConteudoDieta.Refeicao refeicao = refeicao(chave, numeroDaRefeicao.get(chave), daRefeicao);
                if (refeicao != null) {
                    refeicoes.add(refeicao);
                }
            }
            return refeicoes;
        }

        private ConteudoDieta.Refeicao refeicao(String chave, Integer numero, List<Object[]> linhas) {
            AbaReconhecida aba = (AbaReconhecida) linhas.getFirst()[0];
            Linha primeira = (Linha) linhas.getFirst()[1];
            Reconhecimento r = aba.reconhecimento();
            Set<String> rotulos = new HashSet<>();
            for (Object[] par : linhas) {
                Reconhecimento rr = ((AbaReconhecida) par[0]).reconhecimento();
                String rot = linhaUnica(AnaliseDaPlanilha.texto((Linha) par[1], rr.coluna(Campo.OPCAO)));
                if (!rot.isEmpty()) {
                    rotulos.add(rot);
                }
            }
            Map<String, List<Object[]>> porOpcao = new java.util.TreeMap<>();
            List<String> dicas = new ArrayList<>();
            for (Object[] par : linhas) {
                AbaReconhecida a = (AbaReconhecida) par[0];
                Linha l = (Linha) par[1];
                Reconhecimento rr = a.reconhecimento();
                String alimento = linhaUnica(AnaliseDaPlanilha.texto(l, rr.coluna(Campo.ALIMENTO)));
                if (alimento.isEmpty()) {
                    problema(a, l.numero(), Campo.ALIMENTO, "ITEM_SEM_ALIMENTO");
                    continue;
                }
                String rotulo = linhaUnica(AnaliseDaPlanilha.texto(l, rr.coluna(Campo.OPCAO)));
                if (rotulo.isEmpty()) {
                    if (!rotulos.isEmpty()) {
                        problema(a, l.numero(), Campo.OPCAO, "ITEM_SEM_OPCAO");
                        continue;
                    }
                    rotulo = "A";
                }
                rotulo = cortar(a, l.numero(), Campo.OPCAO, rotulo, ROTULO);
                porOpcao.computeIfAbsent(rotulo, k -> new ArrayList<>()).add(par);
                String dica = linhaUnica(AnaliseDaPlanilha.texto(l, rr.coluna(Campo.OBSERVACAO)));
                if (!dica.isEmpty()) {
                    dicas.add(cortar(a, l.numero(), Campo.ALIMENTO, alimento, ITEM_NOME) + ": " + dica);
                }
            }
            if (porOpcao.isEmpty()) {
                return null;
            }
            List<ConteudoDieta.Opcao> opcoes = new ArrayList<>();
            for (Map.Entry<String, List<Object[]>> e : porOpcao.entrySet()) {
                if (opcoes.size() == OPCOES) {
                    problema(aba, primeira.numero(), Campo.OPCAO, "OPCOES_DEMAIS");
                    break;
                }
                List<Object[]> ordenados = new ArrayList<>(e.getValue());
                ordenados.sort(Comparator.comparing((Object[] p) -> {
                    Reconhecimento rr = ((AbaReconhecida) p[0]).reconhecimento();
                    MontagemDeSeries.Numero n = MontagemDeSeries.numero(LigacaoDeAbas.celula((Linha) p[1], rr.coluna(Campo.ORDEM)));
                    return n.valor() == null ? BigDecimal.valueOf(Long.MAX_VALUE) : n.valor();
                }));
                List<ConteudoDieta.Item> itens = new ArrayList<>();
                for (Object[] par : ordenados) {
                    if (itens.size() == ITENS) {
                        problema((AbaReconhecida) par[0], ((Linha) par[1]).numero(), null, "ITENS_DEMAIS_NA_OPCAO");
                        break;
                    }
                    itens.add(item((AbaReconhecida) par[0], (Linha) par[1]));
                }
                opcoes.add(new ConteudoDieta.Opcao(UUID.randomUUID(), e.getKey(), List.copyOf(itens)));
            }
            String titulo = tituloDaRefeicao(aba, primeira);
            if (titulo.isEmpty() && numero == null && !chave.isEmpty()) {
                titulo = linhaUnica(AnaliseDaPlanilha.texto(primeira, r.coluna(Campo.REFEICAO)));
            }
            if (titulo.isEmpty()) {
                titulo = numero != null ? "Refeição " + numero : "Refeição";
                problema(aba, primeira.numero(), Campo.TITULO, "REFEICAO_SEM_TITULO");
            }
            String obs = String.join("\n", dicas);
            return new ConteudoDieta.Refeicao(UUID.randomUUID(), cortar(aba, primeira.numero(), Campo.TITULO, titulo, REFEICAO_NOME),
                    null, obs.isEmpty() ? null : cortar(aba, primeira.numero(), Campo.OBSERVACAO, obs, REFEICAO_OBS),
                    List.copyOf(opcoes));
        }

        /** O título da refeição: a coluna "Título"; sem ela, o título do bloco (aba de um aluno ou blocos). */
        private String tituloDaRefeicao(AbaReconhecida aba, Linha l) {
            String titulo = linhaUnica(AnaliseDaPlanilha.texto(l, aba.reconhecimento().coluna(Campo.TITULO)));
            FormatoDasAbas.Bloco b = aba.bloco();
            return titulo.isEmpty() && b != null && b.titulo() != null ? linhaUnica(b.titulo()) : titulo;
        }

        private ConteudoDieta.Item item(AbaReconhecida aba, Linha l) {
            Reconhecimento r = aba.reconhecimento();
            String nome = cortar(aba, l.numero(), Campo.ALIMENTO, linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.ALIMENTO))), ITEM_NOME);
            MontagemDeSeries.Numero q = MontagemDeSeries.numero(LigacaoDeAbas.celula(l, r.coluna(Campo.QUANTIDADE)));
            BigDecimal quantidade = q.valor() != null && q.valor().signum() > 0 ? q.valor() : null;
            if (quantidade == null) {
                problema(aba, l.numero(), Campo.QUANTIDADE, "QUANTIDADE_AUSENTE_OU_INVALIDA");
            }
            String modo = Normalizacao.chaveDoNome(AnaliseDaPlanilha.texto(l, r.coluna(Campo.UNIDADE)));
            String unidade = Set.of("g", "ml", "un").contains(modo) ? modo : "g";
            if (!modo.isEmpty() && !unidade.equals(modo)) {
                problema(aba, l.numero(), Campo.UNIDADE, "UNIDADE_DESCONHECIDA");
            }
            BigDecimal kcal = nutriente(aba, l, Campo.KCAL);
            if (kcal == null) {
                problema(aba, l.numero(), Campo.KCAL, "ITEM_SEM_KCAL");
            }
            AlimentoDaBiblioteca par = alimento(nome);
            return new ConteudoDieta.Item(UUID.randomUUID(), par == null ? null : par.id(), nome, quantidade, unidade, kcal,
                    nutriente(aba, l, Campo.PROTEINA), nutriente(aba, l, Campo.CARBOIDRATO), nutriente(aba, l, Campo.GORDURA),
                    par == null);
        }

        /** Valor nutricional como está na planilha (0 a 99999); ausente fica nulo, nunca zero. */
        private BigDecimal nutriente(AbaReconhecida aba, Linha l, Campo campo) {
            int col = aba.reconhecimento().coluna(campo);
            MontagemDeSeries.Numero n = MontagemDeSeries.numero(LigacaoDeAbas.celula(l, col));
            if (!n.presente()) {
                return null;
            }
            if (n.valor() == null || n.valor().signum() < 0 || n.valor().compareTo(NUTRIENTE_MAXIMO) > 0) {
                problema(aba, l.numero(), campo, "VALOR_NUTRICIONAL_INVALIDO");
                return null;
            }
            return n.valor();
        }

        private void suplementos(List<Object[]> linhas, List<ConteudoDieta.Suplemento> suplementacao,
                                 List<ConteudoDieta.Ergogenico> ergogenicos) {
            for (Object[] par : linhas) {
                AbaReconhecida aba = (AbaReconhecida) par[0];
                Linha l = (Linha) par[1];
                Reconhecimento r = aba.reconhecimento();
                String nome = linhaUnica(AnaliseDaPlanilha.texto(l, r.coluna(Campo.SUPLEMENTO)));
                if (nome.isEmpty()) {
                    problema(aba, l.numero(), Campo.SUPLEMENTO, "SUPLEMENTO_SEM_NOME");
                    continue;
                }
                String dose = textoOuNulo(aba, l, Campo.DOSE, CAMPO_SUPLEMENTO);
                String horario = textoOuNulo(aba, l, Campo.HORARIO, CAMPO_SUPLEMENTO);
                String obs = textoOuNulo(aba, l, Campo.OBSERVACAO, OBS_SUPLEMENTO);
                String cortado = cortar(aba, l.numero(), Campo.SUPLEMENTO, nome, CAMPO_SUPLEMENTO);
                if ("SUPLEMENTO".equals(destino(nome))) {
                    if (suplementacao.size() == SUPLEMENTOS) {
                        problema(aba, l.numero(), Campo.SUPLEMENTO, "SUPLEMENTOS_DEMAIS");
                        continue;
                    }
                    suplementacao.add(new ConteudoDieta.Suplemento(UUID.randomUUID(), cortado, dose, horario, obs, null, null, null));
                } else if (!ctx.permissoes().ergogenicos()) {
                    sensiveisPulados++;
                } else if (ergogenicos.size() == SUPLEMENTOS) {
                    problema(aba, l.numero(), Campo.SUPLEMENTO, "MEDICACAO_DEMAIS");
                } else {
                    ergogenicos.add(new ConteudoDieta.Ergogenico(UUID.randomUUID(), cortado, null, null, dose, horario, obs, null));
                }
            }
        }

        /**
         * Para onde vai um nome da aba de suplementos: a resposta do treinador; senão o que a biblioteca de ergogênicos
         * reconhece (por palavras contidas, a de ergogênicos sempre na frente), depois a de suplementos; o que nenhuma
         * reconhece vai para a lista sensível e fica pendente.
         */
        private String destino(String nome) {
            String k = nomeDeSuplemento(nome);
            String resposta = respostasDeSuplemento.get(k);
            if (resposta != null) {
                return resposta;
            }
            if (ctx.ergogenicos().stream().anyMatch(r -> parecido(k, nomeDeSuplemento(r)))) {
                return "SENSIVEL";
            }
            if (ctx.suplementos().stream().anyMatch(r -> parecido(k, nomeDeSuplemento(r)))) {
                return "SUPLEMENTO";
            }
            suplementosPendentes.add(k);
            return "SENSIVEL";
        }

        private String textoOuNulo(AbaReconhecida aba, Linha l, Campo campo, int maximo) {
            String t = linhaUnica(AnaliseDaPlanilha.texto(l, aba.reconhecimento().coluna(campo)));
            return t.isEmpty() ? null : cortar(aba, l.numero(), campo, t, maximo);
        }

        private String cortar(AbaReconhecida aba, int linha, Campo campo, String valor, int maximo) {
            if (valor.length() <= maximo) {
                return valor;
            }
            problema(aba, linha, campo, "TEXTO_CORTADO");
            return valor.substring(0, maximo).strip();
        }
    }

    /** Uma lista de palavras dentro da outra (em qualquer posição), como o {@code parecido} do script. */
    static boolean parecido(String a, String b) {
        List<String> pa = a.isEmpty() ? List.of() : List.of(a.split(" "));
        List<String> pb = b.isEmpty() ? List.of() : List.of(b.split(" "));
        return (!pa.isEmpty() && pb.containsAll(pa)) || (!pb.isEmpty() && pa.containsAll(pb));
    }

    private static String semOrdem(String nome) {
        String k = CasamentoDeNomes.chave(nome);
        if (k.isEmpty()) {
            return k;
        }
        String[] p = k.split(" ");
        java.util.Arrays.sort(p);
        return String.join(" ", p);
    }

    private static String linhaUnica(String t) {
        return t == null ? "" : t.replaceAll("\\s+", " ").strip();
    }

    private static String bloco(String t) {
        if (t == null) {
            return "";
        }
        return t.replaceAll("\\r\\n?", "\n").replaceAll("[ \\t]+", " ").replaceAll(" ?\\n ?", "\n")
                .replaceAll("\\n{3,}", "\n\n").strip();
    }
}
