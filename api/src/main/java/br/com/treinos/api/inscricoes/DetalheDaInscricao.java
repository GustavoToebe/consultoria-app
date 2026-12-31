package br.com.treinos.api.inscricoes;

import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.inscricoes.Crm.MotivoEncerramento;
import br.com.treinos.api.inscricoes.InscricaoDtos.Duplicidade;
import br.com.treinos.api.inscricoes.InscricaoDtos.Evento;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoDetalhe;
import br.com.treinos.api.inscricoes.InscricaoDtos.InscricaoResumo;
import br.com.treinos.api.inscricoes.InscricaoDtos.Nota;
import br.com.treinos.api.inscricoes.InscricaoDtos.ProximoRetorno;
import br.com.treinos.api.inscricoes.InscricaoDtos.Proposta;
import br.com.treinos.api.inscricoes.InscricaoDtos.Relacionada;
import br.com.treinos.api.inscricoes.InscricaoDtos.Retorno;
import br.com.treinos.api.inscricoes.InscricaoDtos.RespostasDaInscricao;
import br.com.treinos.api.pagamentos.LinkPreAceiteService;
import br.com.treinos.api.questionarios.QuestionarioResolver;
import br.com.treinos.api.web.Fuso;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;

/**
 * Monta o detalhe e os resumos da fila (chamado dentro da transação de quem lê ou altera). Sempre poucas consultas por
 * página, nunca uma por linha. Objetivo e observação da inscrição aceita seguem as regras do aluno (só com
 * {@code ALUNO_SENSIVEL_LER}); o id do aluno só sai para quem vê alunos. Com a trava "só os próprios alunos", a data e o
 * texto do retorno só saem para o dono dele ({@link #retornoVisivel}).
 */
@Component
class DetalheDaInscricao {

    /** O detalhe leva até tantos eventos e retornos (os mais recentes). */
    static final int EVENTOS = 300;
    static final int RETORNOS = 100;
    /** O que a equipe sem {@code ALUNO_LER} vê no lugar do nome de quem indicou. */
    static final String UM_ALUNO = "Um aluno";
    /** Eventos que levam a data e o texto do retorno. */
    private static final Set<Crm.TipoEvento> DE_RETORNO = EnumSet.of(Crm.TipoEvento.RETORNO_MARCADO,
            Crm.TipoEvento.RETORNO_ALTERADO, Crm.TipoEvento.RETORNO_CONCLUIDO);

    private final InscricaoRepository inscricoes;
    private final InscricaoNotaRepository notas;
    private final InscricaoEventoRepository eventos;
    private final InscricaoRetornoRepository retornos;
    private final ResponsaveisDaInscricao responsaveis;
    private final QuestionarioResolver questionarios;
    private final PlanosDaInscricao planosComerciais;
    private final JsonMapper json;
    private final br.com.treinos.api.alunos.AlunosDoEscopo escopo;
    private final LinkPreAceiteService links;
    private final OfertaDeInscricaoService ofertas;
    private final ProfissaoDaInscricao profissoes;
    private final InscricaoContatoRepository contatos;
    private final DestaquesDaInscricao destaques;
    private final PassosDoAluno passos;

    DetalheDaInscricao(InscricaoRepository inscricoes, InscricaoNotaRepository notas, InscricaoEventoRepository eventos,
                       InscricaoRetornoRepository retornos, ResponsaveisDaInscricao responsaveis,
                       QuestionarioResolver questionarios, PlanosDaInscricao planosComerciais, JsonMapper json,
                       br.com.treinos.api.alunos.AlunosDoEscopo escopo, LinkPreAceiteService links,
                       OfertaDeInscricaoService ofertas, ProfissaoDaInscricao profissoes,
                       InscricaoContatoRepository contatos, DestaquesDaInscricao destaques, PassosDoAluno passos) {
        this.contatos = contatos;
        this.destaques = destaques;
        this.passos = passos;
        this.ofertas = ofertas;
        this.profissoes = profissoes;
        this.links = links;
        this.escopo = escopo;
        this.questionarios = questionarios;
        this.planosComerciais = planosComerciais;
        this.json = json;
        this.inscricoes = inscricoes;
        this.notas = notas;
        this.eventos = eventos;
        this.retornos = retornos;
        this.responsaveis = responsaveis;
    }

