package br.com.treinos.api.execucao;

import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.ligacoes.RegrasDeLigacao;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.treino.PedidoDoCardio;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * Mapa dos uids de uma versão publicada do treino: onde está cada série (sessão e exercício), se é de trabalho, a
 * unidade e a posição no plano. Serve para conferir o registro do aluno e para mostrar o histórico com nomes: o tipo da
 * série sai como o NOME que a metodologia da versão dá ao código (sem metodologia na versão, a padrão; se o código não
 * existe nela, o próprio código; série de exercício de cardio, "Cardio").
 */
public final class IndiceVersao {

    /** Nome da série de um exercício de cardio no histórico (ela não tem tipo). */
    static final String CARDIO = "Cardio";

    /**
     * @param trabalho          carga de trabalho: a base sugerida para o próximo treino ({@code serie_trabalho})
     * @param contaNoProgresso  entra no progresso: papel {@code TRABALHO} na metodologia da versão, ou carga de trabalho
     * @param etapas            quantas etapas o aluno registra dentro da série; {@code null} = a série inteira
     * @param simples           série sem técnica nenhuma (cluster, rest-pause, drop-set, descritivas...), sem etapas, de
     *                          exercício com carga em kg, que não é cardio; para recorde pessoal, ver {@link IndiceVersao#simples}
     * @param codigo            código do tipo da série ({@code WORKING}...); {@code null} no cardio (que não tem tipo)
     * @param ordemNoTipo       quantas séries do mesmo código vêm até esta no mesmo exercício (1 = a primeira): é como a
     *                          coluna "Anterior" (Engajamento 0.3) acha "a mesma série" em outra versão do plano
     */
    public record LocalSerie(UUID sessaoUid, UUID exercicioUid, UUID exercicioId, boolean trabalho, String unidade,
                             String tipo, int ordem, boolean contaNoProgresso, Integer etapas, boolean simples,
                             String codigo, int ordemNoTipo) {
    }

    /** Um exercício do plano na sessão; {@code pedeRegistro} falso = só guia (nenhuma série dele é obrigatória). */
    public record ExercicioDaSessao(UUID exercicioUid, UUID exercicioId, String nome, boolean pedeRegistro) {
    }

    private final UUID alunoId;
    /** Pasta do plano desta versão; nula = plano sem pasta (a trava da pasta concluída não vale). */
    private final UUID pastaId;
    private final Map<UUID, LocalSerie> series = new HashMap<>();
    /** Tempo e distância pedidos, por série; só as que dizem um dos dois (sem o texto do ritmo). */
    private final Map<UUID, PedidoDoCardio> pedidosDeCardio = new HashMap<>();
    /** O peso por ponto pedido (perfil de resistência), por série; só as que o têm. */
    private final Map<UUID, List<ConteudoTreino.PontoDaDivisao>> divisoes = new HashMap<>();
    /** Papel do tipo da série na metodologia da versão; ausente = cardio ou código que a metodologia não tem. */
    private final Map<UUID, ConfiguracaoConsultoria.Papel> papeis = new HashMap<>();
    private final Map<UUID, String> nomesSessao = new HashMap<>();
    /** Dia fixo da sessão (1 = segunda ... 7 = domingo); ausente = sem dia fixo. */
    private final Map<UUID, Integer> diasDaSessao = new HashMap<>();
    private final Map<UUID, String> nomesExercicio = new HashMap<>();
    private final Map<UUID, List<ExercicioDaSessao>> exerciciosDasSessoes = new HashMap<>();
    /** Alternativas de cada exercício do plano (por uid), pelo id da biblioteca: a troca "só hoje" do aluno. */
    private final Map<UUID, Map<UUID, ConteudoTreino.Alternativa>> alternativas = new HashMap<>();
    /** Id da biblioteca de cada exercício do plano (por uid; nulo = exercício livre) e os de cardio: a troca livre. */
    private final Map<UUID, UUID> idsDoPlano = new HashMap<>();
    private final Set<UUID> cardios = new HashSet<>();
    /** Sessões em que nenhuma série é "de verdade": todas são só guia (aquecimento/preparação sem técnica) ou não há série. */
    private final Set<UUID> sessoesSoGuia = new HashSet<>();
    /** Séries só de guia (aquecimento/preparação sem técnica): anotar é opcional e não vale como treino feito. */
    private final Set<UUID> guias = new HashSet<>();
    /** Sessões de descanso, descanso ativo e acessórios: feitas ou não, não são treino. */
    private final Set<UUID> foraDoTreino = new HashSet<>();

