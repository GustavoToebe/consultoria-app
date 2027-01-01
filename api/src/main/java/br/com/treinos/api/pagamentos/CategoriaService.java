package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.CategoriaRequest;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.CategoriaResponse;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.UsoDasCategorias;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

import static br.com.treinos.api.pagamentos.GrupoDeCategoria.DESPESA;
import static br.com.treinos.api.pagamentos.GrupoDeCategoria.RECEITA;
import static br.com.treinos.api.pagamentos.GrupoDeCategoria.RETIRADA;

/**
 * As categorias da consultoria. As prontas nascem na primeira vez que alguém precisa delas (vale para consultoria antiga e
 * nova), reconhecidas pelo código: renomear ou arquivar não as recria. Nome igual, sem caixa nem acento, não se repete no
 * mesmo grupo. Toda criação trava a consultoria antes de conferir.
 */
@Service
public class CategoriaService {

    record Pronta(String codigo, String nome, GrupoDeCategoria grupo) {
    }

    /** Na ordem em que aparecem na tela. */
    static final List<Pronta> PRONTAS = List.of(
            new Pronta("CONSULTORIA", "Consultoria", RECEITA), new Pronta("AVULSOS", "Avulsos", RECEITA),
            new Pronta("OUTRAS_RECEITAS", "Outras receitas", RECEITA),
            new Pronta("EQUIPE", "Equipe", DESPESA), new Pronta("MARKETING", "Marketing", DESPESA),
            new Pronta("FERRAMENTAS", "Ferramentas", DESPESA), new Pronta("ALUGUEL", "Aluguel", DESPESA),
            new Pronta("TAXAS", "Taxas", DESPESA), new Pronta("IMPOSTOS", "Impostos", DESPESA),
            new Pronta("OUTRAS_DESPESAS", "Outras despesas", DESPESA),
            new Pronta("RETIRADA", "Retirada", RETIRADA));

    private final CategoriaFinanceiraRepository categorias;
    private final ConsultoriaRepository consultorias;
    private final Auditoria auditoria;
    private final ExtratoConsulta extrato;

    CategoriaService(CategoriaFinanceiraRepository categorias, ConsultoriaRepository consultorias, Auditoria auditoria,
                     ExtratoConsulta extrato) {
        this.extrato = extrato;
        this.categorias = categorias;
        this.consultorias = consultorias;
        this.auditoria = auditoria;
    }

    /** Todas, arquivadas inclusive: por grupo, as prontas na ordem delas e depois as criadas, por nome. */
    @Transactional
    public List<CategoriaResponse> listar() {
        garantirProntas();
        Set<UUID> usadas = new HashSet<>(categorias.usadas());
        List<String> ordem = PRONTAS.stream().map(Pronta::codigo).toList();
        return categorias.findAllByOrderByNomeAscIdAsc().stream()
                .sorted(Comparator.comparing(CategoriaFinanceira::getGrupo)
                        .thenComparingInt(c -> c.getCodigo() == null ? ordem.size() : ordem.indexOf(c.getCodigo())))
                .map(c -> resposta(c, usadas.contains(c.getId())))
                .toList();
    }

    /** O mês corrente até hoje, pelo recorte do extrato. As prontas nascem antes: é por elas que a cobrança se classifica. */
    @Transactional
    public UsoDasCategorias uso() {
        garantirProntas();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate inicio = hoje.withDayOfMonth(1);
        var historico = new ExtratoConsulta.Filtro(ExtratoService.PRIMEIRO_DIA, hoje, null, false, null, null, null);
        return new UsoDasCategorias(inicio, hoje, extrato.porCategoria(TenantContext.get(), historico, inicio));
    }

    @Transactional
    public CategoriaResponse criar(CategoriaRequest r) {
        garantirProntas();
        travar();
        String nome = limpo(r.nome());
        exigirNomeLivre(r.grupo(), nome, null);
        CategoriaFinanceira nova = categorias.saveAndFlush(new CategoriaFinanceira(null, nome, r.grupo()));
        auditoria.registrarEvento("CATEGORIA_FINANCEIRA_CRIADA", "CATEGORIA_FINANCEIRA", nova.getId(),
                "Criou uma categoria do financeiro.");
        return resposta(nova, false);
    }

    @Transactional
    public CategoriaResponse alterar(UUID id, CategoriaRequest r) {
        travar();
        CategoriaFinanceira c = buscar(id);
        if (r.versao() == null || !r.versao().equals(c.getVersao())) {
            throw new ConflictException("Outra pessoa ou aba alterou esta categoria. Recarregue para ver a versão atual.",
                    "CONFLITO_EDICAO");
        }
        boolean usada = categorias.usadas().contains(id);
        if (r.grupo() != c.getGrupo()) {
            if (usada || c.getCodigo() != null) {
                throw new ConflictException("O grupo de uma categoria pronta ou já usada não muda. Crie outra.",
                        "CATEGORIA_EM_USO");
            }
        }
        String nome = limpo(r.nome());
        exigirNomeLivre(r.grupo(), nome, id);
        boolean renomeou = !nome.equals(c.getNome());
        c.renomear(nome);
        c.mudarGrupo(r.grupo());
        categorias.saveAndFlush(c);
        auditoria.registrarEvento("CATEGORIA_FINANCEIRA_ALTERADA", "CATEGORIA_FINANCEIRA", id,
                "Editou uma categoria do financeiro.");
        CategoriaResponse resposta = resposta(c, usada);
        if (renomeou) {
            // O nome é copiado no lançamento e na série (lista, filtro e CSV o leem de lá).
            categorias.renomearNosLancamentos(TenantContext.get(), id, nome);
            categorias.renomearNasSeries(TenantContext.get(), id, nome);
        }
        return resposta;
    }

