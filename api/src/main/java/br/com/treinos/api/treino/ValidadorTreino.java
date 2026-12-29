package br.com.treinos.api.treino;

import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria.Papel;
import br.com.treinos.api.planos.ResultadoValidacao;
import br.com.treinos.api.treino.ConteudoTreino.ExercicioPlano;
import br.com.treinos.api.treino.ConteudoTreino.Grupo;
import br.com.treinos.api.treino.ConteudoTreino.Serie;
import br.com.treinos.api.treino.ConteudoTreino.Sessao;
import br.com.treinos.api.web.VideoUrls;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Regras de publicação do treino. O app mostra o mesmo resultado antes de publicar. Não opina sobre
 * carga nem volume: só confere que o plano é executável e coerente. O tipo da série é o código de um tipo da metodologia
 * copiada no plano: um código fora dela vira aviso, nunca erro. As faixas de carga, esforço, técnica e cardio ficam nos
 * próprios records ({@code Carga.problemas}, {@code Esforco.problemas}, {@code Tecnica.problemas},
 * {@code Cardio.problemas}); aqui entram as regras que dependem da série inteira (tipo, repetições, cardio), da posição
 * dela no exercício (mesma carga da WS, acima da anterior, referência do back off) e dos grupos da sessão.
 */
@Component
public class ValidadorTreino {

    /** Cadência em 4 partes (descida-pausa embaixo-subida-pausa em cima), cada uma 0 a 9 segundos ou X (explosivo). */
    private static final Pattern CADENCIA = Pattern.compile("[0-9X](-[0-9X]){3}");
    /** Superset, tri-set, giant set ou circuito: até 6 exercícios feitos em sequência. */
    static final int MAXIMO_POR_GRUPO = 6;
    /** Mínimo de exercícios de cada técnica de grupo (pré e pós-exaustão: exatamente 2). */
    private static final Map<String, Integer> MINIMO_POR_GRUPO = Map.of(
            ConteudoTreino.SUPERSET, 2,
            ConteudoTreino.AGONISTA_ANTAGONISTA, 2,
            ConteudoTreino.TRI_SET, 3,
            ConteudoTreino.GIANT_SET, 4,
            ConteudoTreino.CIRCUITO, 3,
            ConteudoTreino.PRE_EXAUSTAO, 2,
            ConteudoTreino.POS_EXAUSTAO, 2);
    public static final int MAXIMO_DE_VOLTAS = 20;

    /** Quantidade de exercícios que a técnica de grupo aceita (pré e pós-exaustão: exatamente 2). Quem importa usa a mesma regra. */
    public static boolean tamanhoDoGrupoServe(String tecnica, int exercicios) {
        Integer minimo = tecnica == null ? null : MINIMO_POR_GRUPO.get(tecnica);
        boolean par = ConteudoTreino.PRE_EXAUSTAO.equals(tecnica) || ConteudoTreino.POS_EXAUSTAO.equals(tecnica);
        return minimo != null && exercicios >= minimo && exercicios <= (par ? 2 : MAXIMO_POR_GRUPO);
    }

    private static final String SEM_PERFIL_NO_CARDIO = "Cardio não tem perfil de resistência.";

    private final VideoUrls videoUrls;

    public ValidadorTreino(VideoUrls videoUrls) {
        this.videoUrls = videoUrls;
    }

    /** Sem a biblioteca: os exercícios só passam pelas regras do próprio plano (quem importa e os testes). */
    public ResultadoValidacao validar(ConteudoTreino conteudo, LocalDate inicio, LocalDate fim) {
        return validar(conteudo, inicio, fim, null, Set.of());
    }

