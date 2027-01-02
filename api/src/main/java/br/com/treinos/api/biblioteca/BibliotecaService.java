package br.com.treinos.api.biblioteca;

import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.AlimentoRequest;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.AlimentoResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.CatalogoAlimentoResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.MedidaCaseira;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.CatalogoExercicioResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.CatalogoPagina;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ExercicioRequest;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ExercicioResponse;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ExerciciosPagina;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.FatoresDoAlimento;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.ImportacaoResultado;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.MedidasDoCatalogoRequest;
import br.com.treinos.api.biblioteca.dto.BibliotecaDtos.VideoProprio;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.CupomDeSuplemento;
import br.com.treinos.api.web.FiltrosDeLista;
import br.com.treinos.api.web.LinksExternos;
import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;
import br.com.treinos.api.web.VideoUrls;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import br.com.treinos.api.importacao.assistida.ia.ConfiancaDaSugestao;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.text.Collator;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Biblioteca da consultoria e importação do catálogo público. Tudo já isolado pelo {@code @TenantId}. */
@Service
public class BibliotecaService {

    private static final UUID NENHUM = new UUID(0L, 0L);
    private static final int LIMITE_PADRAO = 50;
    private static final int TAMANHO_DA_PAGINA = 30;
    private static final int LIMITE_MAXIMO = 200;
    private static final int LIMITE_POR_IDS = 100;
    /** Quantos grupos o filtro do catálogo aceita de uma vez (o catálogo tem bem menos). */
    private static final int LIMITE_GRUPOS = 50;
    /** Valor de enchimento quando não há filtro de grupo: o {@code in} da consulta não aceita lista vazia. */
    private static final List<String> SEM_GRUPO = List.of("");
    private static final BigDecimal FC_MINIMO = new BigDecimal("1.00");
    private static final BigDecimal FC_MAXIMO = new BigDecimal("20.00");
    private static final BigDecimal FCC_MINIMO = new BigDecimal("0.10");
    private static final BigDecimal FCC_MAXIMO = new BigDecimal("10.00");
    private static final BigDecimal BASE_DE_ARMAZENAMENTO = new BigDecimal("100");
    private static final BigDecimal KCAL_POR_G_DE_PROTEINA_E_CARBOIDRATO = new BigDecimal("4");
    private static final BigDecimal KCAL_POR_G_DE_GORDURA = new BigDecimal("9");
    private static final BigDecimal KCAL_MAXIMO = new BigDecimal("99999");
    /** Nome neutro: o rótulo não trouxe marca nem nome comercial. */
    static final String WHEY = WheyDoRotulo.NOME;
    private static final TypeReference<List<String>> TEXTOS = new TypeReference<>() { };
    private static final TypeReference<List<MedidaCaseira>> MEDIDAS = new TypeReference<>() { };
    private static final int MEDIDAS_MAXIMAS = 12;
    private static final int NOME_DA_MEDIDA_MAXIMO = 40;
    private static final int DESCRICAO_DA_MEDIDA_MAXIMA = 120;
    private static final BigDecimal PESO_DA_MEDIDA_MAXIMO = new BigDecimal("9999.99");

    private final ExercicioRepository exercicios;
    private final AlimentoRepository alimentos;
    private final CatalogoExercicioRepository catalogoExercicios;
    private final CatalogoAlimentoRepository catalogoAlimentos;
    private final MedidasDoCatalogoRepository medidasDoCatalogo;
    private final ConsultoriaRepository consultorias;
    private final VideoUrls videoUrls;
    private final ExercicioImagemRepository imagensProprias;
    private final ExercicioVideoRepository videos;
    private final JsonMapper json;

    public BibliotecaService(ExercicioRepository exercicios, AlimentoRepository alimentos,
                             CatalogoExercicioRepository catalogoExercicios,
                             CatalogoAlimentoRepository catalogoAlimentos, VideoUrls videoUrls,
                             ExercicioImagemRepository imagensProprias, ExercicioVideoRepository videos, JsonMapper json,
                             MedidasDoCatalogoRepository medidasDoCatalogo, ConsultoriaRepository consultorias) {
        this.exercicios = exercicios;
        this.alimentos = alimentos;
        this.catalogoExercicios = catalogoExercicios;
        this.catalogoAlimentos = catalogoAlimentos;
        this.medidasDoCatalogo = medidasDoCatalogo;
        this.consultorias = consultorias;
        this.videoUrls = videoUrls;
        this.imagensProprias = imagensProprias;
        this.videos = videos;
        this.json = json;
    }

    @Transactional(readOnly = true)
    public List<ExercicioResponse> exerciciosSimilares(String termo, Boolean cardio, String grupo) {
        if (termo.length() < 2 || termo.length() > 160) return List.of();
        var ids = principais(exercicios.nomesParaSugerir(cardio), ExercicioRepository.NomeAtivo::getId,
                nome -> ConfiancaDaSugestao.exercicio(termo, nome.getNome()), ExercicioRepository.NomeAtivo::getGrupo, grupo);
        var encontrados = porId(exercicios.findAllById(ids), Exercicio::getId);
        return responder(ids.stream().map(encontrados::get).filter(Objects::nonNull).toList());
    }

    @Transactional(readOnly = true)
    public List<AlimentoResponse> alimentosSimilares(String termo, String grupo) {
        if (termo.length() < 2 || termo.length() > 160) return List.of();
        var ids = principais(alimentos.nomesParaSugerir(Alimento.Tipo.ALIMENTO), AlimentoRepository.NomeAtivo::getId,
                nome -> ConfiancaDaSugestao.alimento(termo, nome.getNome()), AlimentoRepository.NomeAtivo::getGrupo, grupo);
        var encontrados = porId(alimentos.findAllById(ids), Alimento::getId);
        return ids.stream().map(encontrados::get).filter(Objects::nonNull).map(this::resposta).toList();
    }

    private static <T> List<UUID> principais(List<T> nomes, java.util.function.Function<T, UUID> id,
                                             java.util.function.ToDoubleFunction<T> confianca,
                                             java.util.function.Function<T, String> grupo, String preferencia) {
        String preferido = Buscas.semAcento(preferencia);
        record Candidato(UUID id, double nota, boolean mesmoGrupo) {}
        return nomes.stream().map(nome -> new Candidato(id.apply(nome), confianca.applyAsDouble(nome),
                        !preferido.isEmpty() && preferido.equals(Buscas.semAcento(grupo.apply(nome)))))
                .filter(candidato -> candidato.nota() >= ConfiancaDaSugestao.SEGURA)
                .sorted(java.util.Comparator.comparingDouble(Candidato::nota).thenComparing(Candidato::mesmoGrupo).reversed())
                .limit(3).map(Candidato::id).toList();
    }

    private static <T> Map<UUID, T> porId(List<T> itens, java.util.function.Function<T, UUID> id) {
        Map<UUID, T> encontrados = new HashMap<>();
        itens.forEach(item -> encontrados.put(id.apply(item), item));
        return encontrados;
    }

    // ---- Exercícios ----