    InscricaoDetalhe detalhe(Inscricao i) {
        List<InscricaoNota> listaNotas = notas.findByInscricaoIdOrderByCriadaEmAsc(i.getId());
        List<InscricaoEvento> listaEventos = eventos.findByInscricaoIdOrderByCriadoEmDesc(i.getId(), PageRequest.of(0, EVENTOS));
        List<InscricaoRetorno> listaRetornos = retornos.daInscricao(i.getId(), PageRequest.of(0, RETORNOS)).stream()
                .filter(r -> retornoVisivel(r, i)).toList();
        List<UUID> pessoas = new ArrayList<>(List.of(Objects.requireNonNullElse(i.getResponsavelId(), ZERO),
                Objects.requireNonNullElse(i.getPagamentoConfirmadoPor(), ZERO),
                Objects.requireNonNullElse(i.getEncerradaPor(), ZERO),
                Objects.requireNonNullElse(i.getPropostaAtualizadaPor(), ZERO),
                Objects.requireNonNullElse(i.getCriadaPor(), ZERO)));
        listaNotas.forEach(n -> pessoas.add(n.getAutorId()));
        listaEventos.forEach(e -> pessoas.add(e.getAutorId()));
        List<InscricaoContato> listaContatos = contatos.findByInscricaoIdOrderByCriadoEmDesc(i.getId(),
                PageRequest.of(0, EVENTOS));
        listaContatos.forEach(c -> pessoas.add(c.getAutorId()));
        listaRetornos.forEach(r -> {
            pessoas.add(r.getResponsavelId());
            pessoas.add(r.getConcluidoPor());
        });
        Map<UUID, String> nomes = responsaveis.nomes(pessoas);
        Relacionada relacionada = i.getRelacionadaA() == null ? null : inscricoes.findById(i.getRelacionadaA())
                .filter(this::alcancavel).map(o -> new Relacionada(o.getId(), o.getNome(), o.getSituacao(), o.getCriadaEm())).orElse(null);
        Proposta proposta = new Proposta(i.getPropostaPlanoId(), i.getPropostaPlanoNome(), i.getPropostaModalidade(),
                i.getPropostaPeriodicidade(), i.getPropostaValorReferenciaCentavos(), i.getPropostaValorCentavos(),
                i.getPropostaCondicoes(), i.getPropostaAtualizadaEm(), nomes.get(i.getPropostaAtualizadaPor()));
        return new InscricaoDetalhe(i.getId(), i.getNome(), i.getWhatsapp(), i.getEmail(), textoLivre(i, i.getObjetivo()),
                textoLivre(i, i.getObservacao()), i.getSexo() == null ? null : i.getSexo().name(), i.getInteresse(),
                i.getModalidadeDesejada(), i.getPrevisaoInicio(), i.getOrigemInformada(), i.getOrigemLink(), i.getOrigem(),
                i.getCienciaEm(), i.getCienciaTexto(), i.getSituacao(), i.getCiclo(), i.getMotivoEncerramento(),
                i.getMotivoDetalhe(), i.getEncerradaEm(), nomes.get(i.getEncerradaPor()), i.getPagamento(),
                nomes.get(i.getPagamentoConfirmadoPor()), i.getPagamentoConfirmadoEm(), i.getResponsavelId(),
                nomes.get(i.getResponsavelId()), alunoVisivel(i.getAlunoId()), i.getAceitaEm(), relacionada, proposta,
                i.getCriadaEm(), i.getAtualizadaEm(), i.getUltimaAtividadeEm(), i.getVersao(),
                duplicidades(List.of(i)).getOrDefault(i.getId(), Duplicidade.NENHUMA),
                listaNotas.stream().map(n -> new Nota(n.getId(), n.getTexto(), n.getAutorId(), nomes.get(n.getAutorId()),
                        n.getCriadaEm())).toList(),
                listaRetornos.stream().map(r -> retorno(r, nomes)).toList(),
                historico(listaEventos, listaContatos, nomes),
                respostas(i),
                i.getQuestionarioId(), i.getQuestionarioNome(), i.getIndicadoPor(), indicadoPorAluno(i), i.getInstagram(),
                i.isAceitaSemCobranca(), i.getPlanoComercialId(),
                planosComerciais.nome(i.getPlanoComercialId()), i.getPlanoOutroTexto(), camposOcultos(i),
                i.getOrigemCadastro(), nomes.get(i.getCriadaPor()), links.daInscricao(i.getId()), provedoresDoLink(i), oferta(i),
                profissoes.de(List.of(ProfissaoDaInscricao.Linha.de(i))).get(i.getId()),
                ContatosService.semResposta(contatos, List.of(i)).getOrDefault(i.getId(), 0),
                destaques.de(List.of(ProfissaoDaInscricao.Linha.de(i))).getOrDefault(i.getId(), List.of()),
                i.getChamarDeNovoEm());
    }