    /**
     * @param biblioteca modalidade dos exercícios <b>ativos</b> da consultoria que o chamador leu; {@code null} = não
     *                   confere os exercícios contra a biblioteca
     * @param arquivados ids que o chamador leu na consultoria e estão arquivados: o exercício principal arquivado só
     *                   avisa; id fora do mapa e fora deste conjunto (inexistente ou de outra consultoria) é erro
     */
    public ResultadoValidacao validar(ConteudoTreino conteudo, LocalDate inicio, LocalDate fim,
                                      Map<UUID, Exercicio.Modalidade> biblioteca, Set<UUID> arquivados) {
        ResultadoValidacao.Coletor c = new ResultadoValidacao.Coletor();
        // Um conjunto só para o plano inteiro: os uids não repetem nem entre semanas (o registro do aluno é por uid).
        Set<UUID> uids = new HashSet<>();
        // Dia repetido conta por semana (caminho até ".sessoes[" = a semana; sem semanas, a raiz).
        Map<String, Map<Integer, Integer>> sessoesPorDia = new HashMap<>();
        boolean temDescanso = false;
        ConfiguracaoConsultoria metodologia = conteudo.metodologia() == null ? null : conteudo.metodologia().configuracao();
        semanas(c, conteudo);
        Map<String, Sessao> sessoes = conteudo.sessoesPorCaminho();
        if (sessoes.isEmpty()) {
            c.erro("sessoes", "O plano não tem nenhuma sessão.");
        }
        for (Map.Entry<String, Sessao> entrada : sessoes.entrySet()) {
            Sessao s = entrada.getValue();
            String cs = entrada.getKey();
            String semana = cs.substring(0, cs.lastIndexOf("sessoes["));
            uid(c, uids, s.uid(), cs);
            if (vazio(s.nome())) {
                c.erro(cs + ".nome", "Sessão sem nome.");
            }
            if (!ConteudoTreino.TIPOS_SESSAO.contains(s.tipo())) {
                c.erro(cs + ".tipo", "Tipo de sessão inválido.");
            }
            if (ConteudoTreino.DESCANSO.equals(s.tipo()) || ConteudoTreino.DESCANSO_ATIVO.equals(s.tipo())) {
                temDescanso = true;
            }
            if (s.diaSemana() != null) {
                if (s.diaSemana() < 1 || s.diaSemana() > 7) {
                    c.erro(cs + ".diaSemana", "Dia da semana precisa ser de 1 (segunda) a 7 (domingo).");
                } else if (sessoesPorDia.computeIfAbsent(semana, k -> new HashMap<>()).merge(s.diaSemana(), 1, Integer::sum) == 2) {
                    c.aviso(cs + ".diaSemana", "Duas sessões no mesmo dia da semana.");
                }
            }
            if (s.frequenciaSemanal() != null && (s.frequenciaSemanal() < 1 || s.frequenciaSemanal() > 7)) {
                c.erro(cs + ".frequenciaSemanal", "Frequência semanal precisa ser de 1 a 7.");
            }
            if (ConteudoTreino.TREINO.equals(s.tipo()) && s.exerciciosOuVazio().isEmpty()) {
                c.erro(cs + ".exercicios", "Sessão de treino sem exercício.");
            }
            List<ExercicioPlano> exercicios = s.exerciciosOuVazio();
            for (int j = 0; j < exercicios.size(); j++) {
                exercicio(c, uids, exercicios.get(j), cs + ".exercicios[" + j + "]", metodologia, biblioteca, arquivados);
            }
            grupos(c, uids, s, cs, metodologia);
        }
        if (!sessoes.isEmpty() && !temDescanso) {
            c.aviso("sessoes", "Nenhuma sessão da semana é de Descanso ou Descanso ativo. É só um aviso: dá para publicar assim.");
        }
        if (inicio != null && fim != null && fim.isBefore(inicio)) {
            c.aviso("fim", "O fim do período é antes do início.");
        }
        return c.resultado();
    }

    /**
     * Forma das semanas (docs/planos/treino-semanas-14-12.md): sem semanas, as sessões ficam na raiz; com semanas, são de
     * 2 a {@value ConteudoTreino#MAXIMO_DE_SEMANAS}, cada uma com sessão, e a raiz fica vazia.
     */
    private static void semanas(ResultadoValidacao.Coletor c, ConteudoTreino conteudo) {
        List<ConteudoTreino.Semana> semanas = conteudo.semanasOuVazio();
        if (semanas.isEmpty()) {
            return;
        }
        if (semanas.size() == 1) {
            c.erro("semanas", "Com uma semana só, as sessões ficam fora da separação por semanas.");
        }
        if (semanas.size() > ConteudoTreino.MAXIMO_DE_SEMANAS) {
            c.erro("semanas", "No máximo " + ConteudoTreino.MAXIMO_DE_SEMANAS + " semanas.");
        }
        if (!conteudo.sessoesOuVazio().isEmpty()) {
            c.erro("sessoes", "Com semanas, as sessões ficam dentro de cada semana.");
        }
        for (int w = 0; w < semanas.size(); w++) {
            if (semanas.get(w).sessoesOuVazio().isEmpty()) {
                c.erro("semanas[" + w + "].sessoes", "A semana " + (w + 1) + " não tem nenhuma sessão.");
            }
        }
    }

