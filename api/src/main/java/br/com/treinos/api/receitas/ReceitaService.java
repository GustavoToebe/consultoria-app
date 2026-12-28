package br.com.treinos.api.receitas;

import br.com.treinos.api.biblioteca.BibliotecaService;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.tenant.TenantContext;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ValidadorTreino;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.VideoUrls;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

@Service
public class ReceitaService {

    public record ReceitaRequest(
            @NotNull Receita.Tipo tipo,
            @NotBlank @Size(max = 120) String nome,
            @Size(max = 300) String descricao,
            @NotNull JsonNode conteudo, UUID pastaId, Long versao) {
        public ReceitaRequest(Receita.Tipo tipo, String nome, String descricao, JsonNode conteudo) {
            this(tipo, nome, descricao, conteudo, null, null);
        }
    }

    public record ReceitaResponse(UUID id, String tipo, String origem, String nome, String descricao, JsonNode conteudo, int ordem, UUID pastaId, Long versao) {
    }

    private final ReceitaRepository receitas;
    private final JsonMapper json;
    private final Validator validator;
    private final PastaModeloRepository pastas;
    private final VideoUrls videoUrls;
    private final ConsultoriaRepository consultorias;

    private final br.com.treinos.api.conta.PlanoDaConsultoria plano;
    private final BibliotecaService biblioteca;
    private final DietasPadraoService dietas;
    private final SemanasPadraoService semanas;

    public ReceitaService(ReceitaRepository receitas, JsonMapper json, Validator validator, PastaModeloRepository pastas,
                          VideoUrls videoUrls, ConsultoriaRepository consultorias,
                          br.com.treinos.api.conta.PlanoDaConsultoria plano, BibliotecaService biblioteca,
                          DietasPadraoService dietas, SemanasPadraoService semanas) {
        this.plano = plano;
        this.biblioteca = biblioteca;
        this.dietas = dietas;
        this.semanas = semanas;
        this.receitas = receitas;
        this.json = json;
        this.validator = validator;
        this.pastas = pastas;
        this.videoUrls = videoUrls;
        this.consultorias = consultorias;
    }

    @Transactional(readOnly = true)
    public List<ReceitaResponse> listar(Receita.Tipo tipo) {
        List<Receita> lista = tipo == null ? receitas.findAllByOrderByTipoAscOrdemAscNomeAsc()
                : receitas.findByTipoOrderByOrdemAscNomeAsc(tipo);
        return lista.stream().map(this::resposta).toList();
    }

    @Transactional
    public ReceitaResponse criar(ReceitaRequest r) {
        return criar(r, true);
    }

    private ReceitaResponse criar(ReceitaRequest r, boolean conteudoNovo) {
        exigirPlano(r.tipo());
        String conteudo = conteudoValidado(r.tipo(), r.conteudo(), conteudoNovo);
        Receita receita = new Receita(Receita.Origem.CONSULTORIA, r.tipo(), r.nome().trim(), Buscas.opcional(r.descricao()), conteudo,
                receitas.maiorOrdem(r.tipo()) + 1);
        receita.definirPasta(exigirPasta(r.pastaId()));
        return resposta(receitas.saveAndFlush(receita));
    }

    @Transactional
    public ReceitaResponse alterar(UUID id, ReceitaRequest r) {
        Receita receita = buscar(id);
        exigirPlano(receita.getTipo());
        exigirVersao(receita, r.versao());
        if (receita.getTipo() != r.tipo()) {
            throw new BadRequestException("O tipo da receita não pode mudar.");
        }
        boolean conteudoNovo = !json.readTree(receita.getConteudo()).equals(r.conteudo());
        receita.alterar(r.nome().trim(), Buscas.opcional(r.descricao()), conteudoValidado(r.tipo(), r.conteudo(), conteudoNovo));
        receita.definirPasta(exigirPasta(r.pastaId()));
        return resposta(receitas.saveAndFlush(receita));
    }

    /** Modelo de mobilidade só se o plano inclui a funcionalidade; ler e excluir nunca são barrados. */
    private void exigirPlano(Receita.Tipo tipo) {
        if (tipo == Receita.Tipo.MOBILIDADE) {
            plano.exigirFuncionalidade(br.com.treinos.api.conta.RecursosDoApp.FUNCIONALIDADE_MOBILIDADE);
        }
    }