    /** Ligação ativa (item 52) de cada exercício do plano, por uid. */
    private final Map<UUID, RegrasDeLigacao.Ligacao> ligacaoAtiva = new HashMap<>();
    /** Todos os ids que já foram ligados ao exercício (ativos e desfeitos): o aparelho atrasado ainda os manda. */
    private final Map<UUID, Set<UUID>> jaLigados = new HashMap<>();

    IndiceVersao(UUID alunoId, ConteudoTreino conteudo) {
        this(alunoId, null, conteudo);
    }

    IndiceVersao(UUID alunoId, UUID pastaId, ConteudoTreino conteudo) {
        this(alunoId, pastaId, conteudo, List.of());
    }

    IndiceVersao(UUID alunoId, UUID pastaId, ConteudoTreino publicado, List<RegrasDeLigacao.Ligacao> ligacoes) {
        this.alunoId = alunoId;
        this.pastaId = pastaId;
        publicado.todasAsSessoes().forEach(s -> s.exerciciosOuVazio().forEach(e -> {
            RegrasDeLigacao.Nome nome = e.uid() == null ? null : RegrasDeLigacao.nomeSemLigacao(e);
            if (nome == null) {
                return;
            }
            ligacoes.stream().filter(l -> l.nome().equals(nome)).forEach(l -> {
                jaLigados.computeIfAbsent(e.uid(), k -> new HashSet<>()).add(l.exercicioId());
                if (l.ativa()) {
                    ligacaoAtiva.put(e.uid(), l);
                }
            });
        }));
        ConteudoTreino conteudo = RegrasDeLigacao.aplicar(publicado, ligacoes);
        ConfiguracaoConsultoria metodologia = conteudo.metodologia() != null && conteudo.metodologia().configuracao() != null
                ? conteudo.metodologia().configuracao() : ConfiguracaoConsultoria.padrao();
        int ordem = 0;
        for (Sessao s : conteudo.todasAsSessoes()) {
            if (s.uid() != null) {
                nomesSessao.put(s.uid(), s.nome());
                if (s.tipo() != null && !"TREINO".equals(s.tipo())) {
                    foraDoTreino.add(s.uid());
                }
                if (s.diaSemana() != null) {
                    diasDaSessao.put(s.uid(), s.diaSemana());
                }
            }
            boolean temSerieMarcavel = false;
            for (ExercicioPlano e : s.exerciciosOuVazio()) {
                boolean pedeRegistro = false;
                if (e.uid() != null) {
                    nomesExercicio.put(e.uid(), e.nome());
                    idsDoPlano.put(e.uid(), e.exercicioId());
                    if (e.deCardio()) {
                        cardios.add(e.uid());
                    }
                    Map<UUID, ConteudoTreino.Alternativa> doExercicio = new HashMap<>();
                    e.alternativas().stream().filter(a -> a.exercicioId() != null)
                            .forEach(a -> doExercicio.putIfAbsent(a.exercicioId(), a));
                    if (!doExercicio.isEmpty()) {
                        alternativas.put(e.uid(), doExercicio);
                    }
                }
                // Cardio não tem tipo nem carga: no histórico a série se chama "Cardio" e não leva "kg".
                boolean cardio = e.deCardio();
                String unidade = cardio || "nenhuma".equals(e.unidade()) ? "nenhuma" : "kg";
                Map<String, Integer> porCodigo = new HashMap<>();
                for (Serie x : e.seriesOuVazio()) {
                    ConfiguracaoConsultoria.TipoDeSerie tipoDaSerie = x.tipo() == null ? null : metodologia.tipoPorCodigo(x.tipo());
                    boolean preparatoria = !cardio && tipoDaSerie != null && tipoDaSerie.preparatorio();
                    // Só guia: aquecimento/preparação sem técnica nem cardio, nunca exigida (o registro dela é opcional).
                    boolean guia = preparatoria && x.tecnica() == null;
                    pedeRegistro |= !guia;
                    if (guia && x.uid() != null) {
                        guias.add(x.uid());
                    }
                    String codigo = cardio ? null : x.tipo();
                    int ordemNoTipo = codigo == null ? 0 : porCodigo.merge(codigo, 1, Integer::sum);
                    if (x.uid() != null) {
                        PedidoDoCardio pedido = PedidoDoCardio.de(x.cardio());
                        if (pedido != null) {
                            pedidosDeCardio.put(x.uid(), pedido);
                        }
                        // O perfil da série vale no lugar do do exercício, inteiro.
                        ConteudoTreino.PerfilPrescrito perfil = x.perfilDeResistencia() != null ? x.perfilDeResistencia() : e.perfilDeResistencia();
                        if (perfil != null && perfil.divisao() != null && !perfil.divisao().isEmpty()) {
                            divisoes.put(x.uid(), perfil.divisao());
                        }
                        series.put(x.uid(), new LocalSerie(s.uid(), e.uid(), e.exercicioId(), x.deTrabalho(), unidade,
                                cardio ? CARDIO : nomeDoTipo(metodologia, x.tipo()), ordem++,
                                !cardio && (x.deTrabalho() || deTrabalhoNaMetodologia(metodologia, x.tipo())),
                                cardio ? null : x.etapas(),
                                !cardio && "kg".equals(unidade) && x.etapas() == null
                                        && (x.tecnica() == null || x.tecnica().tipo() == null),
                                codigo, ordemNoTipo));
                        ConfiguracaoConsultoria.TipoDeSerie doCodigo = codigo == null ? null : metodologia.tipoPorCodigo(codigo);
                        if (doCodigo != null && doCodigo.papel() != null) {
                            papeis.put(x.uid(), doCodigo.papel());
                        }
                    }
                }
                temSerieMarcavel |= pedeRegistro;
                if (s.uid() != null && e.uid() != null) {
                    exerciciosDasSessoes.computeIfAbsent(s.uid(), k -> new ArrayList<>())
                            .add(new ExercicioDaSessao(e.uid(), e.exercicioId(), e.nome(), pedeRegistro));
                }
            }
            if (!temSerieMarcavel && s.uid() != null) {
                sessoesSoGuia.add(s.uid());
            }
        }
    }