    /**
     * Os eventos gravados e os contatos, do mais novo ao mais antigo, no mesmo teto. Com a trava "só os próprios alunos", o
     * evento de retorno escrito por outra pessoa fica, mas sem data nem texto (o evento não aponta o retorno, então vale o autor).
     */
    private static List<Evento> historico(List<InscricaoEvento> eventos, List<InscricaoContato> contatos,
                                          Map<UUID, String> nomes) {
        UUID travado = AlunosDoEscopo.responsavelTravado();
        return Stream.concat(
                        eventos.stream().map(e -> {
                            boolean oculto = travado != null && DE_RETORNO.contains(e.getTipo()) && !travado.equals(e.getAutorId());
                            return new Evento(e.getId(), e.getTipo(), e.getCiclo(), oculto ? null : e.getDe(),
                                    oculto ? null : e.getPara(),
                                    e.getMotivo() == null ? null : MotivoEncerramento.valueOf(e.getMotivo()),
                                    oculto ? null : e.getDetalhe(), nomes.get(e.getAutorId()), e.getCriadoEm());
                        }),
                        contatos.stream().map(c -> new Evento(c.getId(), Crm.TipoEvento.CONTATO, c.getCiclo(), c.getCanal().name(),
                                c.getResultado().name(), null, null, nomes.get(c.getAutorId()), c.getCriadoEm())))
                .sorted(Comparator.comparing(Evento::criadoEm).reversed()).limit(EVENTOS).toList();
    }

    private InscricaoDtos.OfertaDaEntrada oferta(Inscricao i) {
        OfertaDeInscricao o = ofertas.daInscricao(i);
        return o == null ? null : new InscricaoDtos.OfertaDaEntrada(o.getCategoria(), o.getDiasDeTeste(), o.getPlanoComercialId(),
                o.getAnamneseQuestionarioId(), o.getModeloNome(), o.isPublicarModelo());
    }

    private List<String> provedoresDoLink(Inscricao i) {
        return i.getSituacao().aberta() && !i.getPagamento().confirmado() && AcessoAtual.pode("INSCRICAO_ALTERAR")
                && AcessoAtual.pode("FINANCEIRO_ALTERAR") ? links.disponiveis() : List.of();
    }

    /** Campos fixos que o formulário da inscrição escondia (na ordem do enum); vazio sem formulário. */
    private List<CampoDaInscricao> camposOcultos(Inscricao i) {
        if (i.getQuestionarioId() == null) return List.of();
        return questionarios.findById(i.getQuestionarioId())
                .map(q -> List.copyOf(CampoDaInscricao.ler(q.getCamposOcultos()))).orElse(List.of());
    }

    /** Trava "só os próprios alunos": a aceita de aluno de outro responsável é do colega e não aparece. */
    boolean alcancavel(Inscricao o) {
        return o.getSituacao() != SituacaoInscricao.ACEITA || o.getAlunoId() == null
                || escopo.alcancaTodos(List.of(o.getAlunoId()));
    }

    /** Indicação conferida pela API: o nome só para quem vê alunos, os demais veem só que foi um aluno (sem nome nem id). */
    private String indicadoPorAluno(Inscricao i) {
        if (i.getIndicadoPorAlunoId() == null) return null;
        if (!AcessoAtual.pode("ALUNO_LER") || !escopo.alcancaTodos(List.of(i.getIndicadoPorAlunoId()))) return UM_ALUNO;
        return inscricoes.nomeDoAluno(i.getIndicadoPorAlunoId()).orElse(UM_ALUNO);
    }

