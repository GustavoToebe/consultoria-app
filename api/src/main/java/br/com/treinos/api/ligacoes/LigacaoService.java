package br.com.treinos.api.ligacoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.biblioteca.BibliotecaService;
import br.com.treinos.api.biblioteca.CatalogoExercicio;
import br.com.treinos.api.biblioteca.CatalogoExercicioRepository;
import br.com.treinos.api.biblioteca.Exercicio;
import br.com.treinos.api.biblioteca.ExercicioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.execucao.IndicesDeVersao;
import br.com.treinos.api.ligacoes.LigacaoDtos.DesfazerRequest;
import br.com.treinos.api.ligacoes.LigacaoDtos.Desfeito;
import br.com.treinos.api.ligacoes.LigacaoDtos.Desfeitos;
import br.com.treinos.api.ligacoes.LigacaoDtos.ExercicioDoCatalogo;
import br.com.treinos.api.ligacoes.LigacaoDtos.ItemParaDesfazer;
import br.com.treinos.api.ligacoes.LigacaoDtos.ItemParaLigar;
import br.com.treinos.api.ligacoes.LigacaoDtos.Ligacao;
import br.com.treinos.api.ligacoes.LigacaoDtos.Ligacoes;
import br.com.treinos.api.ligacoes.LigacaoDtos.Ligado;
import br.com.treinos.api.ligacoes.LigacaoDtos.Ligados;
import br.com.treinos.api.ligacoes.LigacaoDtos.LigarRequest;
import br.com.treinos.api.ligacoes.LigacaoDtos.Motivo;
import br.com.treinos.api.ligacoes.LigacaoDtos.NomeSemLigacao;
import br.com.treinos.api.ligacoes.LigacaoDtos.Pendentes;
import br.com.treinos.api.ligacoes.RegrasDeLigacao.Nome;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.PlanoTreino;
import br.com.treinos.api.treino.PlanoTreinoRepository;
import br.com.treinos.api.treino.PlanoTreinoVersao;
import br.com.treinos.api.treino.PlanoTreinoVersaoRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * Lista os nomes sem ligação, liga em lote e desfaz. O treinador confirma por nome; o servidor grava aluno por aluno, só
 * nos treinos que existem agora, e etiqueta o que o aluno já registrou neles. O conteúdo do plano e a versão publicada
 * não mudam (desfazer só sobe a versão de edição do plano, para o editor aberto recarregar).
 * shortcut: lê os planos da consultoria inteira a cada chamada; se pesar (centenas de alunos), guardar os nomes numa
 * tabela atualizada ao salvar e publicar.
 */
@Service
public class LigacaoService {

    private static final String ACAO_LIGAR = "EXERCICIO_LIGADO";
    private static final String ACAO_DESFAZER = "LIGACAO_DE_EXERCICIO_DESFEITA";

    private final LigacaoDeExercicioRepository ligacoes;
    private final EtiquetaDosRegistros etiquetas;
    private final ModelosDeTreino modelos;
    private final PlanoTreinoRepository planos;
    private final PlanoTreinoVersaoRepository versoes;
    private final AlunoRepository alunos;
    private final ExercicioRepository exercicios;
    private final CatalogoExercicioRepository catalogo;
    private final BibliotecaService biblioteca;
    private final ConsultoriaRepository consultorias;
    private final IndicesDeVersao indices;
    private final Auditoria auditoria;
    private final JsonMapper json;