    @Transactional
    public void excluir(UUID id) {
        receitas.delete(buscar(id));
    }

    /**
     * Receitas padrão da consultoria no {@code TenantContext}: cria só as que faltam (mesmo tipo e nome), inclusive as
     * 11 dietas, então pode ser chamada de novo sem duplicar. Roda no cadastro do treinador, no provisionamento pela Central e no primeiro acesso do
     * administrador, que corrige um provisionamento que falhou no meio. Trava a consultoria antes de ler (o mesmo lock da
     * equipe), porque {@code receita} não tem índice único: duas chamadas juntas, como um duplo envio do convite, leriam
     * a lista vazia e criariam tudo duas vezes.
     */
    @Transactional
    public void garantirPadrao() {
        Exigir.existe(consultorias.travar(TenantContext.get()), () -> new NaoEncontradoException("Consultoria não encontrada."));
        Set<String> existentes = new HashSet<>();
        for (Receita r : receitas.findAll()) {
            existentes.add(r.getTipo() + "/" + r.getNome());
        }
        int ordem = 0;
        for (ReceitasPadrao.Padrao p : ReceitasPadrao.todas()) {
            ordem++;
            if (existentes.add(p.tipo() + "/" + p.nome())) {
                receitas.save(new Receita(Receita.Origem.PADRAO, p.tipo(), p.nome(), p.descricao(), json.writeValueAsString(p.conteudo()), ordem));
            }
        }
        biblioteca.garantirSuplementosPadrao();
        biblioteca.garantirCardiosPadrao();
        dietas.garantir();
        semanas.garantir();
    }

    /**
     * Metodologia que todo plano de treino recebe ao ser gravado sem uma: a primeira receita {@code METODOLOGIA} da
     * consultoria, na mesma ordem da listagem de modelos. Sem nenhuma, o plano fica sem metodologia e quem lê usa
     * {@link ConfiguracaoConsultoria#padrao()}.
     */
    @Transactional(readOnly = true)
    public Optional<ConteudoTreino.Metodologia> metodologiaPadrao() {
        return receitas.findByTipoOrderByOrdemAscNomeAsc(Receita.Tipo.METODOLOGIA).stream().findFirst()
                .map(r -> new ConteudoTreino.Metodologia(r.getId(), r.getNome(),
                        json.readValue(r.getConteudo(), ConfiguracaoConsultoria.class)));
    }

    /** Conteúdo de uma receita de plano, já com uids novos (aplicar não reaproveita uid). */
    @Transactional(readOnly = true)
    public ConteudoTreino conteudoTreino(UUID id) {
        Receita receita = buscar(id);
        if (receita.getTipo() != Receita.Tipo.PLANO_TREINO && receita.getTipo() != Receita.Tipo.SESSAO_TREINO)
            throw new BadRequestException("Escolha um modelo de semana ou treino.");
        return paraCopiar(json.readValue(receita.getConteudo(), ConteudoTreino.class));
    }

    /**
     * Cópia de um treino (modelo aplicado, plano copiado ou replicado): uids novos e aquecimento sem descanso, técnica nem
     * esforço, para o que foi gravado antes dessa regra não nascer sem poder publicar.
     */
    @Transactional(readOnly = true)
    public ConteudoTreino paraCopiar(ConteudoTreino conteudo) {
        return conteudo.comUidsNovos().semCamposDoAquecimento(conteudo.metodologia() == null ? configuracaoPadrao() : null);
    }

    /** As regras da consultoria para o conteúdo que não traz metodologia: a primeira dela ou, sem nenhuma, a de fábrica. */
    private ConfiguracaoConsultoria configuracaoPadrao() {
        return metodologiaPadrao().map(ConteudoTreino.Metodologia::configuracao).orElseGet(ConfiguracaoConsultoria::padrao);
    }

    @Transactional(readOnly = true)
    public ConteudoDieta conteudoDieta(UUID id) {
        Receita receita = buscar(id);
        if (receita.getTipo() != Receita.Tipo.PLANO_DIETA && receita.getTipo() != Receita.Tipo.REFEICAO)
            throw new BadRequestException("Escolha um modelo de dieta ou refeição.");
        return json.readValue(receita.getConteudo(), ConteudoDieta.class).semErgogenicos().comUidsNovos();
    }