    /**
     * Respostas às perguntas do treinador com a versão respondida. Seguem a regra do objetivo e da observação: na
     * inscrição aceita, só para quem tem {@code ALUNO_SENSIVEL_LER} (o texto livre pode trazer o que é sensível).
     */
    private RespostasDaInscricao respostas(Inscricao i) {
        if (i.getQuestionarioVersaoId() == null || textoLivre(i, i.getRespostas()) == null) return null;
        var versao = questionarios.fixa(i.getQuestionarioVersaoId());
        return new RespostasDaInscricao(versao.versaoId(), versao.numero(), json.readTree(versao.conteudo()),
                json.readTree(i.getRespostas()));
    }

    List<InscricaoResumo> resumos(List<Inscricao> lista) {
        Map<UUID, Duplicidade> duplicidades = duplicidades(lista);
        Map<UUID, String> nomes = responsaveis.nomes(lista.stream().map(Inscricao::getResponsavelId).toList());
        Set<UUID> comRetornoEmDia = new java.util.HashSet<>();
        Map<UUID, ProximoRetorno> proximos = proximosRetornos(lista, comRetornoEmDia);
        Map<UUID, String> planos = planosComerciais.nomes(lista.stream().map(Inscricao::getPlanoComercialId).toList());
        List<ProfissaoDaInscricao.Linha> linhas = lista.stream().map(ProfissaoDaInscricao.Linha::de).toList();
        Map<UUID, String> profissao = profissoes.de(linhas);
        Map<UUID, Integer> semResposta = ContatosService.semResposta(contatos, lista);
        var destaque = destaques.de(linhas);
        var dosAlunos = passos.de(linhas);
        return lista.stream().map(i -> new InscricaoResumo(i.getId(), i.getNome(), textoLivre(i, i.getObjetivo()),
                i.getWhatsapp(), i.getEmail(), i.getSituacao(), i.getPagamento(), i.getResponsavelId(),
                nomes.get(i.getResponsavelId()), alunoVisivel(i.getAlunoId()), i.getCriadaEm(), i.getUltimaAtividadeEm(),
                i.getCiclo(), i.getOrigem(), i.getPropostaPlanoNome(), proximos.get(i.getId()), i.getVersao(),
                duplicidades.getOrDefault(i.getId(), Duplicidade.NENHUMA),
                i.getQuestionarioId(), i.getQuestionarioNome(), i.getIndicadoPor(), i.isAceitaSemCobranca(),
                i.getPlanoComercialId(), planos.get(i.getPlanoComercialId()), i.getPlanoOutroTexto(),
                i.getOrigemCadastro(), comRetornoEmDia.contains(i.getId()), i.getAceitaEm(),
                profissao.get(i.getId()),
                semResposta.getOrDefault(i.getId(), 0), destaque.getOrDefault(i.getId(), List.of()),
                i.getSituacao() == SituacaoInscricao.ACEITA ? dosAlunos.get(i.getAlunoId()) : null,
                i.getChamarDeNovoEm())).toList();
    }

    static Retorno retorno(InscricaoRetorno r, Map<UUID, String> nomes) {
        return new Retorno(r.getId(), r.getDescricao(), r.getData(), r.getResponsavelId(), nomes.get(r.getResponsavelId()),
                r.getConcluidoEm(), nomes.get(r.getConcluidoPor()), r.getCriadoEm(), r.getVersao());
    }

    /**
     * Trava "só os próprios alunos": quem a tem só lê e altera o retorno de que é dono ({@link InscricaoRetorno#dono}). Sem a
     * trava, todos.
     */
    static boolean retornoVisivel(InscricaoRetorno r, Inscricao i) {
        UUID travado = AlunosDoEscopo.responsavelTravado();
        return travado == null || travado.equals(r.dono(i));
    }

    /**
     * Próximo retorno pendente (visível a quem pede) das inscrições em atendimento da página; anota em {@code emDia} as com um de
     * hoje em diante, de qualquer dono: "sem retorno" é da inscrição, como no filtro {@code esfriando}.
     */
    private Map<UUID, ProximoRetorno> proximosRetornos(List<Inscricao> lista, Set<UUID> emDia) {
        Map<UUID, Inscricao> abertas = lista.stream().filter(i -> i.getSituacao().aberta())
                .collect(Collectors.toMap(Inscricao::getId, Function.identity()));
        if (abertas.isEmpty()) return Map.of();
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        Map<UUID, ProximoRetorno> resultado = new LinkedHashMap<>();
        for (InscricaoRetorno r : retornos.pendentesDe(abertas.keySet())) {
            if (!r.getData().isBefore(hoje)) emDia.add(r.getInscricaoId());
            if (!retornoVisivel(r, abertas.get(r.getInscricaoId()))) continue;
            resultado.putIfAbsent(r.getInscricaoId(), new ProximoRetorno(r.getId(), r.getData(), r.getDescricao(),
                    r.getData().isBefore(hoje)));
        }
        return resultado;
    }