    /**
     * Alternativas da troca "só hoje": até {@link ConteudoTreino#MAXIMO_DE_ALTERNATIVAS}, cada uma um exercício da
     * biblioteca (id obrigatório, sem repetir, diferente do principal), com nome e vídeo válidos. Com a biblioteca, o
     * exercício precisa existir e estar ativo na consultoria e ser do mesmo tipo do principal: cardio só por cardio,
     * carga por carga (shortcut: a unidade do exercício vem do plano e a biblioteca não tem unidade, então o "mesmo
     * tipo" é só cardio × não cardio; refinar se a biblioteca ganhar unidade).
     */
    private void alternativas(ResultadoValidacao.Coletor c, ExercicioPlano e, String ce,
                              Map<UUID, Exercicio.Modalidade> biblioteca) {
        List<ConteudoTreino.Alternativa> lista = e.alternativas();
        if (lista.size() > ConteudoTreino.MAXIMO_DE_ALTERNATIVAS) {
            c.erro(ce + ".alternativas", "No máximo " + ConteudoTreino.MAXIMO_DE_ALTERNATIVAS + " alternativas por exercício.");
        }
        Set<UUID> vistas = new HashSet<>();
        for (int i = 0; i < lista.size(); i++) {
            ConteudoTreino.Alternativa a = lista.get(i);
            String ca = ce + ".alternativas[" + i + "]";
            if (a.exercicioId() == null) {
                c.erro(ca + ".exercicioId", "Escolha o exercício da biblioteca.");
            } else if (a.exercicioId().equals(e.exercicioId())) {
                c.erro(ca + ".exercicioId", "A alternativa precisa ser diferente do exercício.");
            } else if (!vistas.add(a.exercicioId())) {
                c.erro(ca + ".exercicioId", "Alternativa repetida.");
            } else if (biblioteca != null) {
                Exercicio.Modalidade modalidade = biblioteca.get(a.exercicioId());
                if (modalidade == null) {
                    c.erro(ca + ".exercicioId", "Exercício não encontrado na biblioteca.");
                } else if ((modalidade == Exercicio.Modalidade.CARDIO) != e.deCardio()) {
                    c.erro(ca + ".exercicioId", "A alternativa precisa ser do mesmo tipo do exercício (cardio só por cardio).");
                }
            }
            if (vazio(a.nome())) {
                c.erro(ca + ".nome", "Alternativa sem nome.");
            }
            if (a.videoUrl() != null && !a.videoUrl().isBlank() && !videoUrls.valida(a.videoUrl())) {
                c.erro(ca + ".videoUrl", "Link de vídeo não aceito (só https do YouTube).");
            }
        }
    }

    /**
     * O {@code exercicioId} do exercício principal, quando vem (nulo = exercício livre digitado), existe na biblioteca
     * da consultoria; mensagem fixa, sem o id. Arquivado só avisa (o plano publicado guarda a cópia do nome).
     */
    private static void principalNaBiblioteca(ResultadoValidacao.Coletor c, ExercicioPlano e, String ce,
                                              Map<UUID, Exercicio.Modalidade> biblioteca, Set<UUID> arquivados) {
        UUID id = e.exercicioId();
        if (biblioteca == null || id == null || biblioteca.containsKey(id)) {
            return;
        }
        if (arquivados.contains(id)) {
            c.aviso(ce + ".exercicioId", "Exercício arquivado na biblioteca.");
        } else {
            c.erro(ce + ".exercicioId", "Exercício não encontrado na biblioteca.");
        }
    }