    @Transactional(readOnly = true)
    public List<ExercicioResponse> listarExercicios(String busca) {
        if (busca == null || busca.isBlank()) {
            return responder(exercicios.buscarAtivos(Buscas.padrao(busca)));
        }
        return responder(exercicios.todosAtivos().stream().filter(e -> ExpansorTermosExercicio.casou(e, busca)).toList());
    }

    /**
     * Uma página de exercícios ativos da consultoria. A busca ignora acento e olha nome e grupo muscular, como o
     * filtro de antes; o filtro de grupo é por igualdade (OU entre os escolhidos); {@code grupos} traz todos os da
     * consultoria, sem aplicar o próprio filtro, para o seletor não encolher; {@code modalidades} idem, na ordem do enum.
     * {@code video} e {@code imagem} (nulo = não filtra; true = só com, false = só sem; imagem = própria ou foto do
     * catálogo; vídeo = link ou vídeo próprio) e {@code modalidade} (OU; fora do enum = 400 {@code FILTRO_INVALIDO}) valem antes de paginar.
     * shortcut: filtra em memória sobre os ativos da consultoria (centenas), sem coluna de busca; indexar se passar de milhares.
     */
    @Transactional(readOnly = true)
    public ExerciciosPagina paginaDeExercicios(String busca, List<String> grupos, Boolean video, Boolean imagem,
                                               List<String> modalidade, Integer pagina, Integer tamanho) {
        Set<String> filtro = new HashSet<>(gruposDoFiltro(grupos));
        Set<Exercicio.Modalidade> modalidades = FiltrosDeLista.enums(Exercicio.Modalidade.class, modalidade, "modalidade");
        String termo = Buscas.semAcento(busca);
        if (termo.length() > 100) {
            termo = termo.substring(0, 100);
        }
        List<Exercicio> ativos = exercicios.todosAtivos();
        Collator ordem = Collator.getInstance(Locale.forLanguageTag("pt-BR"));
        List<String> todosOsGrupos = ativos.stream().map(e -> Buscas.opcional(e.getGrupoMuscular()))
                .filter(Objects::nonNull).distinct().sorted(ordem).toList();
        List<Exercicio.Modalidade> todasAsModalidades = ativos.stream().map(Exercicio::getModalidade).distinct().sorted().toList();
        String procurado = termo;
        // As consultas de mídia rodam sobre todos os ativos só quando o filtro de vídeo ou de imagem está ligado.
        Midias midias = imagem == null && video == null ? null : midiasDe(ativos);
        List<Exercicio> casaram = ativos.stream()
                .filter(e -> filtro.isEmpty() || filtro.contains(Objects.toString(Buscas.opcional(e.getGrupoMuscular()), "")))
                .filter(e -> modalidades.isEmpty() || modalidades.contains(e.getModalidade()))
                .filter(e -> video == null || video == (Buscas.opcional(e.getVideoUrl()) != null
                        || midias.videos().containsKey(e.getId())))
                .filter(e -> imagem == null || imagem == midias.temImagem(e))
                .filter(e -> ExpansorTermosExercicio.casou(e, procurado))
                .toList();
        int tam = tamanho == null ? TAMANHO_DA_PAGINA : Math.max(1, Math.min(tamanho, LIMITE_MAXIMO));
        long de = Math.min((long) Math.max(0, pagina == null ? 0 : pagina) * tam, casaram.size());
        List<Exercicio> da = casaram.subList((int) de, (int) Math.min(de + tam, casaram.size()));
        return new ExerciciosPagina(responder(da, midias == null ? midiasDe(da) : midias), casaram.size(), todosOsGrupos,
                todasAsModalidades.stream().map(Enum::name).toList());
    }

    /** Fotos do catálogo de origem, imagem própria e vídeo próprio de uma lista, em três consultas (sem uma por exercício). */
    private record Midias(Map<UUID, List<String>> fotos, Map<UUID, Instant> proprias, Map<UUID, VideoProprio> videos) {
        /** Imagem própria ou foto do catálogo: o que a miniatura da lista mostra. */
        boolean temImagem(Exercicio e) {
            List<String> doCatalogo = e.getCatalogoId() == null ? null : fotos.get(e.getCatalogoId());
            return proprias.containsKey(e.getId()) || (doCatalogo != null && !doCatalogo.isEmpty());
        }
    }

    private Midias midiasDe(List<Exercicio> lista) {
        Set<UUID> deCatalogo = new HashSet<>();
        Set<UUID> todos = new HashSet<>();
        for (Exercicio e : lista) {
            todos.add(e.getId());
            if (e.getCatalogoId() != null) {
                deCatalogo.add(e.getCatalogoId());
            }
        }
        Map<UUID, List<String>> fotos = new HashMap<>();
        if (!deCatalogo.isEmpty()) {
            catalogoExercicios.findAllById(deCatalogo).forEach(c -> fotos.put(c.getId(), c.getImagens()));
        }
        Map<UUID, Instant> proprias = new HashMap<>();
        Map<UUID, VideoProprio> comVideo = new HashMap<>();
        if (!todos.isEmpty()) {
            imagensProprias.marcas(todos).forEach(m -> proprias.put(m.exercicioId(), m.atualizadaEm()));
            videos.prontos(todos).forEach(v -> comVideo.put(v.getExercicioId(),
                    new VideoProprio(v.getId(), v.getTamanho(), v.getDuracaoSegundos(), v.getCriadoEm())));
        }
        return new Midias(fotos, proprias, comVideo);
    }

    /** Resposta dos exercícios com as fotos do catálogo de origem, a marca da imagem própria e o vídeo próprio. */
    List<ExercicioResponse> responder(List<Exercicio> lista) {
        return lista.isEmpty() ? List.of() : responder(lista, midiasDe(lista));
    }

    private static List<ExercicioResponse> responder(List<Exercicio> lista, Midias midias) {
        if (lista.isEmpty()) {
            return List.of();
        }
        Map<UUID, List<String>> fotos = midias.fotos();
        Map<UUID, Instant> proprias = midias.proprias();
        return lista.stream().map(e -> ExercicioResponse.de(e,
                e.getCatalogoId() == null ? List.of() : fotos.getOrDefault(e.getCatalogoId(), List.of()),
                proprias.get(e.getId()), midias.videos().get(e.getId()))).toList();
    }

    ExercicioResponse responder(Exercicio e) {
        return responder(List.of(e)).getFirst();
    }

    @Transactional
    public ExercicioResponse criarExercicio(ExercicioRequest r) {
        return criarExercicio(r, false, null);
    }