    private static boolean deTrabalhoNaMetodologia(ConfiguracaoConsultoria metodologia, String codigo) {
        ConfiguracaoConsultoria.TipoDeSerie tipo = metodologia.tipoPorCodigo(codigo);
        return tipo != null && tipo.papel() == ConfiguracaoConsultoria.Papel.TRABALHO;
    }

    private static String nomeDoTipo(ConfiguracaoConsultoria metodologia, String codigo) {
        ConfiguracaoConsultoria.TipoDeSerie tipo = metodologia.tipoPorCodigo(codigo);
        return tipo == null || tipo.nome() == null || tipo.nome().isBlank() ? codigo : tipo.nome().trim();
    }

    /**
     * Série simples (recorde pessoal) pela versão executada, fora aquecimento e preparação. Sem a versão ({@code indice} nulo)
     * ou a série no índice (não deveria acontecer) vale {@code naDuvida}: o pacote do próprio aluno aceita (na dúvida a série só
     * impede uma comemoração), a carga que outro aluno vê e o período dos recordes da semana não aceitam.
     */
    public static boolean simples(IndiceVersao indice, UUID serieUid, boolean naDuvida) {
        return indice == null ? naDuvida
                : indice.serie(serieUid).map(s -> s.simples() && !indice.preparatoria(serieUid)).orElse(naDuvida);
    }