    private void exercicio(ResultadoValidacao.Coletor c, Set<UUID> uids, ExercicioPlano e, String ce,
                           ConfiguracaoConsultoria metodologia, Map<UUID, Exercicio.Modalidade> biblioteca,
                           Set<UUID> arquivados) {
        uid(c, uids, e.uid(), ce);
        principalNaBiblioteca(c, e, ce, biblioteca, arquivados);
        alternativas(c, e, ce, biblioteca);
        if (vazio(e.nome())) {
            c.erro(ce + ".nome", "Exercício sem nome.");
        }
        if (e.videoUrl() != null && !e.videoUrl().isBlank() && !videoUrls.valida(e.videoUrl())) {
            c.erro(ce + ".videoUrl", "Link de vídeo não aceito (só https do YouTube).");
        }
        if (e.unidade() != null && !"kg".equals(e.unidade()) && !"nenhuma".equals(e.unidade())) {
            c.erro(ce + ".unidade", "Unidade precisa ser kg ou nenhuma.");
        }
        if (e.cadencia() != null && !e.cadencia().isBlank() && !CADENCIA.matcher(e.cadencia()).matches()) {
            c.erro(ce + ".cadencia", "Cadência em 4 partes separadas por hífen, cada uma de 0 a 9 ou X (ex.: 3-1-1-0).");
        }
        if (e.isometriaSegundos() != null && (e.isometriaSegundos() < 1 || e.isometriaSegundos() > 120)) {
            c.erro(ce + ".isometriaSegundos", "Isometria de 1 a 120 segundos.");
        }
        if (e.perfilDeResistencia() != null) {
            if (e.deCardio()) {
                c.erro(ce + ".perfilDeResistencia", SEM_PERFIL_NO_CARDIO);
            } else {
                e.perfilDeResistencia().problemas()
                        .forEach((campo, mensagem) -> c.erro(ce + ".perfilDeResistencia." + campo, mensagem));
            }
        }
        List<Serie> series = e.seriesOuVazio();
        if (series.isEmpty()) {
            c.erro(ce + ".series", "Exercício sem série.");
        }
        boolean cardio = e.deCardio();
        boolean temTrabalho = series.stream().anyMatch(Serie::deTrabalho);
        boolean temPercentual = false;
        Set<String> tiposAvisados = new HashSet<>();
        Set<String> tecnicasAvisadas = new HashSet<>();
        for (int k = 0; k < series.size(); k++) {
            Serie x = series.get(k);
            String cx = ce + ".series[" + k + "]";
            uid(c, uids, x.uid(), cx);
            problemasDaSerie(x, cardio).forEach((campo, mensagem) -> c.erro(cx + "." + campo, mensagem));
            if (!cardio) {
                tipoDaSerie(c, x, cx, metodologia, tiposAvisados);
                String modo = x.modo();
                temPercentual |= ConteudoTreino.PERCENTUAL_WS.equals(modo);
                if (ConteudoTreino.CARGA_FIXA.equals(modo) && "nenhuma".equals(e.unidade())) {
                    c.erro(cx + ".carga.modo", "Carga fixa só em exercício com carga.");
                }
                if ("nenhuma".equals(e.unidade()) && x.tecnica() != null) {
                    etapasSemCarga(c, x.tecnica(), cx);
                }
                if (x.tecnica() != null && ConteudoTreino.FORCED_REPS.equals(x.tecnica().tipo())) {
                    c.aviso(cx + ".tecnica", "Forced reps precisa de um parceiro para ajudar nas repetições.");
                }
                tecnicaDaSerie(c, x, cx, metodologia, tecnicasAvisadas);
            }
        }
        if (temPercentual && !temTrabalho) {
            c.aviso(ce + ".series", "Há série em % da WS sem série de trabalho: a referência será a carga de trabalho "
                    + "que o aluno digitar.");
        }
        if (Boolean.FALSE.equals(e.progressao()) && temTrabalho) {
            c.aviso(ce + ".progressao", "Exercício sem progressão de carga, mas com série de trabalho.");
        }
    }