    @Transactional
    public ExercicioResponse criarExercicio(ExercicioRequest r, boolean criadoNaMontagem, Exercicio.Finalidade finalidade) {
        String nome = r.nome().trim();
        exigirNomeLivreExercicio(nome, NENHUM);
        boolean cardio = r.modalidade() == Exercicio.Modalidade.CARDIO;
        Exercicio e = new Exercicio(nome, cardio ? null : Buscas.opcional(r.grupoMuscular()),
                cardio ? null : Buscas.opcional(r.equipamento()), r.modalidade(), videoUrls.normalizar(r.videoUrl()),
                Buscas.opcional(r.observacoes()), Exercicio.Origem.MANUAL);
        e.marcarCriadoNaMontagem(criadoNaMontagem);
        if (finalidade != null && cardio != (finalidade == Exercicio.Finalidade.CARDIO)) {
            throw new ValidacaoException("Confira o tipo do exercício.", "EXERCICIO_INVALIDO",
                    List.of(new ApiError.FieldError("finalidade", "O tipo precisa corresponder à modalidade.")));
        }
        e.definirFinalidade(finalidade);
        e.definirCardio(r.tipoDeCardio(), r.medidasDeCardio());
        return responder(exercicios.saveAndFlush(e));
    }

    /**
     * Com {@code CARDIO}, grupo e equipamento ficam nulos (o formulário não os mostra; D13 do plano do cardio). Trocar a
     * modalidade para fora do cardio zera o tipo antes de gravar (o CHECK da V113 recusaria).
     */
    @Transactional
    public ExercicioResponse alterarExercicio(UUID id, ExercicioRequest r) {
        Exercicio e = exercicioAtivo(id);
        String nome = r.nome().trim();
        exigirNomeLivreExercicio(nome, id);
        boolean cardio = r.modalidade() == Exercicio.Modalidade.CARDIO;
        e.alterar(nome, cardio ? null : Buscas.opcional(r.grupoMuscular()),
                cardio ? null : Buscas.opcional(r.equipamento()), r.modalidade(), videoUrls.normalizar(r.videoUrl()),
                Buscas.opcional(r.observacoes()));
        if (e.getFinalidade() != null && cardio != (e.getFinalidade() == Exercicio.Finalidade.CARDIO)) {
            e.definirFinalidade(null);
        }
        e.marcarCriadoNaMontagem(false);
        e.definirCardio(r.tipoDeCardio(), r.medidasDeCardio());
        return responder(exercicios.saveAndFlush(e));
    }

    @Transactional
    public void inativarExercicio(UUID id) {
        exercicioAtivo(id).inativar();
    }

    @Transactional
    public void inativarExercicios(List<UUID> ids) {
        InativacaoEmLote.inativar(ids, exercicios::findAllById, Exercicio::isAtivo, Exercicio::inativar,
                "Exercício não encontrado.");
    }

    /**
     * {@code naBiblioteca} compara o nome como a importação ({@link #nomeNaBiblioteca}, sobre {@code nomesAtivos}, já da
     * consultoria pelo {@code @TenantId}): o selo "Já na biblioteca" e o filtro dizem exatamente o que a importação ignoraria.
     * shortcut: os nomes da biblioteca vão como lista na consulta (um parâmetro por nome); trocar por subconsulta se a
     * biblioteca passar de dezenas de milhares de exercícios.
     */
    @Transactional(readOnly = true)
    public CatalogoPagina<CatalogoExercicioResponse> catalogoExercicios(String busca, List<String> grupos, List<String> modalidade,
                                                                         Boolean imagem, Boolean naBiblioteca, Integer limite) {
        List<String> filtro = gruposDoFiltro(grupos);
        List<String> modalidades = FiltrosDeLista.enums(Exercicio.Modalidade.class, modalidade, "modalidade").stream().map(Enum::name).toList();
        Set<String> nomes = new HashSet<>(exercicios.nomesAtivos());
        int modo = modoDaBiblioteca(naBiblioteca);
        Page<CatalogoExercicio> pagina = catalogoExercicios.buscar(Buscas.padraoSemAcento(busca),
                filtro.isEmpty(), filtro.isEmpty() ? SEM_GRUPO : filtro, modalidades.isEmpty(), modalidades.isEmpty() ? SEM_GRUPO : modalidades,
                imagem, modo, nomesDaConsulta(modo, nomes), primeiraPagina(limite));
        return new CatalogoPagina<>(pagina.map(c -> CatalogoExercicioResponse.de(c, nomeNaBiblioteca(nomes, c.getNome()))).getContent(),
                pagina.getTotalElements());
    }

    private static boolean nomeNaBiblioteca(Set<String> nomesAtivos, String nome) {
        return nomesAtivos.contains(chaveDoNome(nome));
    }

    /**
     * Chave do nome contra {@code nomesAtivos} (que já vem em minúsculas): a importação ignora o que casa e o catálogo marca
     * "Já na biblioteca" pela mesma regra.
     */
    private static String chaveDoNome(String nome) {
        return nome.toLowerCase(Locale.ROOT);
    }

    /** Sem o filtro (modo 0) a lista não vai à consulta: o conjunto em Java basta para o selo. */
    private static Collection<String> nomesDaConsulta(int modo, Set<String> nomes) {
        return modo == 0 || nomes.isEmpty() ? SEM_GRUPO : nomes;
    }

    /** 0 = todos, 1 = só os que já estão na biblioteca, 2 = só os que faltam (o {@code biblioteca} das consultas do catálogo). */
    private static int modoDaBiblioteca(Boolean naBiblioteca) {
        return naBiblioteca == null ? 0 : naBiblioteca ? 1 : 2;
    }

    @Transactional(readOnly = true)
    public List<String> gruposDoCatalogoDeExercicios() {
        return catalogoExercicios.grupos();
    }

    /** Grupos do filtro: sem espaços nas pontas, sem vazios nem repetidos; vazio = não filtra. */
    private static List<String> gruposDoFiltro(List<String> grupos) {
        if (grupos == null) {
            return List.of();
        }
        List<String> limpos = grupos.stream().map(Buscas::opcional).filter(Objects::nonNull).distinct().toList();
        if (limpos.size() > LIMITE_GRUPOS) {
            throw new BadRequestException("Escolha no máximo " + LIMITE_GRUPOS + " grupos por vez.");
        }
        return limpos;
    }

    /** Limite padrão 50 e máximo 200 (o catálogo tem mais de mil itens). */
    private static Pageable primeiraPagina(Integer limite) {
        int tamanho = limite == null ? LIMITE_PADRAO : Math.max(1, Math.min(limite, LIMITE_MAXIMO));
        return PageRequest.of(0, tamanho);
    }

    /** Copia do catálogo para a biblioteca; nome que já existe (ignorando maiúsculas) fica de fora. */
    @Transactional
    public ImportacaoResultado importarCatalogoExercicios(List<UUID> ids) {
        Set<String> existentes = new HashSet<>(exercicios.nomesAtivos());
        Set<UUID> pedidos = new HashSet<>(ids);
        int importados = 0;
        for (CatalogoExercicio c : catalogoExercicios.findAllById(pedidos)) {
            if (!existentes.add(chaveDoNome(c.getNome()))) {
                continue;
            }
            exercicios.save(copiaDoCatalogo(c));
            importados++;
        }
        // Ignorados = já existiam na biblioteca ou id fora do catálogo.
        return new ImportacaoResultado(importados, pedidos.size() - importados);
    }