    /**
     * Primeiro dia em que aquecimento e feeder deixam de dar XP de recorde. O extrato é recalculado do zero a cada evento: sem o
     * corte, o XP que o aluno já ganhou com um feeder antes de a regra mudar seria apagado.
     */
    static final LocalDate AQUECIMENTO_SEM_XP_DE_RECORDE_DESDE = LocalDate.of(2026, 12, 25);

    /** Série simples para o XP de recorde: antes do corte vale a regra antiga (aquecimento e feeder contam). */
    public static boolean simplesParaXp(IndiceVersao indice, UUID serieUid, LocalDate data) {
        return data.isBefore(AQUECIMENTO_SEM_XP_DE_RECORDE_DESDE)
                ? indice != null && indice.serie(serieUid).map(LocalSerie::simples).orElse(false)
                : simples(indice, serieUid, false);
    }

    /** Aluno dono do plano desta versão: registro de outro aluno nesta versão é recusado. */
    public UUID alunoId() {
        return alunoId;
    }

    /** Pasta do plano desta versão (nula = sem pasta). */
    public UUID pastaId() {
        return pastaId;
    }

    public Optional<LocalSerie> serie(UUID serieUid) {
        return Optional.ofNullable(series.get(serieUid));
    }

    /** O que o plano pedia no bloco de cardio desta série; nulo se não diz tempo nem distância. */
    public PedidoDoCardio pedidoDoCardio(UUID serieUid) {
        return pedidosDeCardio.get(serieUid);
    }

    /**
     * O peso por ponto que o plano pedia nesta série; nulo se não pedia ou se o aluno fez outro exercício no lugar
     * ({@code exercicioId} da alternativa ou da troca livre): o pedido é da máquina do exercício do plano.
     */
    public List<ConteudoTreino.PontoDaDivisao> divisaoPedida(UUID serieUid, UUID exercicioUid, UUID exercicioId) {
        return Objects.equals(idsDoPlano.get(exercicioUid), exercicioId) ? divisoes.get(serieUid) : null;
    }

    /** As séries da sessão (uid e lugar), na ordem do plano. */
    public List<Map.Entry<UUID, LocalSerie>> seriesEmOrdem(UUID sessaoUid) {
        return series.entrySet().stream().filter(e -> sessaoUid.equals(e.getValue().sessaoUid()))
                .sorted(java.util.Comparator.comparingInt(e -> e.getValue().ordem())).toList();
    }

    /** Nome do papel do tipo da série na metodologia desta versão ({@code AQUECIMENTO}...); nulo no cardio ou sem o código nela. */
    public String papel(UUID serieUid) {
        ConfiguracaoConsultoria.Papel papel = papeis.get(serieUid);
        return papel == null ? null : papel.name();
    }

    /** A sessão existe nesta versão do treino (qualquer tipo de dia, descanso inclusive). */
    public boolean temSessao(UUID sessaoUid) {
        return nomesSessao.containsKey(sessaoUid);
    }

    /**
     * Nenhuma série da sessão pede registro: todas são só guia (aquecimento e preparação sem registro, sem técnica) ou a sessão
     * não tem série. Concluir uma sessão assim não exige série marcada.
     */
    public boolean sessaoSoGuia(UUID sessaoUid) {
        return sessoesSoGuia.contains(sessaoUid);
    }

    /** A sessão é um treino (e não descanso, descanso ativo ou acessórios)? Sem a versão, na dúvida sim. */
    public static boolean sessaoDeTreino(IndiceVersao indice, UUID sessaoUid) {
        return indice == null || !indice.foraDoTreino.contains(sessaoUid);
    }

    /** A série conclui o treino e conta o dia como treinado? A só de guia não; sem a versão, na dúvida sim. */
    public static boolean contaComoTreino(IndiceVersao indice, UUID serieUid) {
        return indice == null || !indice.guias.contains(serieUid);
    }

    /** Aquecimento ou preparação (feeder), com ou sem técnica: fica fora do "x de y séries" e dos emblemas de séries. */
    public boolean preparatoria(UUID serieUid) {
        ConfiguracaoConsultoria.Papel papel = papeis.get(serieUid);
        return papel == ConfiguracaoConsultoria.Papel.AQUECIMENTO || papel == ConfiguracaoConsultoria.Papel.PREPARACAO;
    }

