package br.com.treinos.api.vitrine;

import br.com.plataforma.comum.web.ApiError.FieldError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.comunidade.RegrasDoPerfil;
import br.com.treinos.api.web.FaixaDeData;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.posts.GeracaoDePostService;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.execucao.AlunoAppService;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.vitrine.AvaliacaoDaConsultoria.Exibicao;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AutorizacaoRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacaoExportada;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.AvaliacaoRequest;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.FotosNaPaginaExportadas;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.MinhaAvaliacao;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.MinhaAvaliacaoResponse;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.ResultadoPublico;
import br.com.treinos.api.vitrine.ConsultoriaPublicaDtos.VitrineExportada;
import br.com.treinos.api.web.Buscas;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;

/**
 * A avaliação e o "sim" das fotos, só pelo próprio aluno (o id vem da sessão). Retirar vale na hora: a avaliação é apagada e os
 * resultados feitos com as fotos dele saem do banco. A avaliação não vai à auditoria (apontaria o autor de uma anônima); o "sim" e a
 * retirada das fotos vão, com resumo fixo.
 */
@Service
public class AvaliacaoDoAlunoService {

    static final int TEXTO_MAXIMO = 600;
    /** Contados do cadastro do aluno ({@code aluno.criado_em}), a mesma data do "Aluno há" da página. */
    static final int DIAS_DE_ACOMPANHAMENTO = 14;
    /** O mesmo na retirada pelo link: o evento não diz se a pessoa avaliou. */
    static final String RESUMO_FOTOS_RETIRADAS = "Retirou as fotos da página da consultoria.";

    private final AvaliacaoDaConsultoriaRepository avaliacoes;
    private final VitrineResultadoRepository resultados;
    private final VitrinePaginaRepository paginas;
    private final AlunoRepository alunos;
    private final Auditoria auditoria;
    private final VitrinePublicaRepositorio links;
    private final RetiradaPorLinkService retirada;

    public AvaliacaoDoAlunoService(AvaliacaoDaConsultoriaRepository avaliacoes, VitrineResultadoRepository resultados,
                                   VitrinePaginaRepository paginas, AlunoRepository alunos, Auditoria auditoria,
                                   VitrinePublicaRepositorio links, RetiradaPorLinkService retirada) {
        this.retirada = retirada;
        this.links = links;
        this.avaliacoes = avaliacoes;
        this.resultados = resultados;
        this.paginas = paginas;
        this.alunos = alunos;
        this.auditoria = auditoria;
    }

    @Transactional(readOnly = true)
    public MinhaAvaliacaoResponse minha(UsuarioAutenticado eu) {
        UUID alunoId = AlunoAppService.alunoDaSessao(eu);
        return resposta(alunos.findById(alunoId).orElseThrow(AvaliacaoDoAlunoService::semAluno));
    }

    /** Cria ou troca a única avaliação do aluno. */
    @Transactional
    public MinhaAvaliacaoResponse avaliar(UsuarioAutenticado eu, AvaliacaoRequest r) {
        List<FieldError> erros = new ArrayList<>();
        if (r.nota() == null || r.nota() < 1 || r.nota() > 5) {
            erros.add(new FieldError("nota", "Dê de 1 a 5 estrelas."));
        }
        String texto = Buscas.opcional(r.texto());
        if (texto != null && texto.length() > TEXTO_MAXIMO) {
            erros.add(new FieldError("texto", "Use até " + TEXTO_MAXIMO + " caracteres."));
        } else if (texto != null && GeracaoDePostService.temContato(texto)) {
            erros.add(new FieldError("texto", "Tire telefone, e-mail e documento do texto."));
        }
        if (r.publicar() == null) {
            erros.add(new FieldError("publicar", "Informe se a avaliação pode aparecer na página."));
        }
        Exibicao exibicao = Arrays.stream(Exibicao.values()).filter(e -> e.name().equals(r.exibicao())).findFirst().orElse(null);
        if (exibicao == null) {
            erros.add(new FieldError("exibicao", "Escolha como aparecer."));
        }
        if (!erros.isEmpty()) {
            throw invalida(erros);
        }
        Aluno aluno = travar(eu); // dois toques seguidos não criam duas
        if (exibicao != Exibicao.ANONIMO && !maiorDeIdade(aluno)) {
            throw invalida(List.of(new FieldError("exibicao", "Só quem tem 18 anos ou mais aparece com nome ou iniciais.")));
        }
        var existente = avaliacoes.findByAlunoId(aluno.getId());
        // Só a primeira: quem já avaliou continua podendo mudar ou despublicar.
        if (existente.isEmpty() && !cumpreOMinimo(aluno)) {
            throw new ConflictException("Para avaliar, você precisa ter pelo menos um plano publicado e " + DIAS_DE_ACOMPANHAMENTO
                    + " dias de acompanhamento.", "AVALIACAO_AINDA_NAO");
        }
        AvaliacaoDaConsultoria avaliacao = existente.orElseGet(() -> new AvaliacaoDaConsultoria(aluno.getId()));
        avaliacao.escrever(r.nota(), texto, r.publicar(), exibicao);
        avaliacoes.saveAndFlush(avaliacao);
        return resposta(aluno);
    }

    /** Repetir é inofensivo. */
    @Transactional
    public void retirar(UsuarioAutenticado eu) {
        avaliacoes.apagarDoAluno(travar(eu).getId());
    }