    /**
     * O exercício da biblioteca que vale por este do catálogo, sem duplicar: o ativo que veio dele, senão o ativo de mesmo
     * nome, senão a cópia nova (ligar um nome do treino, item 52).
     */
    @Transactional
    public Exercicio exercicioDoCatalogo(CatalogoExercicio c) {
        List<Exercicio> ativos = exercicios.todosAtivos();
        return ativos.stream().filter(e -> c.getId().equals(e.getCatalogoId())).findFirst()
                .or(() -> ativos.stream().filter(e -> chaveDoNome(e.getNome()).equals(chaveDoNome(c.getNome()))).findFirst())
                .orElseGet(() -> exercicios.saveAndFlush(copiaDoCatalogo(c)));
    }

    private static Exercicio copiaDoCatalogo(CatalogoExercicio c) {
        return new Exercicio(c.getNome(), c.getGrupoMuscular(), c.getEquipamento(),
                Exercicio.Modalidade.valueOf(c.getModalidade()), null, null, Exercicio.Origem.CATALOGO, c.getId());
    }

    // ---- Alimentos ----

    /**
     * {@code tipo} vazio = só alimentos comuns (a lista de hoje). {@code SUPLEMENTO} lista os suplementos, com busca sem
     * acento e filtro de categoria em {@code grupo}. Outro valor = 400 {@code FILTRO_INVALIDO}, sem repetir o texto.
     */
    @Transactional(readOnly = true)
    public List<AlimentoResponse> listarAlimentos(String busca, String tipo, String grupo) {
        if (tipo == null || tipo.isBlank() || "ALIMENTO".equals(tipo)) {
            return alimentos.buscarAtivos(Buscas.padrao(busca)).stream().map(this::resposta).toList();
        }
        if (!"SUPLEMENTO".equals(tipo)) {
            throw new BadRequestException("Filtro de tipo inválido.", FiltrosDeLista.CODIGO);
        }
        String categoria = grupo == null ? "" : grupo.trim();
        return alimentos.buscarSuplementos(Buscas.padraoSemAcento(busca), categoria, Alimento.Tipo.SUPLEMENTO).stream()
                .map(this::resposta).toList();
    }

    /**
     * Fatores de correção e de cocção e o grupo atuais dos alimentos pedidos, para a prévia da lista de compras no editor da dieta
     * (plano do aluno ou modelo). Mesma busca da publicação ({@code PlanoDietaService.paraPublicar}): inativos entram,
     * porque a publicação também os copia, e alimento de outra consultoria some pelo {@code @TenantId} (como se não
     * existisse). O id que não é da biblioteca é procurado no catálogo público (item usado direto na dieta, V161), pela
     * regra de {@link #fatoresDoCatalogo}; o que não existe em lugar nenhum fica fora da resposta. No máximo
     * {@value #LIMITE_MAXIMO} ids distintos por chamada.
     */
    @Transactional(readOnly = true)
    public List<FatoresDoAlimento> fatoresDosAlimentos(List<UUID> ids) {
        Set<UUID> distintos = distintos(ids, LIMITE_MAXIMO);
        if (distintos.isEmpty()) return List.of();
        List<FatoresDoAlimento> fatores = new ArrayList<>(
                alimentos.findAllById(distintos).stream().map(FatoresDoAlimento::de).toList());
        Set<UUID> faltam = new LinkedHashSet<>(distintos);
        fatores.forEach(f -> faltam.remove(f.alimentoId()));
        fatores.addAll(fatoresDoCatalogo(faltam).values());
        return fatores;
    }

    /**
     * Fatores, grupo e nome dos itens do catálogo público pedidos, como a cópia do "Importar do catálogo" os gravaria
     * ({@link FatoresDoAlimento#doCatalogo}). Regra única da leitura direta (V161): serve a {@code /alimentos/fatores} e a
     * publicação da dieta. Id que não é do catálogo fica fora. Quem chama dá precedência ao alimento da consultoria.
     */
    @Transactional(readOnly = true)
    public Map<UUID, FatoresDoAlimento> fatoresDoCatalogo(Collection<UUID> ids) {
        if (ids.isEmpty()) return Map.of();
        Map<UUID, FatoresDoAlimento> porId = new HashMap<>();
        for (CatalogoAlimento c : catalogoAlimentos.findAllById(ids)) {
            porId.put(c.getId(), FatoresDoAlimento.doCatalogo(c));
        }
        return porId;
    }

    /** Ids distintos do pedido, na ordem em que vieram; acima do teto, 400. */
    private static Set<UUID> distintos(List<UUID> ids, int teto) {
        Set<UUID> distintos = ids == null ? Set.of() : new LinkedHashSet<>(ids);
        if (distintos.size() > teto) {
            throw new BadRequestException("Peça no máximo " + teto + " alimentos por vez.");
        }
        return distintos;
    }

    @Transactional
    public AlimentoResponse criarAlimento(AlimentoRequest r) {
        return criarAlimento(r, false, null);
    }

    @Transactional
    public AlimentoResponse criarAlimento(AlimentoRequest r, boolean criadoNaMontagem, Alimento.EstadoPreparo estadoPreparo) {
        Alimento.Tipo tipo = tipoDoCorpo(r.tipo());
        Alimento.Valores valores = valores(r, tipo, null, criadoNaMontagem && r.kcal() != null);
        exigirNomeLivre(valores, tipo, NENHUM);
        Alimento novo = new Alimento(valores, Exercicio.Origem.MANUAL, tipo);
        novo.marcarCriadoNaMontagem(criadoNaMontagem);
        novo.definirEstadoPreparo(estadoPreparo);
        novo.definirMedidasCaseiras(medidasCaseiras(r.medidasCaseiras()));
        return resposta(alimentos.saveAndFlush(novo));
    }

    /**
     * Só o {@code SeedDemo} (dados fictícios): cria o alimento com o kcal informado, sem derivar dos macros, como os
     * seeds e o catálogo (a decisão da C48 é que seed mantém o kcal gravado). Nenhuma rota chama este método.
     */
    @Transactional
    public AlimentoResponse criarAlimentoDeSeed(AlimentoRequest r) {
        Alimento.Valores valores = valores(r, Alimento.Tipo.ALIMENTO, null, true);
        exigirNomeLivre(valores, Alimento.Tipo.ALIMENTO, NENHUM);
        return resposta(alimentos.saveAndFlush(new Alimento(valores, Exercicio.Origem.MANUAL, Alimento.Tipo.ALIMENTO)));
    }