    /**
     * Grupos da sessão: cada exercício aponta o grupo em {@code grupoUid}; os membros de um grupo ficam um ao lado do
     * outro, na quantidade mínima da técnica (pré e pós-exaustão: exatamente 2) e até {@link #MAXIMO_POR_GRUPO}. O
     * descanso depois do grupo não vale em pré e pós-exaustão e as voltas só contam no circuito.
     */
    private static void grupos(ResultadoValidacao.Coletor c, Set<UUID> uids, Sessao s, String cs,
                               ConfiguracaoConsultoria metodologia) {
        Map<UUID, Integer> posicaoDoGrupo = new LinkedHashMap<>();
        List<Grupo> grupos = s.gruposOuVazio();
        for (int g = 0; g < grupos.size(); g++) {
            Grupo grupo = grupos.get(g);
            String cg = cs + ".grupos[" + g + "]";
            uid(c, uids, grupo.uid(), cg);
            if (grupo.uid() != null) {
                posicaoDoGrupo.putIfAbsent(grupo.uid(), g);
            }
            if (grupo.tecnica() == null || !ConteudoTreino.TECNICAS_DE_GRUPO.contains(grupo.tecnica())) {
                c.erro(cg + ".tecnica", "Técnica de grupo inválida: use superset, agonista-antagonista, tri-set, giant "
                        + "set, circuito, pré-exaustão ou pós-exaustão.");
            } else if (metodologia != null && metodologia.combinacao(grupo.tecnica()) == null) {
                c.aviso(cg + ".tecnica", "A combinação \"" + grupo.tecnica() + "\" não está na metodologia do plano ("
                        + metodologia.combinacoes().stream().map(k -> k.tipo()).collect(Collectors.joining(", "))
                        + "). O grupo continua válido.");
            }
            boolean semDescansoDoGrupo = ConteudoTreino.PRE_EXAUSTAO.equals(grupo.tecnica())
                    || ConteudoTreino.POS_EXAUSTAO.equals(grupo.tecnica());
            if (grupo.descansoAposSegundos() != null) {
                if (semDescansoDoGrupo) {
                    c.erro(cg + ".descansoAposSegundos",
                            "Pré e pós-exaustão não têm descanso depois do grupo: cada série mantém o próprio.");
                } else if (grupo.descansoAposSegundos() < 0 || grupo.descansoAposSegundos() > 3600) {
                    c.erro(cg + ".descansoAposSegundos", "Descanso depois do grupo entre 0 e 3600 segundos.");
                }
            }
            if (ConteudoTreino.CIRCUITO.equals(grupo.tecnica())
                    && (grupo.voltas() == null || grupo.voltas() < 1 || grupo.voltas() > MAXIMO_DE_VOLTAS)) {
                c.erro(cg + ".voltas", "Circuito: de 1 a " + MAXIMO_DE_VOLTAS + " voltas.");
            }
        }
        List<List<Integer>> membros = new ArrayList<>();
        for (int g = 0; g < grupos.size(); g++) {
            membros.add(new ArrayList<>());
        }
        List<ExercicioPlano> exercicios = s.exerciciosOuVazio();
        for (int j = 0; j < exercicios.size(); j++) {
            UUID grupoUid = exercicios.get(j).grupoUid();
            if (grupoUid == null) {
                continue;
            }
            Integer posicao = posicaoDoGrupo.get(grupoUid);
            if (posicao == null) {
                c.erro(cs + ".exercicios[" + j + "].grupoUid", "O grupo do exercício não existe na sessão.");
            } else {
                membros.get(posicao).add(j);
            }
        }
        for (int g = 0; g < grupos.size(); g++) {
            Grupo grupo = grupos.get(g);
            List<Integer> indices = membros.get(g);
            String cg = cs + ".grupos[" + g + "]";
            if (indices.isEmpty()) {
                c.erro(cg, "Grupo sem exercícios.");
                continue;
            }
            int primeiro = indices.get(0);
            int ultimo = indices.get(indices.size() - 1);
            if (ultimo - primeiro + 1 != indices.size()) {
                c.erro(cg, "Os exercícios de um grupo precisam ficar um ao lado do outro na sessão.");
            }
            if (ConteudoTreino.CIRCUITO.equals(grupo.tecnica()) && grupo.voltas() != null && grupo.voltas() >= 1) {
                int voltas = grupo.voltas();
                indices.stream().map(exercicios::get).filter(e -> e.seriesOuVazio().size() != voltas).findFirst()
                        .ifPresent(e -> c.aviso(cg + ".voltas", "Circuito de " + voltas + (voltas == 1 ? " volta" : " voltas")
                                + ": o aluno registra uma série por volta, então cada exercício precisa de " + voltas
                                + (voltas == 1 ? " série" : " séries") + " ("
                                + (e.nome() == null || e.nome().isBlank() ? "um exercício" : e.nome().trim()) + " tem "
                                + e.seriesOuVazio().size() + ")."));
            }
            Integer minimo = grupo.tecnica() == null ? null : MINIMO_POR_GRUPO.get(grupo.tecnica());
            if (minimo == null) {
                continue;
            }
            boolean exato = ConteudoTreino.PRE_EXAUSTAO.equals(grupo.tecnica())
                    || ConteudoTreino.POS_EXAUSTAO.equals(grupo.tecnica());
            if (exato && indices.size() != 2) {
                c.erro(cg, "Pré e pós-exaustão têm exatamente 2 exercícios.");
            } else if (!exato && indices.size() < minimo) {
                c.erro(cg, "Esse grupo precisa de pelo menos " + minimo + " exercícios.");
            } else if (indices.size() > MAXIMO_POR_GRUPO) {
                c.erro(cg, "Um grupo de exercícios feitos juntos vai até " + MAXIMO_POR_GRUPO + " exercícios.");
            }
        }
    }