    /** A série entra nas contas de séries? Sem a versão ({@code indice} nulo), na dúvida entra. */
    public static boolean contaComoSerie(IndiceVersao indice, UUID serieUid) {
        return indice == null || !indice.preparatoria(serieUid);
    }

    public String nomeSessao(UUID sessaoUid) {
        return nomesSessao.getOrDefault(sessaoUid, "Sessão");
    }

    public String nomeExercicio(UUID exercicioUid) {
        return nomesExercicio.getOrDefault(exercicioUid, "Exercício");
    }

    /** Dia fixo da sessão (1 = segunda ... 7 = domingo); nulo sem dia fixo ou sessão fora da versão. */
    public Integer diaDaSessao(UUID sessaoUid) {
        return diasDaSessao.get(sessaoUid);
    }

    /** Os exercícios da sessão, na ordem do plano. */
    public List<ExercicioDaSessao> exerciciosDaSessao(UUID sessaoUid) {
        return exerciciosDasSessoes.getOrDefault(sessaoUid, List.of());
    }

    /** Quantas séries a sessão tem nesta versão, sem aquecimento e preparação: o "de quantas" do treino concluído. */
    public int seriesDaSessao(UUID sessaoUid) {
        return (int) series.entrySet().stream()
                .filter(x -> sessaoUid.equals(x.getValue().sessaoUid()) && !preparatoria(x.getKey())).count();
    }

    /** O exercício da biblioteca é alternativa válida deste exercício do plano, nesta versão. */
    public boolean temAlternativa(UUID exercicioUid, UUID exercicioId) {
        return alternativas.getOrDefault(exercicioUid, Map.of()).containsKey(exercicioId);
    }

    /**
     * Exercício da biblioteca que não é o do plano nem alternativa dele nesta versão: só vale pela troca livre
     * ({@code SincronizacaoService}, V131).
     */
    public boolean foraDaVersao(UUID exercicioUid, UUID exercicioId) {
        return exercicioId != null && !exercicioId.equals(idsDoPlano.get(exercicioUid))
                && !temAlternativa(exercicioUid, exercicioId) && !foiLigado(exercicioUid, exercicioId);
    }

    private boolean foiLigado(UUID exercicioUid, UUID exercicioId) {
        return jaLigados.getOrDefault(exercicioUid, Set.of()).contains(exercicioId);
    }

    /**
     * O exercício a gravar no registro: o recebido; sem ele, o do plano (já com a ligação). O id de uma ligação do item, que
     * um aparelho atrasado ainda manda, vale o que o item é agora.
     */
    public UUID exercicioDoRegistro(UUID exercicioUid, UUID recebido) {
        boolean proprio = recebido != null && (temAlternativa(exercicioUid, recebido) || !foiLigado(exercicioUid, recebido));
        return proprio ? recebido : idsDoPlano.get(exercicioUid);
    }

    /** A ligação que explica o exercício gravado; nula quando ele não veio de ligação. */
    public UUID ligacaoDoRegistro(UUID exercicioUid, UUID gravado) {
        RegrasDeLigacao.Ligacao l = ligacaoAtiva.get(exercicioUid);
        return l != null && l.exercicioId().equals(gravado) ? l.id() : null;
    }

    /** O exercício do plano é de cardio (a troca livre só aceita cardio por cardio, como as alternativas). */
    public boolean deCardio(UUID exercicioUid) {
        return cardios.contains(exercicioUid);
    }

    /** Nome do exercício que o aluno fez: o da alternativa quando trocou ({@code exercicioId} dela), senão o do plano. */
    public String nomeExercicio(UUID exercicioUid, UUID exercicioId) {
        ConteudoTreino.Alternativa a = exercicioId == null ? null : alternativas.getOrDefault(exercicioUid, Map.of()).get(exercicioId);
        return a == null || a.nome() == null || a.nome().isBlank() ? nomeExercicio(exercicioUid) : a.nome();
    }
}