    @Transactional(readOnly = true)
    public ConteudoMobilidade conteudoMobilidade(UUID id) {
        Receita receita = buscar(id);
        if (receita.getTipo() != Receita.Tipo.MOBILIDADE)
            throw new BadRequestException("Escolha um modelo de mobilidade.");
        return json.readValue(receita.getConteudo(), ConteudoMobilidade.class).comUidsNovos();
    }

    /** "Salvar como receita" a partir do rascunho de um plano. */
    @Transactional
    public ReceitaResponse salvarConteudo(Receita.Tipo tipo, String nome, String descricao, Object conteudo) {
        return criar(new ReceitaRequest(tipo, nome, descricao, json.valueToTree(conteudo)));
    }

    /**
     * @param conteudoNovo {@code false} ao renomear, trocar de coleção ou duplicar (o conteúdo já estava gravado): modelo de
     *                     séries de antes da regra do aquecimento continua podendo ser organizado
     */
    private String conteudoValidado(Receita.Tipo tipo, JsonNode conteudo, boolean conteudoNovo) {
        Class<?> classe = switch (tipo) {
            case SERIES -> ReceitaSeries.class;
            case PLANO_TREINO -> ConteudoTreino.class;
            case PLANO_DIETA, REFEICAO -> ConteudoDieta.class;
            case SESSAO_TREINO -> ConteudoTreino.class;
            case METODOLOGIA -> ConfiguracaoConsultoria.class;
            case PASTA_PLANO -> ConteudoPastaModelo.class;
            case MOBILIDADE -> ConteudoMobilidade.class;
        };
        Object valor;
        try {
            valor = json.treeToValue(conteudo, classe);
        } catch (JacksonException e) {
            throw new BadRequestException("O conteúdo não corresponde ao tipo da receita.");
        }
        if (valor == null) {
            throw new BadRequestException("A receita precisa de conteúdo.");
        }
        Set<ConstraintViolation<Object>> violacoes = validator.validate(valor);
        if (!violacoes.isEmpty()) {
            throw new BadRequestException("Conteúdo da receita inválido: " + violacoes.iterator().next().getPropertyPath()
                    + " " + violacoes.iterator().next().getMessage());
        }
        if (valor instanceof ConfiguracaoConsultoria c) ConfiguracaoConsultoria.validarComoMetodologia(c);
        if (valor instanceof ReceitaSeries s) {
            validarSeries(s);
            if (conteudoNovo) exigirAquecimentoCerto(s);
        }
        if (valor instanceof ConteudoTreino t) {
            validarMetodologia(t);
            // Uma sessão na raiz e nada em semanas (nem lista vazia): "dia de treino" não se separa por semanas.
            if (tipo == Receita.Tipo.SESSAO_TREINO && (t.sessoesOuVazio().size() != 1 || t.semanas() != null))
                throw new BadRequestException("Modelo de treino precisa de uma sessão.");
        }
        // Modelo nunca leva medicação e ergogênicos (dado pessoal de aluno): sai antes de gravar.
        if (valor instanceof ConteudoDieta d) valor = d.semErgogenicos();
        if (tipo == Receita.Tipo.REFEICAO && (((ConteudoDieta) valor).refeicoes().size() != 1
                || !((ConteudoDieta) valor).variacoes().isEmpty()))
            throw new BadRequestException("Modelo de refeição precisa de uma refeição, sem variações.");
        if (valor instanceof ConteudoPastaModelo pasta) {
            List<ConteudoPastaModelo.Plano> planos = new java.util.ArrayList<>();
            for (ConteudoPastaModelo.Plano p : pasta.planos()) {
                if (p.tipos() != 1)
                    throw new BadRequestException("Cada plano da pasta precisa ser treino, dieta ou mobilidade.");
                if (p.treino() != null) validarMetodologia(p.treino());
                planos.add(new ConteudoPastaModelo.Plano(p.titulo(), p.treino(),
                        p.dieta() == null ? null : p.dieta().semErgogenicos(),
                        p.mobilidade() == null ? null : exigirMobilidadeCompleta(p.mobilidade())));
            }
            valor = new ConteudoPastaModelo(planos);
        }
        if (valor instanceof ConteudoMobilidade m) {
            valor = exigirMobilidadeCompleta(m);
        }
        return json.writeValueAsString(valor);
    }