    public LigacaoService(LigacaoDeExercicioRepository ligacoes, EtiquetaDosRegistros etiquetas, ModelosDeTreino modelos,
                          PlanoTreinoRepository planos, PlanoTreinoVersaoRepository versoes, AlunoRepository alunos,
                          ExercicioRepository exercicios, CatalogoExercicioRepository catalogo, BibliotecaService biblioteca,
                          ConsultoriaRepository consultorias, IndicesDeVersao indices, Auditoria auditoria, JsonMapper json) {
        this.ligacoes = ligacoes;
        this.etiquetas = etiquetas;
        this.modelos = modelos;
        this.planos = planos;
        this.versoes = versoes;
        this.alunos = alunos;
        this.exercicios = exercicios;
        this.catalogo = catalogo;
        this.biblioteca = biblioteca;
        this.consultorias = consultorias;
        this.indices = indices;
        this.auditoria = auditoria;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public Pendentes pendentes(UUID consultoriaId) {
        Map<UUID, List<PlanoTreino>> porAluno = planosDosAlunosAlcancados();
        Map<UUID, List<ConteudoTreino>> atuais = versoes.atuaisDosPlanos().stream().collect(Collectors.groupingBy(
                PlanoTreinoVersao::getPlanoId, Collectors.mapping(v -> ler(v.getConteudo()), Collectors.toList())));
        Map<UUID, Set<Nome>> ligados = nomesLigadosPorPlano(porAluno.keySet());
        Map<Nome, String> nomes = new LinkedHashMap<>();
        Map<Nome, Set<UUID>> dosAlunos = new HashMap<>();
        porAluno.forEach((alunoId, lista) -> lista.stream().filter(p -> !p.isArquivado()).forEach(p -> {
            List<ConteudoTreino> conteudos = new ArrayList<>(atuais.getOrDefault(p.getId(), List.of()));
            conteudos.add(ler(p.getRascunho()));
            semLigacao(conteudos).forEach((nome, escrito) -> {
                if (!ligados.getOrDefault(p.getId(), Set.of()).contains(nome)) {
                    nomes.putIfAbsent(nome, escrito);
                    dosAlunos.computeIfAbsent(nome, k -> new HashSet<>()).add(alunoId);
                }
            });
        }));
        Map<Nome, Integer> dosModelos = new HashMap<>();
        for (ModelosDeTreino.Modelo m : modelosQuePodeAlterar()) {
            semLigacao(m.treinos()).forEach((nome, escrito) -> {
                nomes.putIfAbsent(nome, escrito);
                dosModelos.merge(nome, 1, Integer::sum);
            });
        }
        List<NomeSemLigacao> lista = nomes.entrySet().stream()
                .map(e -> new NomeSemLigacao(e.getValue(), e.getKey().cardio(),
                        dosAlunos.getOrDefault(e.getKey(), Set.of()).size(), dosModelos.getOrDefault(e.getKey(), 0)))
                .sorted(Comparator.comparingInt(NomeSemLigacao::alunos).reversed()
                        .thenComparing(Comparator.comparingInt(NomeSemLigacao::modelos).reversed())
                        .thenComparing(NomeSemLigacao::nome, String.CASE_INSENSITIVE_ORDER))
                .toList();
        boolean troca = consultorias.findById(consultoriaId).map(Consultoria::isAlunoTrocaLivre).orElse(false);
        return new Pendentes(troca, lista);
    }

    @Transactional(readOnly = true)
    public List<ExercicioDoCatalogo> catalogo() {
        return catalogo.findAll().stream()
                .map(c -> new ExercicioDoCatalogo(c.getId(), c.getNome(), cardio(c), c.getGrupoMuscular()))
                .sorted(Comparator.comparing(ExercicioDoCatalogo::nome, String.CASE_INSENSITIVE_ORDER)).toList();
    }

    @Transactional
    public Ligacoes ligar(UsuarioAutenticado eu, LigarRequest r) {
        // Criar na biblioteca é permissão da biblioteca: conferida antes de qualquer efeito.
        if (r.itens().stream().anyMatch(i -> i.catalogoId() != null)) {
            AcessoAtual.exigir("BIBLIOTECA_ALTERAR");
        }
        Map<UUID, List<PlanoTreino>> porAluno = planosDosAlunosAlcancados();
        List<PlanoTreino> todos = porAluno.values().stream().flatMap(List::stream).toList();
        Map<UUID, List<PlanoTreinoVersao>> porPlano = todos.isEmpty() ? Map.of()
                : versoes.findByPlanoIdIn(todos.stream().map(PlanoTreino::getId).toList()).stream()
                        .collect(Collectors.groupingBy(PlanoTreinoVersao::getPlanoId));
        Map<UUID, Map<UUID, Map<Nome, Set<UUID>>>> itensPorVersao = new HashMap<>();
        Map<UUID, Map<Nome, String>> naTela = new HashMap<>();
        Map<UUID, Map<Nome, String>> emQualquerVersao = new HashMap<>();
        for (PlanoTreino p : todos) {
            List<ConteudoTreino> atuais = new ArrayList<>(List.of(ler(p.getRascunho())));
            List<ConteudoTreino> tudo = new ArrayList<>(atuais);
            for (PlanoTreinoVersao v : porPlano.getOrDefault(p.getId(), List.of())) {
                ConteudoTreino c = ler(v.getConteudo());
                tudo.add(c);
                if (v.getNumero() == p.getVersaoLiberada() || v.getNumero() == p.getVersaoPublicada()) {
                    atuais.add(c);
                }
                itensPorVersao.computeIfAbsent(p.getId(), k -> new HashMap<>()).put(v.getId(), uidsPorNome(c));
            }
            if (!p.isArquivado()) {
                naTela.put(p.getId(), semLigacao(atuais));
            }
            emQualquerVersao.put(p.getId(), semLigacao(tudo));
        }
        Set<Nome> pedidos = r.itens().stream().map(i -> new Nome(RegrasDeLigacao.chave(i.nome()), i.cardio()))
                .collect(Collectors.toSet());
        // Trava (só de quem tem o nome) antes de ler as ligações: o que sincroniza agora espera, e outra confirmação não duplica.
        etiquetas.travar(todos.stream().filter(p -> !Collections.disjoint(emQualquerVersao.get(p.getId()).keySet(), pedidos))
                .map(PlanoTreino::getAlunoId).collect(Collectors.toSet()));
        Map<UUID, Set<Nome>> ligados = nomesLigadosPorPlano(porAluno.keySet());
        List<ModelosDeTreino.Modelo> dosModelos = modelosQuePodeAlterar();
        List<LigacaoDeExercicio> ativasDosModelos = ligacoes.findByDesfeitaEmIsNull().stream()
                .filter(l -> l.getReceitaId() != null).toList();
        Instant agora = Instant.now();
        Set<UUID> mexidos = new HashSet<>();
        Set<Nome> jaPedidos = new HashSet<>();
        List<Ligacao> resultados = new ArrayList<>();
        for (ItemParaLigar item : r.itens()) {
            String chave = RegrasDeLigacao.chave(item.nome());
            Nome nome = new Nome(chave, item.cardio());
            List<UUID> dosAlunos = porAluno.entrySet().stream()
                    .filter(a -> a.getValue().stream().anyMatch(p -> naTela.getOrDefault(p.getId(), Map.of()).containsKey(nome)
                            && !ligados.getOrDefault(p.getId(), Set.of()).contains(nome)))
                    .map(Map.Entry::getKey).toList();
            List<ModelosDeTreino.Modelo> comONome = dosModelos.stream().filter(m -> semLigacao(m.treinos()).containsKey(nome)).toList();
            // O mesmo nome duas vezes no pedido: vale o primeiro.
            if ((dosAlunos.isEmpty() && comONome.isEmpty()) || !jaPedidos.add(nome)) {
                resultados.add(falhou(item, Motivo.NADA_A_LIGAR));
                continue;
            }
            Escolha escolha = escolher(item);
            if (escolha.motivo() != null) {
                resultados.add(falhou(item, escolha.motivo()));
                continue;
            }
            UUID exercicioId = escolha.exercicio().getId();
            int series = 0;
            for (UUID alunoId : dosAlunos) {
                for (PlanoTreino p : porAluno.get(alunoId)) {
                    String escrito = emQualquerVersao.get(p.getId()).get(nome);
                    if (escrito == null || ligados.getOrDefault(p.getId(), Set.of()).contains(nome)) {
                        continue;
                    }
                    LigacaoDeExercicio l = ligacoes.save(LigacaoDeExercicio.noPlano(alunoId, p.getId(), escrito, chave,
                            item.cardio(), exercicioId, eu.usuarioId(), agora));
                    // Os treinos antigos do aluno entram também: senão a primeira carga depois seria um recorde falso.
                    for (var versao : itensPorVersao.getOrDefault(p.getId(), Map.of()).entrySet()) {
                        Set<UUID> uids = versao.getValue().get(nome);
                        if (uids != null) {
                            series += etiquetas.etiquetar(eu.consultoriaId(), alunoId, versao.getKey(), uids, exercicioId, l.getId());
                        }
                    }
                }
                mexidos.add(alunoId);
            }
            for (ModelosDeTreino.Modelo m : comONome) {
                Set<UUID> marcados = new HashSet<>();
                // Sem o id da linha (que a marcação não usa): ela só é gravada depois de saber o que marcou.
                var regra = new RegrasDeLigacao.Ligacao(null, chave, item.cardio(), exercicioId, true);
                modelos.alterar(m.receita(), c -> RegrasDeLigacao.marcar(c, regra, marcados));
                // O modelo ganhou de novo um item com um nome já ligado ao mesmo exercício: a mesma linha passa a contá-lo.
                LigacaoDeExercicio l = ativasDosModelos.stream().filter(a -> a.getReceitaId().equals(m.id())
                                && a.regra().nome().equals(nome) && a.getExercicioId().equals(exercicioId))
                        .findFirst().orElseGet(() -> LigacaoDeExercicio.noModelo(m.id(), semLigacao(m.treinos()).get(nome),
                                chave, item.cardio(), exercicioId, eu.usuarioId(), agora));
                l.marcar(marcados);
                ligacoes.save(l);
            }
            auditoria.registrarEvento(ACAO_LIGAR, "EXERCICIO", exercicioId,
                    "Ligou um nome do treino a um exercício da biblioteca.");
            resultados.add(new Ligacao(item.nome(), item.cardio(), true, null, exercicioId, dosAlunos.size(), comONome.size(), series));
        }
        mexidos.forEach(a -> indices.esquecerDoAluno(eu.consultoriaId(), a));
        return new Ligacoes(resultados);
    }

    @Transactional(readOnly = true)
    public Ligados ligados() {
        Map<List<Object>, List<LigacaoDeExercicio>> grupos = ativasAlcancadas().stream().collect(Collectors.groupingBy(
                l -> List.of(l.getNomeChave(), l.isCardio(), l.getExercicioId()), LinkedHashMap::new, Collectors.toList()));
        Map<UUID, String> nomes = exercicios.findByIdIn(grupos.values().stream().map(g -> g.getFirst().getExercicioId()).toList())
                .stream().collect(Collectors.toMap(Exercicio::getId, Exercicio::getNome));
        return new Ligados(grupos.values().stream()
                .map(g -> new Ligado(g.getFirst().getNome(), g.getFirst().isCardio(), g.getFirst().getExercicioId(),
                        nomes.get(g.getFirst().getExercicioId()),
                        distintos(g.stream().map(LigacaoDeExercicio::getAlunoId).toList()),
                        distintos(g.stream().map(LigacaoDeExercicio::getReceitaId).toList()),
                        g.stream().map(LigacaoDeExercicio::getCriadaEm).max(Comparator.naturalOrder()).orElseThrow()))
                .sorted(Comparator.comparing(Ligado::ligadoEm).reversed()
                        .thenComparing(Ligado::nome, String.CASE_INSENSITIVE_ORDER))
                .toList());
    }

    @Transactional
    public Desfeitos desfazer(UsuarioAutenticado eu, DesfazerRequest r) {
        Set<UUID> pedidos = r.itens().stream().map(ItemParaDesfazer::exercicioId).collect(Collectors.toSet());
        etiquetas.travar(ligacoes.findByDesfeitaEmIsNull().stream()
                .filter(l -> l.getAlunoId() != null && pedidos.contains(l.getExercicioId()))
                .map(LigacaoDeExercicio::getAlunoId).collect(Collectors.toSet()));
        // Lidas de novo com a trava: outro desfazer que acabou de gravar já não volta aqui.
        List<LigacaoDeExercicio> ativas = ativasAlcancadas();
        Map<UUID, ModelosDeTreino.Modelo> dosModelos = modelosQuePodeAlterar().stream()
                .collect(Collectors.toMap(ModelosDeTreino.Modelo::id, m -> m));
        Instant agora = Instant.now();
        Set<UUID> mexidos = new HashSet<>();
        Set<UUID> planosMexidos = new HashSet<>();
        List<Desfeito> resultados = new ArrayList<>();
        for (ItemParaDesfazer item : r.itens()) {
            Nome nome = new Nome(RegrasDeLigacao.chave(item.nome()), item.cardio());
            List<LigacaoDeExercicio> linhas = ativas.stream().filter(l -> l.getDesfeitaEm() == null
                    && l.getExercicioId().equals(item.exercicioId()) && l.regra().nome().equals(nome)).toList();
            Map<UUID, List<UUID>> porAluno = linhas.stream().filter(l -> l.getAlunoId() != null).collect(Collectors.groupingBy(
                    LigacaoDeExercicio::getAlunoId, Collectors.mapping(LigacaoDeExercicio::getId, Collectors.toList())));
            int series = 0;
            for (var aluno : porAluno.entrySet()) {
                series += etiquetas.desetiquetar(eu.consultoriaId(), aluno.getKey(), aluno.getValue());
            }
            mexidos.addAll(porAluno.keySet());
            int emModelos = 0;
            for (LigacaoDeExercicio l : linhas) {
                ModelosDeTreino.Modelo m = l.getReceitaId() == null ? null : dosModelos.get(l.getReceitaId());
                if (m != null) {
                    modelos.alterar(m.receita(), c -> RegrasDeLigacao.desmarcar(c, l.regra(), l.getItens()));
                    emModelos++;
                }
                if (l.getPlanoId() != null) {
                    planosMexidos.add(l.getPlanoId());
                }
                l.desfazer(eu.usuarioId(), agora);
            }
            if (!linhas.isEmpty()) {
                auditoria.registrarEvento(ACAO_DESFAZER, "EXERCICIO", item.exercicioId(),
                        "Desfez a ligação de um nome do treino com a biblioteca.");
            }
            resultados.add(new Desfeito(item.nome(), item.cardio(), item.exercicioId(), porAluno.size(), emModelos, series));
        }
        if (!planosMexidos.isEmpty()) {
            planos.subirVersao(eu.consultoriaId(), planosMexidos);
        }
        mexidos.forEach(a -> indices.esquecerDoAluno(eu.consultoriaId(), a));
        return new Desfeitos(resultados);
    }

    private record Escolha(Exercicio exercicio, Motivo motivo) {
    }

    /** O exercício da biblioteca do item, copiando do catálogo quando for o caso; nunca de outro tipo. */
    private Escolha escolher(ItemParaLigar item) {
        Exercicio e = null;
        if (item.exercicioId() != null && item.catalogoId() == null) {
            e = exercicios.findById(item.exercicioId()).filter(Exercicio::isAtivo).orElse(null);
        } else if (item.exercicioId() == null && item.catalogoId() != null) {
            CatalogoExercicio c = catalogo.findById(item.catalogoId()).orElse(null);
            if (c != null && cardio(c) != item.cardio()) {
                return new Escolha(null, Motivo.TIPO_DIFERENTE);
            }
            e = c == null ? null : biblioteca.exercicioDoCatalogo(c);
        }
        if (e == null) {
            return new Escolha(null, Motivo.EXERCICIO_NAO_ENCONTRADO);
        }
        return (e.getModalidade() == Exercicio.Modalidade.CARDIO) == item.cardio()
                ? new Escolha(e, null) : new Escolha(null, Motivo.TIPO_DIFERENTE);
    }

    private static boolean cardio(CatalogoExercicio c) {
        return Exercicio.Modalidade.CARDIO.name().equals(c.getModalidade());
    }

    private static Ligacao falhou(ItemParaLigar item, Motivo motivo) {
        return new Ligacao(item.nome(), item.cardio(), false, motivo, null, 0, 0, 0);
    }

    /** Os planos de treino dos alunos que quem pede alcança (sem os anonimizados), arquivados inclusive. */
    private Map<UUID, List<PlanoTreino>> planosDosAlunosAlcancados() {
        Map<UUID, List<PlanoTreino>> porAluno = planos.findByAlunoIdIsNotNull().stream()
                .collect(Collectors.groupingBy(PlanoTreino::getAlunoId));
        Set<UUID> alcancados = alunos.findAllById(porAluno.keySet()).stream()
                .filter(a -> !a.isAnonimizado() && AlunosDoEscopo.alcanca(a)).map(Aluno::getId).collect(Collectors.toSet());
        porAluno.keySet().retainAll(alcancados);
        return porAluno;
    }

    /** As linhas ativas que quem pede vê: as dos alunos que alcança e, podendo alterar modelo, as dos modelos. */
    private List<LigacaoDeExercicio> ativasAlcancadas() {
        List<LigacaoDeExercicio> ativas = ligacoes.findByDesfeitaEmIsNull();
        Set<UUID> alcancados = planosDosAlunosAlcancados().keySet();
        boolean comModelos = AcessoAtual.pode("MODELO_ALTERAR");
        return ativas.stream().filter(l -> l.getAlunoId() == null ? comModelos : alcancados.contains(l.getAlunoId())).toList();
    }

    private Map<UUID, Set<Nome>> nomesLigadosPorPlano(Set<UUID> alunoIds) {
        return alunoIds.isEmpty() ? Map.of() : ligacoes.findByAlunoIdIn(alunoIds).stream()
                .filter(l -> l.getDesfeitaEm() == null)
                .collect(Collectors.groupingBy(LigacaoDeExercicio::getPlanoId,
                        Collectors.mapping(l -> l.regra().nome(), Collectors.toSet())));
    }

    private List<ModelosDeTreino.Modelo> modelosQuePodeAlterar() {
        return AcessoAtual.pode("MODELO_ALTERAR") ? modelos.todos() : List.of();
    }

    private ConteudoTreino ler(String conteudo) {
        return json.readValue(conteudo, ConteudoTreino.class);
    }

    /** Os nomes sem ligação destes conteúdos, cada um com a grafia de onde apareceu primeiro. */
    private static Map<Nome, String> semLigacao(List<ConteudoTreino> conteudos) {
        Map<Nome, String> nomes = new LinkedHashMap<>();
        conteudos.forEach(c -> c.todasAsSessoes().forEach(s -> s.exerciciosOuVazio().forEach(e -> {
            Nome nome = RegrasDeLigacao.nomeSemLigacao(e);
            if (nome != null) {
                nomes.putIfAbsent(nome, e.nome().strip());
            }
        })));
        return nomes;
    }

    private static Map<Nome, Set<UUID>> uidsPorNome(ConteudoTreino conteudo) {
        Map<Nome, Set<UUID>> uids = new HashMap<>();
        conteudo.todasAsSessoes().forEach(s -> s.exerciciosOuVazio().forEach(e -> {
            Nome nome = e.uid() == null ? null : RegrasDeLigacao.nomeSemLigacao(e);
            if (nome != null) {
                uids.computeIfAbsent(nome, k -> new HashSet<>()).add(e.uid());
            }
        }));
        return uids;
    }

    private static int distintos(List<UUID> ids) {
        return (int) ids.stream().filter(Objects::nonNull).distinct().count();
    }
}