    @Transactional
    public MinhaAvaliacaoResponse autorizarFotos(UsuarioAutenticado eu, AutorizacaoRequest r) {
        if (r.autorizadas() == null) {
            throw invalida(List.of(new FieldError("autorizadas", "Informe se as fotos podem aparecer.")));
        }
        Aluno aluno = travar(eu);
        boolean autorizar = r.autorizadas();
        if (autorizar && !maiorDeIdade(aluno)) {
            throw new ConflictException("Só quem tem 18 anos ou mais, com a data de nascimento no cadastro, pode liberar as fotos.",
                    "FOTOS_NA_PAGINA_SO_MAIOR_DE_IDADE");
        }
        boolean comRosto = autorizar && Boolean.TRUE.equals(r.comRosto());
        boolean estava = aluno.getFotosNaPaginaEm() != null;
        boolean tinhaRosto = aluno.isRostoNaPagina();
        if (estava != autorizar || tinhaRosto != comRosto) {
            aluno.definirFotosNaPagina(autorizar ? Instant.now() : null, comRosto);
            alunos.flush();
            if (autorizar && (!estava || (comRosto && !tinhaRosto))) {
                retirada.avisarAutorizacaoDasFotos(aluno);
            }
            if (!autorizar) {
                resultados.apagarDoAluno(aluno.getId());
            } else if (tinhaRosto && !comRosto) {
                resultados.apagarComRostoDoAluno(aluno.getId());
            }
            auditoria.registrarEvento(autorizar ? "FOTOS_NA_PAGINA_AUTORIZADAS" : "FOTOS_NA_PAGINA_REVOGADAS", "ALUNO", aluno.getId(),
                    !autorizar ? RESUMO_FOTOS_RETIRADAS
                            : comRosto ? "Autorizou fotos na página da consultoria, com o rosto."
                            : "Autorizou fotos na página da consultoria, sem o rosto.");
        }
        return resposta(aluno);
    }

    /** A imagem de um resultado do próprio aluno, com a página no ar ou não. */
    @Transactional(readOnly = true)
    public byte[] imagem(UsuarioAutenticado eu, UUID id) {
        return resultados.jpegDoAluno(id, AlunoAppService.alunoDaSessao(eu), VitrineResultadoRepository.adultos())
                .orElseThrow(() -> new NaoEncontradoException("Foto não encontrada."));
    }

    /** Exportação do titular (a permissão é conferida por quem chama); nulo sem avaliação nem "sim" das fotos. */
    @Transactional(readOnly = true)
    public VitrineExportada exportar(UUID alunoId) {
        var avaliacao = avaliacoes.findByAlunoId(alunoId).map(a -> new AvaliacaoExportada(a.getNota(), a.getTexto(), a.isPublicar(),
                a.getExibicao().name(), a.getCriadaEm(), a.getAtualizadaEm())).orElse(null);
        var fotos = alunos.findById(alunoId).filter(a -> a.getFotosNaPaginaEm() != null)
                .map(a -> new FotosNaPaginaExportadas(a.getFotosNaPaginaEm(), a.isRostoNaPagina(), resultados.paraExportar(alunoId)))
                .orElse(null);
        return avaliacao == null && fotos == null ? null : new VitrineExportada(avaliacao, fotos);
    }

    /** Anonimização e exclusão da conta: a linha do aluno fica, então o cascade não roda. */
    @Transactional(propagation = Propagation.MANDATORY)
    public void apagarDoAluno(UUID alunoId) {
        avaliacoes.apagarDoAluno(alunoId);
        resultados.apagarDoAluno(alunoId);
        links.revogarLink(TenantContext.get(), alunoId);
    }

    private Aluno travar(UsuarioAutenticado eu) {
        return alunos.buscarParaAlterar(AlunoAppService.alunoDaSessao(eu)).orElseThrow(AvaliacaoDoAlunoService::semAluno);
    }

    private MinhaAvaliacaoResponse resposta(Aluno aluno) {
        MinhaAvaliacao avaliacao = avaliacoes.findByAlunoId(aluno.getId())
                .map(a -> new MinhaAvaliacao(a.getNota(), a.getTexto(), a.isPublicar(), a.getExibicao().name())).orElse(null);
        return new MinhaAvaliacaoResponse(paginas.daConsultoria().filter(VitrinePagina::isConsultoriaPublicada).isPresent(),
                NomeNaPagina.de(aluno.getNome(), Exibicao.NOME), NomeNaPagina.de(aluno.getNome(), Exibicao.INICIAIS), avaliacao,
                avaliacao != null || cumpreOMinimo(aluno),
                maiorDeIdade(aluno), aluno.getFotosNaPaginaEm() != null, aluno.isRostoNaPagina(),
                resultados.doAluno(aluno.getId(), VitrineResultadoRepository.adultos()).stream()
                        .map(r -> new ResultadoPublico(r.id(), r.intervaloDias())).toList());
    }

    private boolean cumpreOMinimo(Aluno aluno) {
        return !aluno.getCriadoEm().atZone(Fuso.BRASILIA).toLocalDate().plusDays(DIAS_DE_ACOMPANHAMENTO).isAfter(FaixaDeData.hoje())
                && avaliacoes.temPlanoPublicado(aluno.getId());
    }

    private static boolean maiorDeIdade(Aluno aluno) {
        return RegrasDoPerfil.maiorDeIdade(aluno.getDataNascimento(), FaixaDeData.hoje());
    }

    private static ValidacaoException invalida(List<FieldError> erros) {
        return new ValidacaoException("Confira a avaliação.", "AVALIACAO_INVALIDA", erros);
    }

    private static NaoEncontradoException semAluno() {
        return new NaoEncontradoException("Aluno não encontrado.");
    }
}