    /** Modelo é gravado completo (o rascunho do plano é que aceita conteúdo em construção); vídeo sai normalizado. */
    private ConteudoMobilidade exigirMobilidadeCompleta(ConteudoMobilidade m) {
        if (m.secoes().isEmpty()) throw new BadRequestException("O modelo de mobilidade precisa de uma seção.");
        if (m.secoes().stream().flatMap(sec -> sec.itens().stream())
                .anyMatch(i -> i.nome() == null || i.nome().isBlank()))
            throw new BadRequestException("Todo item de mobilidade precisa de nome.");
        return m.comVideos(videoUrls::normalizar);
    }

    /**
     * Modelo de séries: cada série passa pelas regras da série sozinha (tipo, repetições, carga, esforço, técnica). A
     * série com {@code cardio} é de exercício de cardio; as regras que dependem do exercício (mesma carga, referência do
     * back off) ficam para o plano.
     */
    private static void validarSeries(ReceitaSeries s) {
        for (ConteudoTreino.Serie x : s.series()) {
            Map<String, String> problemas = ValidadorTreino.problemasDaSerie(x, x.cardio() != null);
            if (!problemas.isEmpty()) {
                throw new BadRequestException("Série do modelo inválida: " + problemas.values().iterator().next());
            }
        }
    }

    /** O modelo de séries não leva metodologia: o papel do tipo é o da metodologia da consultoria. */
    private void exigirAquecimentoCerto(ReceitaSeries s) {
        ConfiguracaoConsultoria config = configuracaoPadrao();
        s.series().stream().flatMap(x -> x.problemasDoAquecimento(config).values().stream()).findFirst().ifPresent(m -> {
            throw new BadRequestException("Série do modelo inválida: " + m);
        });
    }

    public static void validarMetodologia(ConteudoTreino t) {
        if (t.metodologia() != null) ConfiguracaoConsultoria.validar(t.metodologia().configuracao());
    }

    @Transactional(readOnly = true)
    public ReceitaResponse detalhe(UUID id) { return resposta(buscar(id)); }

    /** {@code descricao}: nula ou ausente mantém a gravada (o autosave do editor pode não mandá-la); em branco apaga. */
    public record ConteudoRequest(@NotBlank @Size(max = 120) String nome,
                                  @NotNull JsonNode conteudo, @NotNull Long versao, @Size(max = 300) String descricao) { }

    @Transactional
    public ReceitaResponse salvarConteudo(UUID id, ConteudoRequest r) {
        Receita atual = buscar(id);
        return alterar(id, new ReceitaRequest(atual.getTipo(), r.nome(), r.descricao() == null ? atual.getDescricao() : r.descricao(),
                r.conteudo(), atual.getPastaId(), r.versao()));
    }

    @Transactional
    public ReceitaResponse duplicar(UUID id) {
        Receita r = buscar(id);
        String nome = r.getNome().substring(0, Math.min(110, r.getNome().length())) + " (cópia)";
        return criar(new ReceitaRequest(r.getTipo(), nome, r.getDescricao(), json.readTree(r.getConteudo()), r.getPastaId(), null), false);
    }

    private UUID exigirPasta(UUID id) {
        if (id != null && pastas.findById(id).isEmpty()) throw new NaoEncontradoException("Pasta não encontrada.");
        return id;
    }

    private static void exigirVersao(Receita r, Long versao) {
        if (versao != null && !versao.equals(r.getVersao()))
            throw new ConflictException("O modelo mudou em outra aba. Recarregue antes de salvar.", "CONFLITO_EDICAO");
    }

    private Receita buscar(UUID id) {
        return receitas.findById(id).orElseThrow(() -> new NaoEncontradoException("Receita não encontrada."));
    }

    private ReceitaResponse resposta(Receita r) {
        return new ReceitaResponse(r.getId(), r.getTipo().name(), r.getOrigem().name(), r.getNome(), r.getDescricao(),
                json.readTree(r.getConteudo()), r.getOrdem(), r.getPastaId(), r.getVersao());
    }
}