    /**
     * Aviso de duplicidade das inscrições não aceitas: aluno com o mesmo e-mail, outras inscrições em atendimento e
     * anteriores (encerradas ou aceitas) com o mesmo e-mail ou WhatsApp. Duas consultas por página.
     */
    Map<UUID, Duplicidade> duplicidades(List<Inscricao> lista) {
        List<Inscricao> conferir = lista.stream().filter(i -> i.getSituacao() != SituacaoInscricao.ACEITA).toList();
        if (conferir.isEmpty()) return Map.of();
        Set<String> emails = conferir.stream().map(Inscricao::getEmail).filter(Objects::nonNull)
                .map(e -> e.toLowerCase(Locale.ROOT)).collect(Collectors.toSet());
        Set<String> whatsapps = conferir.stream().map(Inscricao::getWhatsapp).collect(Collectors.toSet());
        Collection<String> emailsDaConsulta = emails.isEmpty() ? List.of("") : emails;
        var contatos = inscricoes.comContato(emailsDaConsulta, whatsapps);
        Map<String, UUID> alunoPorEmail = new HashMap<>();
        if (!emails.isEmpty()) {
            inscricoes.alunosComEmail(emails).forEach(a -> alunoPorEmail.putIfAbsent(a.email(), a.id()));
        }
        boolean podeVerAlunos = AcessoAtual.pode("ALUNO_LER");
        // Trava "só os próprios alunos": o id do aluno de outro responsável não sai (o aviso de que existe continua).
        java.util.Set<UUID> alcancaveis = escopo.alcancaveis(alunoPorEmail.values());
        Map<UUID, Duplicidade> resultado = new HashMap<>();
        for (Inscricao i : conferir) {
            String email = i.getEmail() == null ? null : i.getEmail().toLowerCase(Locale.ROOT);
            var mesmas = contatos.stream().filter(c -> !c.id().equals(i.getId()))
                    .filter(c -> i.getWhatsapp().equals(c.whatsapp()) || (email != null && email.equals(c.email())))
                    .toList();
            int abertas = (int) mesmas.stream().filter(c -> c.situacao().aberta()).count();
            int anteriores = mesmas.size() - abertas;
            UUID aluno = email == null ? null : alunoPorEmail.get(email);
            if (aluno != null || !mesmas.isEmpty()) {
                resultado.put(i.getId(), new Duplicidade(aluno != null, podeVerAlunos && alcancaveis.contains(aluno) ? aluno : null, abertas, anteriores));
            }
        }
        return resultado;
    }

    /**
     * Objetivo e observação da inscrição aceita: ela virou aluno e segue as regras do aluno, cuja ficha só mostra o
     * objetivo e as observações a quem tem {@code ALUNO_SENSIVEL_LER} (revisão de segurança de 19/10). Antes do aceite
     * o texto é de quem atende a fila.
     */
    static String textoLivre(Inscricao i, String texto) {
        return i.getSituacao() == SituacaoInscricao.ACEITA && !AcessoAtual.pode("ALUNO_SENSIVEL_LER") ? null : texto;
    }

    /** O id de um aluno achado pelo contato: além de {@link #alunoVisivel}, respeita a trava. */
    UUID alunoAlcancavel(UUID alunoId) {
        UUID visivel = alunoVisivel(alunoId);
        return visivel != null && escopo.alcancaTodos(List.of(visivel)) ? visivel : null;
    }

    /** O id do aluno só sai para quem pode abrir a ficha. */
    static UUID alunoVisivel(UUID alunoId) {
        return alunoId != null && AcessoAtual.pode("ALUNO_LER") ? alunoId : null;
    }

    private static final UUID ZERO = new UUID(0, 0);
}