    /** Aviso, um por técnica no exercício: a série usa uma técnica que a metodologia do plano não tem. Plano sem metodologia não avisa. */
    /** Exercício sem carga: nada de carga por bloco nem retomada em percentual (não há referência de carga). */
    private static void etapasSemCarga(ResultadoValidacao.Coletor c, ConteudoTreino.Tecnica t, String cx) {
        if (ConteudoTreino.CLUSTER.equals(t.tipo()) && t.cargasDosBlocos() != null) {
            c.erro(cx + ".tecnica.cargasDosBlocos", "Exercício sem carga não tem carga por bloco.");
        }
        if (ConteudoTreino.REST_PAUSE.equals(t.tipo()) && t.temEtapaEmPercentual()) {
            c.erro(cx + ".tecnica.retomadas", "Exercício sem carga não tem retomada em percentual da WS.");
        }
    }

    private static void tecnicaDaSerie(ResultadoValidacao.Coletor c, Serie x, String cx, ConfiguracaoConsultoria metodologia,
                                       Set<String> tecnicasAvisadas) {
        if (metodologia == null || x.tecnica() == null || x.tecnica().tipo() == null) {
            return;
        }
        String tipo = x.tecnica().tipo();
        if (metodologia.tecnica(tipo) != null || !tecnicasAvisadas.add(tipo)) {
            return;
        }
        c.aviso(cx + ".tecnica", "A técnica \"" + tipo + "\" não está na metodologia do plano ("
                + metodologia.tecnicas().stream().map(t -> t.tipo()).collect(Collectors.joining(", "))
                + "). A série continua válida.");
    }

    /** Avisos que dependem da metodologia do plano: tipo fora dela (um por tipo, no exercício) e RIR 0 na preparação. O aquecimento com descanso, técnica ou esforço é erro. */
    private static void tipoDaSerie(ResultadoValidacao.Coletor c, Serie x, String cx, ConfiguracaoConsultoria metodologia,
                                    Set<String> tiposAvisados) {
        if (metodologia == null || x.semTipo()) {
            return;
        }
        String tipo = x.tipo().trim();
        ConfiguracaoConsultoria.TipoDeSerie definicao = metodologia.tipoPorCodigo(tipo);
        if (definicao == null) {
            if (tiposAvisados.add(tipo)) {
                c.aviso(cx + ".tipo", "O tipo \"" + tipo + "\" não está na metodologia do plano ("
                        + metodologia.tipos().stream().map(t -> t.codigo()).collect(Collectors.joining(", "))
                        + "). A série continua válida.");
            }
            return;
        }
        x.problemasDoAquecimento(metodologia).forEach((campo, mensagem) -> c.erro(cx + "." + campo, mensagem));
        if (x.esforco() != null && Integer.valueOf(0).equals(x.esforco().rir()) && definicao.papel() == Papel.PREPARACAO) {
            c.aviso(cx + ".esforco.rir", "RIR 0 (até a falha) em série de preparação: confira se é isso mesmo.");
        }
    }

