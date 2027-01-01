package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.alunos.FiltroDeProfissao;
import br.com.treinos.api.alunos.dto.AlunoDtos.Profissoes;
import br.com.treinos.api.equipe.MembrosDoFiltro;
import br.com.treinos.api.inscricoes.InscricaoDtos.Contagens;
import br.com.treinos.api.inscricoes.InscricaoDtos.PaginaInscricoes;
import br.com.treinos.api.web.FiltrosDeLista;
import br.com.treinos.api.web.Fuso;
import jakarta.persistence.EntityManager;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import jakarta.persistence.criteria.Root;
import jakarta.persistence.criteria.Subquery;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.EnumMap;
import java.util.EnumSet;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Stream;

/**
 * A fila de interessados vista pela equipe: a lista paginada e as contagens por situação, com os mesmos filtros
 * ({@link FiltrosDaFila}). Fica fora do {@link InscricaoService} (que cuida do atendimento e do envio público) para os
 * filtros mudarem sem mexer no resto. Só lê.
 */
@Service
public class FilaDeInscricoesService {

    private final InscricaoRepository inscricoes;
    private final InscricaoRetornoRepository retornos;
    private final DetalheDaInscricao detalhes;
    private final MembrosDoFiltro membros;
    private final ProfissaoDaInscricao profissoes;
    private final DestaquesDaInscricao destaques;
    private final PassosDoAluno passos;
    private final EntityManager em;

    /** Ordem da lista: {@code FILA} é a padrão. */
    enum OrdemDaFila { FILA, SEM_ATIVIDADE, ENTRADA, RETORNO }

    FilaDeInscricoesService(InscricaoRepository inscricoes, InscricaoRetornoRepository retornos,
                            DetalheDaInscricao detalhes, MembrosDoFiltro membros, ProfissaoDaInscricao profissoes,
                            DestaquesDaInscricao destaques, PassosDoAluno passos, EntityManager em) {
        this.profissoes = profissoes;
        this.destaques = destaques;
        this.passos = passos;
        this.em = em;
        this.inscricoes = inscricoes;
        this.retornos = retornos;
        this.detalhes = detalhes;
        this.membros = membros;
    }

    /**
     * Filtros da fila, crus como vieram da rota (lidos e conferidos por {@link FiltrosDaFila#ler}). {@code situacao}:
     * {@code ABERTAS} (padrão: nova, em contato, em negociação), {@code ENCERRADAS} (recusadas e desistentes),
     * {@code TODAS} ou uma situação. {@code meus} = as
     * inscrições com quem pede; {@code responsavel} = ids de membros e/ou {@code nenhum} (não junto de {@code meus});
     * {@code origem} = origens e/ou {@code NAO_INFORMADA}; {@code busca} = nome (sem acento), e-mail ou dígitos do WhatsApp
     * (4 ou mais); {@code de}/{@code ate} = entrada e {@code atividadeDe}/{@code atividadeAte} = última atividade (dias
     * de Brasília, cada ponta opcional); {@code semRetorno} e {@code esfriando} como em {@link FiltrosDaFila};
     * {@code ordem} = {@link OrdemDaFila}, só da lista; {@code profissao} como em {@link FiltroDeProfissao};
     * {@code destaque} como em {@link DestaquesDaInscricao#filtro}; {@code passoPendente} = só aceitas com algum primeiro
     * passo por fazer. As contagens usam todos menos a situação e a ordem.
     */
    public record Filtro(String situacao, UUID meus, List<String> responsavel, List<String> origem, String busca,
                         LocalDate de, LocalDate ate, LocalDate atividadeDe, LocalDate atividadeAte, UUID questionarioId,
                         boolean semRetorno, boolean esfriando, String ordem, List<String> profissao,
                         List<String> destaque, boolean passoPendente) {
        public Filtro(String situacao, UUID meus, List<String> responsavel, List<String> origem, String busca,
                      LocalDate de, LocalDate ate, LocalDate atividadeDe, LocalDate atividadeAte) {
            this(situacao, meus, responsavel, origem, busca, de, ate, atividadeDe, atividadeAte, null, false, false, null, null,
                    null, false);
        }

        /** Para as opções do filtro "Profissão": os outros filtros, sem o dela. */
        Filtro semProfissao() {
            return new Filtro(situacao, meus, responsavel, origem, busca, de, ate, atividadeDe, atividadeAte, questionarioId,
                    semRetorno, esfriando, ordem, null, destaque, passoPendente);
        }
    }