    @Transactional
    public AlimentoResponse alterarAlimento(UUID id, AlimentoRequest r) {
        Alimento a = alimentoAtivo(id);
        if (r.tipo() != null && !r.tipo().isBlank() && !a.getTipo().name().equals(r.tipo())) {
            throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO",
                    List.of(new ApiError.FieldError("tipo", "O tipo não muda depois de gravado.")));
        }
        Alimento.Valores valores = valores(r, a.getTipo(), a, false);
        exigirNomeLivre(valores, a.getTipo(), id);
        a.alterar(valores);
        a.marcarCriadoNaMontagem(false);
        // Nulo mantém as gravadas (cliente que não conhece o campo); lista vazia apaga.
        if (r.medidasCaseiras() != null) {
            a.definirMedidasCaseiras(medidasCaseiras(r.medidasCaseiras()));
        }
        return resposta(alimentos.saveAndFlush(a));
    }

    /**
     * Cria os suplementos padrão que esta consultoria ainda não tem. Nome que já existe (mesmo inativo) fica como está.
     * Kcal fica nulo no catálogo Heavy Suppz, que não traz valor nutricional. O Whey do rótulo entra com os valores gravados.
     */
    @Transactional
    public void garantirSuplementosPadrao() {
        Set<String> nomes = new HashSet<>();
        for (String nome : alimentos.nomes(Alimento.Tipo.SUPLEMENTO)) {
            nomes.add(Buscas.semAcento(nome));
        }
        for (SuplementosPadrao.Item item : SuplementosPadrao.itens(json)) {
            String busca = Buscas.semAcento(item.nome());
            if (!nomes.add(busca)) continue;
            alimentos.save(new Alimento(new Alimento.Valores(item.nome(), BASE_DE_ARMAZENAMENTO, "g", null, null, null,
                    null, null, null, null, null, null, Buscas.opcional(item.categoria()), Buscas.opcional(item.marca()),
                    item.link(), null, Buscas.opcional(item.porcao()), Buscas.opcional(item.porcoesPorEmbalagem()),
                    json.writeValueAsString(item.sabores()), busca), Exercicio.Origem.MANUAL, Alimento.Tipo.SUPLEMENTO));
        }
        garantirWhey(nomes);
    }

    /** Cardios padrão ({@link CardiosPadrao}) que a consultoria ainda não tem pelo nome, ativo ou excluído, sem caixa. */
    @Transactional
    public void garantirCardiosPadrao() {
        Set<String> nomes = new HashSet<>(exercicios.todosOsNomes());
        for (CardiosPadrao.Item item : CardiosPadrao.ITENS) {
            if (!nomes.add(chaveDoNome(item.nome()))) continue;
            Exercicio e = new Exercicio(item.nome(), null, null, Exercicio.Modalidade.CARDIO, null, null, Exercicio.Origem.MANUAL);
            e.definirCardio(item.tipo(), null);
            exercicios.save(e);
        }
    }

    /**
     * Rótulo do Whey (E-002): 30 g, 124 kcal, carboidrato 2,3 g, proteína 24 g, gordura 2,1 g, cerca de 33 porções.
     * Sem marca. Nome que já existe não é alterado. O sódio não tem coluna e a fibra do rótulo não foi informada: fica nula.
     */
    private void garantirWhey(Set<String> nomesSemAcento) {
        String busca = Buscas.semAcento(WHEY);
        if (!nomesSemAcento.add(busca)) return;
        alimentos.save(new Alimento(new Alimento.Valores(WHEY, WheyDoRotulo.BASE, "g", WheyDoRotulo.KCAL,
                WheyDoRotulo.PROTEINA, WheyDoRotulo.CARBOIDRATO, WheyDoRotulo.GORDURA, null, null, null, null, null, null,
                null, null, null, WheyDoRotulo.PORCAO, WheyDoRotulo.PORCOES, WheyDoRotulo.SABORES, busca),
                Exercicio.Origem.MANUAL, Alimento.Tipo.SUPLEMENTO));
    }

    @Transactional
    public void inativarAlimento(UUID id) {
        alimentoAtivo(id).inativar();
    }

    /** Como o DELETE de um: qualquer tipo (alimento ou suplemento). */
    @Transactional
    public void inativarAlimentos(List<UUID> ids) {
        InativacaoEmLote.inativar(ids, alimentos::findAllById, Alimento::isAtivo, Alimento::inativar,
                "Alimento não encontrado.");
    }

    /**
     * Os da TACO parecidos com o nome do "Criar alimento" (28/12), pela mesma comparação de {@link #alimentosSimilares};
     * o que a consultoria já tem pelo nome fica fora (a cópia esconde o original e já aparece nos parecidos dela).
     */
    @Transactional(readOnly = true)
    public List<CatalogoAlimentoResponse> similaresDaTaco(String termo, String grupo) {
        if (termo.length() < 2 || termo.length() > 160) return List.of();
        Set<String> nomes = nomesDeAlimentosAtivos();
        var taco = catalogoAlimentos.findAll().stream()
                .filter(c -> c.getFonte() != null && c.getFonte().startsWith("TACO") && !nomeNaBiblioteca(nomes, c.getNome()))
                .toList();
        var ids = principais(taco, CatalogoAlimento::getId, c -> ConfiancaDaSugestao.alimento(termo, c.getNome()),
                CatalogoAlimento::getGrupo, grupo);
        return catalogoAlimentosPorIds(ids);
    }

    @Transactional(readOnly = true)
    public CatalogoPagina<CatalogoAlimentoResponse> catalogoAlimentos(String busca, List<String> grupos, List<String> unidade,
                                                                       Boolean naBiblioteca, Integer limite) {
        List<String> filtro = gruposDoFiltro(grupos);
        List<String> unidades = FiltrosDeLista.valores(unidade, "unidade");
        // Os alimentos comuns, como na importação (suplemento com o mesmo nome não conta).
        Set<String> nomes = nomesDeAlimentosAtivos();
        int modo = modoDaBiblioteca(naBiblioteca);
        Page<CatalogoAlimento> pagina = catalogoAlimentos.buscar(Buscas.padraoSemAcento(busca),
                filtro.isEmpty(), filtro.isEmpty() ? SEM_GRUPO : filtro, unidades.isEmpty(), unidades.isEmpty() ? SEM_GRUPO : unidades,
                modo, nomesDaConsulta(modo, nomes), primeiraPagina(limite));
        var ajustes = ajustesDasMedidas(pagina.getContent().stream().map(CatalogoAlimento::getId).toList());
        return new CatalogoPagina<>(pagina.map(c -> responderCatalogo(c, nomes, ajustes.get(c.getId()))).getContent(),
                pagina.getTotalElements());
    }

    /**
     * Itens do catálogo pelos ids (leitura direta da TACO, V161: o item da dieta aponta para o id do catálogo), na ordem
     * pedida; id que não é do catálogo fica fora. No máximo {@value #LIMITE_POR_IDS} ids distintos, senão 400.
     * {@code naBiblioteca} como na busca.
     */
    @Transactional(readOnly = true)
    public List<CatalogoAlimentoResponse> catalogoAlimentosPorIds(List<UUID> ids) {
        Set<UUID> distintos = distintos(ids, LIMITE_POR_IDS);
        if (distintos.isEmpty()) return List.of();
        Map<UUID, CatalogoAlimento> porId = porId(catalogoAlimentos.findAllById(distintos), CatalogoAlimento::getId);
        Set<String> nomes = nomesDeAlimentosAtivos();
        var ajustes = ajustesDasMedidas(porId.keySet());
        return distintos.stream().map(porId::get).filter(Objects::nonNull)
                .map(c -> responderCatalogo(c, nomes, ajustes.get(c.getId())))
                .toList();
    }

    @Transactional
    public CatalogoAlimentoResponse ajustarMedidasDoCatalogo(UUID id, MedidasDoCatalogoRequest pedido) {
        CatalogoAlimento item = itemDaTaco(id);
        MedidasDoCatalogo ajuste = travarAjuste(id, pedido.versao());
        String medidas = medidasCaseiras(pedido.medidas());
        if (ajuste == null) ajuste = new MedidasDoCatalogo(id);
        ajuste.substituir(medidas == null ? "[]" : medidas);
        medidasDoCatalogo.save(ajuste);
        return responderCatalogo(item, nomesDeAlimentosAtivos(), ajuste);
    }

    @Transactional
    public CatalogoAlimentoResponse restaurarMedidasDoCatalogo(UUID id, UUID versao) {
        CatalogoAlimento item = itemDaTaco(id);
        MedidasDoCatalogo ajuste = travarAjuste(id, versao);
        if (ajuste != null) medidasDoCatalogo.delete(ajuste);
        return responderCatalogo(item, nomesDeAlimentosAtivos(), null);
    }

    private CatalogoAlimento itemDaTaco(UUID id) {
        return catalogoAlimentos.findById(id)
                .filter(c -> c.getFonte() != null && c.getFonte().startsWith("TACO"))
                .orElseThrow(() -> new NaoEncontradoException("Alimento da TACO não encontrado."));
    }

    /** Serializa a primeira gravação, quando ainda não existe linha de ajuste para travar. */
    private MedidasDoCatalogo travarAjuste(UUID id, UUID versao) {
        if (consultorias.travar(TenantContext.get()).isEmpty()) {
            throw new NaoEncontradoException("Consultoria não encontrada.");
        }
        MedidasDoCatalogo ajuste = medidasDoCatalogo.findByCatalogoAlimentoId(id).orElse(null);
        if (!Objects.equals(versao, ajuste == null ? null : ajuste.getVersao())) {
            throw new ConflictException("As medidas mudaram. Reabra o alimento para editar.", "MEDIDAS_DESATUALIZADAS");
        }
        return ajuste;
    }

    private Map<UUID, MedidasDoCatalogo> ajustesDasMedidas(Collection<UUID> ids) {
        return ids.isEmpty() ? Map.of() : porId(medidasDoCatalogo.findAllByCatalogoAlimentoIdIn(ids),
                MedidasDoCatalogo::getCatalogoAlimentoId);
    }

    private Set<String> nomesDeAlimentosAtivos() {
        return new HashSet<>(alimentos.nomesAtivos(Alimento.Tipo.ALIMENTO));
    }

    private CatalogoAlimentoResponse responderCatalogo(CatalogoAlimento c, Set<String> nomes, MedidasDoCatalogo ajuste) {
        return CatalogoAlimentoResponse.de(c, nomeNaBiblioteca(nomes, c.getNome()), medidasDe(c.getMedidasCaseiras()),
                ajuste == null ? null : medidasDe(ajuste.getMedidasCaseiras()), ajuste == null ? null : ajuste.getVersao());
    }

    @Transactional(readOnly = true)
    public List<String> gruposDoCatalogoDeAlimentos() {
        return catalogoAlimentos.grupos();
    }

    @Transactional
    public ImportacaoResultado importarCatalogoAlimentos(List<UUID> ids) {
        Set<String> existentes = nomesDeAlimentosAtivos();
        Set<UUID> pedidos = new HashSet<>(ids);
        var ajustes = ajustesDasMedidas(pedidos);
        int importados = 0;
        for (CatalogoAlimento c : catalogoAlimentos.findAllById(pedidos)) {
            if (!existentes.add(chaveDoNome(c.getNome()))) {
                continue;
            }
            alimentos.save(copia(c, ajustes.get(c.getId())));
            importados++;
        }
        return new ImportacaoResultado(importados, pedidos.size() - importados);
    }

    /**
     * O alimento ativo da biblioteca com o nome deste item do catálogo ou, sem ele, a cópia do item (a mesma do
     * "Importar do catálogo"). Nulo se o id não é do catálogo. Quem chama confere {@code BIBLIOTECA_ALTERAR}.
     */
    @Transactional
    public Alimento alimentoDoCatalogo(UUID catalogoId) {
        CatalogoAlimento c = catalogoAlimentos.findById(catalogoId).orElse(null);
        if (c == null) {
            return null;
        }
        String chave = chaveDoNome(c.getNome());
        return alimentos.buscarAtivos(Buscas.padrao(c.getNome())).stream()
                .filter(a -> chaveDoNome(a.getNome()).equals(chave)).findFirst()
                .orElseGet(() -> alimentos.save(copia(c, medidasDoCatalogo.findByCatalogoAlimentoId(catalogoId).orElse(null))));
    }

    /** Kcal nula (o sal da TACO) fica nula na cópia: {@code alimento.kcal} aceita nulo desde a V086. */
    private static Alimento copia(CatalogoAlimento c, MedidasDoCatalogo ajuste) {
        FatoresDoAlimento fatores = FatoresDoAlimento.doCatalogo(c);
        Alimento a = new Alimento(Alimento.Valores.deAlimento(c.getNome(), c.getBaseQuantidade(), c.getBaseUnidade(),
                c.getKcal(), c.getProteina(), c.getCarboidrato(), c.getGordura(), c.getFibra(), c.getGramasPorUnidade(),
                c.getFonte(), fatores.fatorCorrecao(), fatores.fatorCoccao(), fatores.grupo(), null),
                Exercicio.Origem.CATALOGO);
        a.definirTracos(c.getTracos());
        a.definirMedidasCaseiras(ajuste == null ? c.getMedidasCaseiras() : ajuste.getMedidasCaseiras());
        return a;
    }

    /**
     * Medidas caseiras do corpo, aparadas, em JSON (vazia = nulo). Até {@value #MEDIDAS_MAXIMAS}, nome de 1 a
     * {@value #NOME_DA_MEDIDA_MAXIMO} sem repetir (sem caixa nem acento) e peso de 0,01 a 9.999,99 com até 2 casas, senão
     * 422 {@code ALIMENTO_INVALIDO} no campo, com mensagem fixa (o texto digitado não volta).
     */
    private String medidasCaseiras(List<MedidaCaseira> pedidas) {
        if (pedidas == null || pedidas.isEmpty()) {
            return null;
        }
        List<ApiError.FieldError> erros = new ArrayList<>();
        if (pedidas.size() > MEDIDAS_MAXIMAS) {
            throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO", List.of(
                    new ApiError.FieldError("medidasCaseiras", "Use até " + MEDIDAS_MAXIMAS + " medidas caseiras.")));
        }
        Set<String> nomes = new HashSet<>();
        List<MedidaCaseira> limpas = new ArrayList<>();
        boolean temPadrao = false;
        for (int i = 0; i < pedidas.size(); i++) {
            MedidaCaseira m = pedidas.get(i);
            String campo = "medidasCaseiras[" + i + "]";
            String nome = m == null ? null : Buscas.opcional(m.nome());
            BigDecimal peso = m == null ? null : m.quantidade();
            String descricao = m == null ? null : Buscas.opcional(m.descricao());
            boolean padrao = m != null && Boolean.TRUE.equals(m.padrao());
            if (nome == null || nome.length() > NOME_DA_MEDIDA_MAXIMO) {
                erros.add(new ApiError.FieldError(campo + ".nome", "Nome da medida de 1 a " + NOME_DA_MEDIDA_MAXIMO + " caracteres."));
            } else if (!nomes.add(Buscas.semAcento(nome))) {
                erros.add(new ApiError.FieldError(campo + ".nome", "Medida repetida."));
            }
            if (peso == null || peso.signum() <= 0 || peso.compareTo(PESO_DA_MEDIDA_MAXIMO) > 0
                    || peso.stripTrailingZeros().scale() > 2) {
                erros.add(new ApiError.FieldError(campo + ".quantidade", "Peso da medida de 0,01 a 9.999,99, com até 2 casas."));
            }
            if (descricao != null && descricao.length() > DESCRICAO_DA_MEDIDA_MAXIMA) {
                erros.add(new ApiError.FieldError(campo + ".descricao", "Use até " + DESCRICAO_DA_MEDIDA_MAXIMA + " caracteres."));
            }
            if (padrao && temPadrao) {
                erros.add(new ApiError.FieldError(campo + ".padrao", "Escolha uma única medida padrão."));
            }
            temPadrao |= padrao;
            limpas.add(new MedidaCaseira(nome, peso, padrao ? true : null, descricao));
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO", erros);
        }
        return json.writeValueAsString(limpas);
    }

    private List<MedidaCaseira> medidasDe(String gravadas) {
        return gravadas == null || gravadas.isBlank() ? List.of() : json.readValue(gravadas, MEDIDAS);
    }

    private Alimento.Valores valores(AlimentoRequest r, Alimento.Tipo tipo, Alimento atual, boolean kcalDoCorpo) {
        String grupo = GrupoDoAlimento.normalizar(r.grupo());
        if (tipo == Alimento.Tipo.SUPLEMENTO) {
            return valoresDeSuplemento(r, grupo, atual);
        }
        exigirBaseDeAlimento(r);
        // C48/D15: o kcal do corpo é ignorado; é uma conta sobre os macros que o treinador escreveu (seed e criação na montagem usam o do corpo quando fornecido).
        // Macros não são obrigatórios: sem os três, a kcal fica a gravada (a da fonte) e nunca vira zero.
        // Seed sem kcal: recusa clara em vez de NPE/500 e sem inventar valor nem virar zero.
        if (kcalDoCorpo && r.kcal() == null) {
            throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO",
                    List.of(new ApiError.FieldError("kcal", "Informe as calorias do alimento.")));
        }
        BigDecimal kcal = kcalDoCorpo ? r.kcal()
                : kcalDoAlimento(r.proteina(), r.carboidrato(), r.gordura(), atual == null ? null : atual.getKcal());
        // Sem os três macros e sem kcal gravada, a kcal fica nula ("—"); só uma kcal informada passa pela faixa.
        if (kcal != null) exigirKcalNaFaixa(kcal);
        exigirFibraNaFaixa(r.fibra());
        var fatores = FatoresDeRendimento.completar(r.fatorCorrecao(), r.fatorCoccao(), r.nome(), grupo,
                kcal, r.baseQuantidade(), r.baseUnidade());
        exigirFatoresEGrupo(fatores.fatorCorrecao(), fatores.fatorCoccao(), grupo);
        return Alimento.Valores.deAlimento(r.nome().trim(), r.baseQuantidade(), r.baseUnidade(), kcal, r.proteina(),
                r.carboidrato(), r.gordura(), r.fibra(), r.gramasPorUnidade(), Buscas.opcional(r.fonte()),
                fatores.fatorCorrecao(), fatores.fatorCoccao(), grupo,
                // Marca: ausente mantém a gravada; em branco apaga.
                r.marca() == null && atual != null ? atual.getMarca() : Buscas.opcional(r.marca()));
    }

    /**
     * proteína × 4 + carboidrato × 4 + gordura × 9, em 2 casas (HALF_UP). Espelha {@code dominio/kcalDosMacros.ts}:
     * qualquer macro nulo dá nulo (ausente nunca vira zero). Macro negativo é recusado antes, pelo DTO. Visibilidade de
     * pacote só para o teste de paridade ({@code KcalDosMacrosParidadeTest}) usar a conta em vez de duplicá-la.
     */
    static BigDecimal kcalDosMacros(BigDecimal proteina, BigDecimal carboidrato, BigDecimal gordura) {
        if (proteina == null || carboidrato == null || gordura == null) return null;
        return proteina.multiply(KCAL_POR_G_DE_PROTEINA_E_CARBOIDRATO).add(carboidrato.multiply(KCAL_POR_G_DE_PROTEINA_E_CARBOIDRATO))
                .add(gordura.multiply(KCAL_POR_G_DE_GORDURA)).setScale(2, RoundingMode.HALF_UP);
    }

    /**
     * D15: os três macros preenchidos recalculam a kcal; com um, dois ou nenhum fica a {@code gravada} (a da fonte, no
     * Batel Grill; nula se não havia). Zero digitado é valor: 0/0/0 dá 0. Espelha {@code dominio/kcalDosMacros.ts}.
     */
    static BigDecimal kcalDoAlimento(BigDecimal proteina, BigDecimal carboidrato, BigDecimal gordura, BigDecimal gravada) {
        BigDecimal calculada = kcalDosMacros(proteina, carboidrato, gordura);
        return calculada != null ? calculada : gravada;
    }

    /**
     * Fibra opcional (nula fica nula, nunca zero): mesma faixa dos macros (0 a 99999, até 2 casas). Conferida aqui, e não
     * pelo DTO, para dar 422 {@code ALIMENTO_INVALIDO} no campo {@code fibra}, sem repetir o valor (decisão do plano
     * {@code fibra-do-alimento}). Não entra na conta da kcal.
     */
    private static void exigirFibraNaFaixa(BigDecimal fibra) {
        if (fibra != null && (fibra.signum() < 0 || fibra.compareTo(KCAL_MAXIMO) > 0
                || fibra.stripTrailingZeros().scale() > 2)) {
            throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO", List.of(
                    new ApiError.FieldError("fibra", "A fibra vai de 0 a 99.999, com até 2 casas decimais.")));
        }
    }

    /** O kcal derivado precisa caber no mesmo teto que o DTO dava ao kcal digitado (a coluna é {@code numeric(8,2)}). */
    private static void exigirKcalNaFaixa(BigDecimal kcal) {
        if (kcal.compareTo(KCAL_MAXIMO) > 0) {
            throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO", List.of(
                    new ApiError.FieldError("proteina", "As calorias calculadas passam de 99.999. Confira os macros.")));
        }
    }

    /**
     * Suplemento: não estima fator nem kcal. Base omitida vira 100 g só para a coluna, sem ser valor de rótulo.
     * Na edição, kcal e macros omitidos ficam os que já estavam: o formulário de suplemento não os envia.
     */
    private Alimento.Valores valoresDeSuplemento(AlimentoRequest r, String grupo, Alimento atual) {
        BigDecimal base = r.baseQuantidade() != null ? r.baseQuantidade()
                : atual != null ? atual.getBaseQuantidade() : BASE_DE_ARMAZENAMENTO;
        String unidade = r.baseUnidade() != null && !r.baseUnidade().isBlank() ? r.baseUnidade()
                : atual != null ? atual.getBaseUnidade() : "g";
        exigirFatoresEGrupo(r.fatorCorrecao(), r.fatorCoccao(), grupo);
        List<String> sabores = r.sabores() == null ? List.of() : List.copyOf(new LinkedHashSet<>(r.sabores().stream()
                .map(Buscas::opcional).filter(Objects::nonNull).toList()));
        String nome = r.nome().trim();
        return new Alimento.Valores(nome, base, unidade,
                primeiro(r.kcal(), atual == null ? null : atual.getKcal()),
                primeiro(r.proteina(), atual == null ? null : atual.getProteina()),
                primeiro(r.carboidrato(), atual == null ? null : atual.getCarboidrato()),
                primeiro(r.gordura(), atual == null ? null : atual.getGordura()),
                atual == null ? null : atual.getFibra(), // fibra no suplemento está fora do escopo: o corpo não a muda
                primeiro(r.gramasPorUnidade(), atual == null ? null : atual.getGramasPorUnidade()),
                primeiroTexto(Buscas.opcional(r.fonte()), atual == null ? null : atual.getFonte()),
                primeiro(r.fatorCorrecao(), atual == null ? null : atual.getFatorCorrecao()),
                primeiro(r.fatorCoccao(), atual == null ? null : atual.getFatorCoccao()),
                grupo, Buscas.opcional(r.marca()), LinksExternos.normalizar(r.link()),
                CupomDeSuplemento.normalizar(r.cupom(), "ALIMENTO_INVALIDO"), Buscas.opcional(r.porcao()),
                Buscas.opcional(r.porcoesPorEmbalagem()), json.writeValueAsString(sabores), Buscas.semAcento(nome));
    }

    private static BigDecimal primeiro(BigDecimal pedido, BigDecimal gravado) {
        return pedido != null ? pedido : gravado;
    }

    private static String primeiroTexto(String pedido, String gravado) {
        return pedido != null ? pedido : gravado;
    }

    private static void exigirBaseDeAlimento(AlimentoRequest r) {
        List<ApiError.FieldError> erros = new ArrayList<>();
        if (r.baseQuantidade() == null) erros.add(new ApiError.FieldError("baseQuantidade", "Informe a quantidade da base."));
        if (r.baseUnidade() == null || r.baseUnidade().isBlank()) {
            erros.add(new ApiError.FieldError("baseUnidade", "Informe a unidade da base."));
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO", erros);
        }
    }

    private static Alimento.Tipo tipoDoCorpo(String tipo) {
        if (tipo == null || tipo.isBlank() || "ALIMENTO".equals(tipo)) return Alimento.Tipo.ALIMENTO;
        if ("SUPLEMENTO".equals(tipo)) return Alimento.Tipo.SUPLEMENTO;
        throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO",
                List.of(new ApiError.FieldError("tipo", "Use ALIMENTO ou SUPLEMENTO.")));
    }

    private AlimentoResponse resposta(Alimento a) {
        List<String> sabores = a.getSabores() == null || a.getSabores().isBlank()
                ? List.of() : json.readValue(a.getSabores(), TEXTOS);
        return AlimentoResponse.de(a, sabores, medidasDe(a.getMedidasCaseiras()));
    }

    /**
     * Faixas iguais às do CHECK da V011 e às do formulário do app ({@code dominio/fatoresDoAlimento.ts}). Conferidas
     * aqui, e não por anotação no DTO, para responder 422 com o campo e a mensagem em português, como as outras
     * validações de conteúdo; mais de duas casas seriam arredondadas em silêncio pelo {@code numeric(5,2)}. Fator nulo
     * já foi trocado pela estimativa ({@link FatoresDeRendimento}). O grupo (já normalizado) passa pelo mesmo 422,
     * com o campo {@code grupo}, acima de {@value GrupoDoAlimento#MAXIMO} caracteres.
     */
    private static void exigirFatoresEGrupo(BigDecimal fatorCorrecao, BigDecimal fatorCoccao, String grupo) {
        List<ApiError.FieldError> erros = new ArrayList<>();
        fatorForaDaFaixa(fatorCorrecao, FC_MINIMO, FC_MAXIMO).ifPresent(m -> erros.add(
                new ApiError.FieldError("fatorCorrecao", "O fator de correção " + m)));
        fatorForaDaFaixa(fatorCoccao, FCC_MINIMO, FCC_MAXIMO).ifPresent(m -> erros.add(
                new ApiError.FieldError("fatorCoccao", "O fator de cocção " + m)));
        if (GrupoDoAlimento.longoDemais(grupo)) {
            erros.add(new ApiError.FieldError("grupo", "O grupo aceita no máximo " + GrupoDoAlimento.MAXIMO
                    + " caracteres."));
        }
        if (!erros.isEmpty()) {
            throw new ValidacaoException("Confira os dados do alimento.", "ALIMENTO_INVALIDO", erros);
        }
    }

    private static Optional<String> fatorForaDaFaixa(BigDecimal valor, BigDecimal minimo, BigDecimal maximo) {
        if (valor == null) {
            return Optional.empty();
        }
        if (valor.compareTo(minimo) < 0 || valor.compareTo(maximo) > 0) {
            return Optional.of("vai de " + minimo.toPlainString().replace('.', ',') + " a "
                    + maximo.toPlainString().replace('.', ',') + ".");
        }
        if (valor.stripTrailingZeros().scale() > 2) {
            return Optional.of("aceita no máximo duas casas decimais.");
        }
        return Optional.empty();
    }

    private Exercicio exercicioAtivo(UUID id) {
        return exercicios.findById(id).filter(Exercicio::isAtivo)
                .orElseThrow(() -> new NaoEncontradoException("Exercício não encontrado."));
    }

    private Alimento alimentoAtivo(UUID id) {
        return alimentos.findById(id).filter(Alimento::isAtivo)
                .orElseThrow(() -> new NaoEncontradoException("Alimento não encontrado."));
    }

    private void exigirNomeLivreExercicio(String nome, UUID exceto) {
        if (exercicios.existeNomeAtivo(nome.toLowerCase(Locale.ROOT), exceto)) {
            throw new ConflictException("Já existe um exercício com este nome.", "NOME_EM_USO");
        }
    }

    private void exigirNomeLivre(Alimento.Valores valores, Alimento.Tipo tipo, UUID exceto) {
        if (tipo == Alimento.Tipo.SUPLEMENTO) {
            if (alimentos.existeNomeBusca(valores.nomeBusca(), tipo, exceto)) {
                throw new ConflictException("Já existe um suplemento com este nome.", "NOME_EM_USO");
            }
            return;
        }
        if (alimentos.existeNomeAtivo(valores.nome().toLowerCase(Locale.ROOT), tipo, exceto)) {
            throw new ConflictException("Já existe um alimento com este nome.", "NOME_EM_USO");
        }
    }
}