    /**
     * Problemas de uma série sozinha, por campo (caminho a partir da série, como {@code carga.percentualMin}; vazio =
     * válida). {@code exercicioCardio}: a série leva {@code cardio} e não tem tipo, carga, esforço, repetições nem técnica;
     * fora do cardio o tipo é obrigatório e {@code cardio} não existe. Repetições mínima e máxima juntas (ou nenhuma, série
     * por tempo ou {@code amrap}); no cluster são a soma dos blocos. Usado também pelas receitas de séries.
     */
    public static Map<String, String> problemasDaSerie(Serie x, boolean exercicioCardio) {
        Map<String, String> p = new LinkedHashMap<>();
        if (x.descansoSegundos() != null && (x.descansoSegundos() < 0 || x.descansoSegundos() > 3600)) {
            p.put("descansoSegundos", "Descanso precisa ficar entre 0 e 3600 segundos.");
        }
        if (x.alvoExtra() != null && x.alvoExtra().length() > 120) {
            p.put("alvoExtra", "Alvo extra com no máximo 120 caracteres.");
        }
        if (x.perfilDeResistencia() != null) {
            if (exercicioCardio) {
                p.put("perfilDeResistencia", SEM_PERFIL_NO_CARDIO);
            } else {
                x.perfilDeResistencia().problemas().forEach((campo, mensagem) -> p.put("perfilDeResistencia." + campo, mensagem));
            }
        }
        if (exercicioCardio) {
            cardio(p, x);
            return p;
        }
        if (x.cardio() != null) {
            p.put("cardio", "A prescrição de cardio só vale em exercício de cardio.");
        }
        if (x.semTipo()) {
            p.put("tipo", "Série sem tipo.");
        }
        reps(p, x);
        if (x.tecnica() != null) {
            x.tecnica().problemas().forEach((campo, mensagem) -> p.put("tecnica." + campo, mensagem));
            Integer soma = x.tecnica().somaDosBlocos();
            if (soma != null && (!soma.equals(x.repsMin()) || !soma.equals(x.repsMax()))) {
                p.putIfAbsent("repsMin", "Cluster: as repetições são a soma dos blocos (" + soma + ").");
            }
        }
        if (x.carga() != null) {
            x.carga().problemas().forEach((campo, mensagem) -> p.put("carga." + campo, mensagem));
        }
        if (x.esforco() != null) {
            x.esforco().problemas().forEach((campo, mensagem) -> p.put("esforco." + campo, mensagem));
        }
        return p;
    }

    private static void reps(Map<String, String> p, Serie x) {
        boolean temReps = x.repsMin() != null || x.repsMax() != null;
        if (x.amrapExplicito() && temReps) {
            p.put("amrap", "AMRAP é o máximo de repetições: tire as repetições mínima e máxima.");
        } else if ((x.repsMin() == null) != (x.repsMax() == null)) {
            p.put("repsMax", "Informe repetições mínima e máxima, ou nenhuma (série por tempo).");
        } else if (x.repsMin() != null) {
            if (x.repsMin() < 0 || x.repsMax() > 500) {
                p.put("repsMin", "Repetições precisam ficar entre 0 e 500.");
            } else if (x.repsMax() < x.repsMin()) {
                p.put("repsMax", "Repetição máxima menor que a mínima.");
            }
        }
    }

    /** Série de exercício de cardio: só {@code cardio}; tipo, carga, esforço, repetições e técnica não existem. */
    private static void cardio(Map<String, String> p, Serie x) {
        if (x.cardio() == null) {
            p.put("cardio", "Série de cardio sem prescrição (duração, distância ou intervalos).");
        } else {
            x.cardio().problemas().forEach((campo, mensagem) -> p.put("cardio." + campo, mensagem));
        }
        if (!x.semTipo()) {
            p.put("tipo", "Série de cardio não tem tipo.");
        }
        if (x.carga() != null && !ConteudoTreino.NENHUMA.equals(x.modo())) {
            p.put("carga", "Série de cardio não tem carga.");
        }
        if (x.carga() != null && x.carga().valorKg() != null) {
            p.put("carga.valorKg", "Série de cardio não tem carga em kg.");
        }
        if (x.esforco() != null && !x.esforco().vazio()) {
            p.put("esforco", "Série de cardio não tem esforço (RIR ou RPE).");
        }
        if (x.repsMin() != null || x.repsMax() != null || x.amrapExplicito()) {
            p.put("repsMin", "Série de cardio não tem repetições.");
        }
        if (x.tecnica() != null) {
            p.put("tecnica", "Série de cardio não tem técnica.");
        }
    }

    private static void uid(ResultadoValidacao.Coletor c, Set<UUID> uids, UUID uid, String caminho) {
        if (uid == null) {
            c.erro(caminho + ".uid", "Item sem identificador.");
        } else if (!uids.add(uid)) {
            c.erro(caminho + ".uid", "Identificador repetido.");
        }
    }

    private static boolean vazio(String texto) {
        return texto == null || texto.isBlank();
    }
}