    /**
     * Em páginas de até 100. Sem {@code ordem}, mais novas primeiro (a reaberta conta como nova, pela data da reabertura);
     * valor desconhecido = 400 {@code FILTRO_INVALIDO}.
     */
    @Transactional(readOnly = true)
    public PaginaInscricoes listar(Filtro f, int pagina, int tamanho) {
        FiltrosDaFila filtros = ler(f);
        OrdemDaFila ordem = FiltrosDeLista.umEnum(OrdemDaFila.class, f.ordem(), "ordem");
        Specification<Inscricao> quais = filtros.especificacao(FiltrosDaFila.situacoes(f.situacao())).and(recorte(filtros, f));
        Sort sort = switch (ordem == null ? OrdemDaFila.FILA : ordem) {
            case FILA -> Sort.by(Sort.Order.desc("naFilaDesde"), Sort.Order.asc("id"));
            case SEM_ATIVIDADE -> Sort.by(Sort.Order.asc("ultimaAtividadeEm"), Sort.Order.asc("id"));
            case ENTRADA -> Sort.by(Sort.Order.desc("criadaEm"), Sort.Order.asc("id"));
            case RETORNO -> Sort.unsorted();
        };
        if (ordem == OrdemDaFila.RETORNO) quais = quais.and(FiltrosDaFila.peloProximoRetorno());
        Page<Inscricao> page = inscricoes.findAll(quais, PageRequest.of(Math.max(0, pagina), Math.clamp(tamanho, 1, 100), sort));
        return new PaginaInscricoes(detalhes.resumos(page.getContent()), page.getTotalElements());
    }

    /**
     * Quantas há em cada situação com os mesmos filtros (sem a situação) e os retornos pendentes das abertas: atrasados
     * (antes de hoje) e de hoje, de Brasília ({@code meus} = os retornos com quem pede). Com a trava "só os próprios alunos" os
     * retornos são sempre os de quem pede e o valor das propostas não sai; as contagens por situação são da fila compartilhada.
     */
    @Transactional(readOnly = true)
    public Contagens contar(Filtro f) {
        FiltrosDaFila filtros = ler(f);
        Map<SituacaoInscricao, Long> por = new EnumMap<>(SituacaoInscricao.class);
        // Uma contagem por situação (são seis): a Specification não agrupa, e a consulta continua filtrada pelo tenant.
        Specification<Inscricao> recorte = recorte(filtros, f);
        for (SituacaoInscricao s : SituacaoInscricao.values()) {
            por.put(s, inscricoes.count(filtros.especificacao(EnumSet.of(s)).and(recorte)));
        }
        long abertas = SituacaoInscricao.ABERTAS.stream().mapToLong(por::get).sum();
        long encerradas = SituacaoInscricao.ENCERRADAS_SEM_ALUNO.stream().mapToLong(por::get).sum();
        long todas = por.values().stream().mapToLong(Long::longValue).sum();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        UUID dosRetornos = AlunosDoEscopo.responsavelDoFiltro(f.meus());
        boolean travado = AlunosDoEscopo.ativo();
        long atrasados = retornos.contarPendentes(SituacaoInscricao.ABERTAS, dosRetornos, travado, LocalDate.of(1900, 1, 1),
                hoje.minusDays(1));
        long deHoje = retornos.contarPendentes(SituacaoInscricao.ABERTAS, dosRetornos, travado, hoje, hoje);
        return new Contagens(por, abertas, encerradas, todas, atrasados, deHoje,
                AlunosDoEscopo.ativo() ? null : valorDasPropostas(filtros, recorte));
    }

    /**
     * Opções do filtro "Profissão": as de quem passa nos outros filtros, na situação pedida (como na lista), com quantos
     * têm cada uma. O próprio filtro de profissão não entra, para dar para escolher mais de uma.
     */
    @Transactional(readOnly = true)
    public Profissoes profissoes(Filtro f) {
        FiltrosDaFila filtros = ler(f);
        List<ProfissaoDaInscricao.Linha> linhas = linhas(filtros
                .especificacao(FiltrosDaFila.situacoes(f.situacao())).and(recorte(filtros, f.semProfissao())));
        Map<UUID, String> achadas = profissoes.de(linhas);
        return FiltroDeProfissao.contar(linhas.stream().map(l -> achadas.get(l.id())).toList());
    }