    @Transactional
    public CategoriaResponse arquivar(UUID id, boolean arquivar) {
        CategoriaFinanceira c = buscar(id);
        if (c.arquivada() != arquivar) {
            c.arquivar(arquivar);
            categorias.saveAndFlush(c);
            auditoria.registrarEvento("CATEGORIA_FINANCEIRA_ALTERADA", "CATEGORIA_FINANCEIRA", id,
                    arquivar ? "Arquivou uma categoria do financeiro." : "Desarquivou uma categoria do financeiro.");
        }
        return resposta(c, categorias.usadas().contains(id));
    }

    /** A categoria escolhida num lançamento; a arquivada só passa se já era a dele ({@code atual}). */
    @Transactional(propagation = Propagation.MANDATORY)
    CategoriaFinanceira paraLancamento(UUID id, TipoDeLancamento tipo, UUID atual) {
        CategoriaFinanceira c = buscar(id);
        if (!gruposDe(tipo).contains(c.getGrupo())) {
            throw new ValidacaoException("Confira os dados do lançamento.", "LANCAMENTO_INVALIDO", List.of(
                    new ApiError.FieldError("categoriaId", "Essa categoria não serve para este tipo de lançamento.")));
        }
        if (c.arquivada() && !id.equals(atual)) {
            throw arquivada();
        }
        return c;
    }

    static ConflictException arquivada() {
        return new ConflictException("Esta categoria está arquivada. Escolha outra.", "CATEGORIA_ARQUIVADA");
    }

    /**
     * Pelo nome digitado (sem caixa nem acento): a cadastrada que serve para o tipo (a ativa primeiro) ou, sem nenhuma, uma
     * nova. Pode devolver arquivada: a conversão do legado a usa; quem atende a tela recusa.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    CategoriaFinanceira porNome(String digitado, TipoDeLancamento tipo) {
        garantirProntas();
        travar();
        String nome = limpo(digitado);
        String chave = Buscas.semAcento(nome);
        List<CategoriaFinanceira> ja = gruposDe(tipo).stream()
                .flatMap(grupo -> categorias.findByGrupoAndChave(grupo, chave).stream()).toList();
        return ja.stream().filter(c -> !c.arquivada()).findFirst().or(() -> ja.stream().findFirst())
                .orElseGet(() -> categorias.saveAndFlush(new CategoriaFinanceira(null, nome, gruposDe(tipo).getFirst())));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    void garantirProntas() {
        if (categorias.findAll().stream().filter(c -> c.getCodigo() != null).count() >= PRONTAS.size()) {
            return;
        }
        travar();
        Set<String> ja = new HashSet<>();
        categorias.findAll().forEach(c -> ja.add(c.getCodigo()));
        for (Pronta p : PRONTAS) {
            if (!ja.contains(p.codigo())
                    && categorias.findByGrupoAndChave(p.grupo(), Buscas.semAcento(p.nome())).isEmpty()) {
                categorias.save(new CategoriaFinanceira(p.codigo(), p.nome(), p.grupo()));
            }
        }
        categorias.flush();
    }

    static List<GrupoDeCategoria> gruposDe(TipoDeLancamento tipo) {
        return tipo == TipoDeLancamento.ENTRADA ? List.of(RECEITA) : List.of(DESPESA, RETIRADA);
    }

    private static String limpo(String nome) {
        return nome.strip().replaceAll("\\s+", " ");
    }

    private void exigirNomeLivre(GrupoDeCategoria grupo, String nome, UUID proprio) {
        categorias.findByGrupoAndChave(grupo, Buscas.semAcento(nome))
                .filter(outra -> !outra.getId().equals(proprio))
                .ifPresent(outra -> {
                    throw new ConflictException("Já existe uma categoria com esse nome neste grupo.", "CATEGORIA_REPETIDA");
                });
    }

    private void travar() {
        consultorias.travar(TenantContext.get());
    }

    private CategoriaFinanceira buscar(UUID id) {
        return categorias.findById(id).orElseThrow(() -> new NaoEncontradoException("Categoria não encontrada."));
    }

    private static CategoriaResponse resposta(CategoriaFinanceira c, boolean usada) {
        return new CategoriaResponse(c.getId(), c.getNome(), c.getGrupo(), c.getCodigo(), c.arquivada(), usada, c.getVersao());
    }
}