    /**
     * A trava e, se pedidos, profissão, destaques e passo pendente: o que vale por cima dos filtros da fila. Os três saem de
     * fora da linha (respostas pela versão de cada uma, dados do aluno), então são resolvidos aqui e entram na consulta como
     * lista de ids.
     * shortcut: lê as respostas de quem passa nos outros filtros e manda os ids no {@code in} (teto de 65 mil parâmetros);
     * gravar a profissão numa coluna da inscrição se uma consultoria chegar perto disso.
     */
    private Specification<Inscricao> recorte(FiltrosDaFila filtros, Filtro f) {
        Specification<Inscricao> escopo = aceitasDoEscopo();
        FiltroDeProfissao pedido = FiltroDeProfissao.ler(f.profissao());
        Map<String, List<String>> destaque = destaques.filtro(f.destaque());
        if (!pedido.filtra() && destaque.isEmpty() && !f.passoPendente()) return escopo;
        List<ProfissaoDaInscricao.Linha> linhas = linhas(filtros.especificacao(null).and(escopo));
        Stream<ProfissaoDaInscricao.Linha> passam = linhas.stream();
        if (pedido.filtra()) {
            Map<UUID, String> achadas = profissoes.de(linhas);
            passam = passam.filter(l -> pedido.passa(achadas.get(l.id())));
        }
        if (!destaque.isEmpty()) {
            var respostas = destaques.de(linhas);
            passam = passam.filter(l -> DestaquesDaInscricao.passa(destaque, respostas.get(l.id())));
        }
        if (f.passoPendente()) {
            var dosAlunos = passos.de(linhas);
            passam = passam.filter(l -> {
                var p = l.aceita() ? dosAlunos.get(l.alunoId()) : null;
                return p != null && p.proximo() != null;
            });
        }
        List<UUID> ids = passam.map(ProfissaoDaInscricao.Linha::id).toList();
        return escopo.and((root, consulta, cb) -> ids.isEmpty() ? cb.disjunction() : root.get("id").in(ids));
    }

    private List<ProfissaoDaInscricao.Linha> linhas(Specification<Inscricao> quais) {
        var cb = em.getCriteriaBuilder();
        var consulta = cb.createTupleQuery();
        Root<Inscricao> root = consulta.from(Inscricao.class);
        consulta.multiselect(root.get("id"), root.get("alunoId"), root.get("situacao"), root.get("questionarioVersaoId"),
                        root.get("respostas"))
                .where(quais.toPredicate(root, consulta, cb));
        return em.createQuery(consulta).getResultList().stream().map(t -> new ProfissaoDaInscricao.Linha(
                t.get(0, UUID.class), t.get(1, UUID.class), t.get(2, SituacaoInscricao.class) == SituacaoInscricao.ACEITA,
                t.get(3, UUID.class), t.get(4, String.class))).toList();
    }

    /** Soma (centavos) das propostas com valor em cada situação, com os mesmos filtros; zero sem nenhuma. */
    private Map<SituacaoInscricao, Long> valorDasPropostas(FiltrosDaFila filtros, Specification<Inscricao> recorte) {
        var cb = em.getCriteriaBuilder();
        var consulta = cb.createTupleQuery();
        Root<Inscricao> root = consulta.from(Inscricao.class);
        consulta.multiselect(root.get("situacao"), cb.sum(root.<Long>get("propostaValorCentavos")))
                .where(filtros.especificacao(null).and(recorte).toPredicate(root, consulta, cb))
                .groupBy(root.get("situacao"));
        Map<SituacaoInscricao, Long> valor = new EnumMap<>(SituacaoInscricao.class);
        for (SituacaoInscricao s : SituacaoInscricao.values()) valor.put(s, 0L);
        for (var linha : em.createQuery(consulta).getResultList()) {
            Long soma = linha.get(1, Long.class);
            if (soma != null) valor.put(linha.get(0, SituacaoInscricao.class), soma);
        }
        return valor;
    }

    /**
     * Trava "só os próprios alunos" ({@link AlunosDoEscopo}): a inscrição aceita é o aluno, então a de aluno de outro responsável sai
     * da fila e das contagens; as não aceitas seguem para quem atende. Sem a trava, não restringe nada.
     */
    static Specification<Inscricao> aceitasDoEscopo() {
        UUID travado = AlunosDoEscopo.responsavelTravado();
        return (root, consulta, cb) -> {
            if (travado == null) return null;
            Subquery<UUID> proprios = consulta.subquery(UUID.class);
            Root<Aluno> aluno = proprios.from(Aluno.class);
            proprios.select(aluno.get("id")).where(cb.equal(aluno.get("responsavelId"), travado));
            return cb.or(cb.notEqual(root.get("situacao"), SituacaoInscricao.ACEITA), root.get("alunoId").in(proprios));
        };
    }

    /** Lê o filtro e confere os responsáveis escolhidos (membros desta consultoria, senão 404). */
    private FiltrosDaFila ler(Filtro f) {
        FiltrosDaFila filtros = FiltrosDaFila.ler(f.meus(), f.responsavel(), f.origem(), f.busca(), f.de(), f.ate(),
                f.atividadeDe(), f.atividadeAte(), f.questionarioId()).comAcompanhamento(f.semRetorno(), f.esfriando());
        if (f.meus() == null) membros.exigir(filtros.responsaveis());
        return filtros;
    }
}
