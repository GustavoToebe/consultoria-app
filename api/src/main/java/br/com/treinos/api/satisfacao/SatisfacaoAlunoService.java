package br.com.treinos.api.satisfacao;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ResourceNotFoundException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.atencao.AvaliacaoBaixaAtencao;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.AreaDaPergunta;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.NotaDaArea;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.Pendente;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.RespostaRequest;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * O lado do aluno: o convite pendente (leitura pura, sem gravar), "Agora não" (esconde o cartão por 3 dias) e a resposta. Sempre o aluno
 * da sessão. Pesquisa desligada, aluno inativo ou com acesso desativado, convite expirado ou já respondido: não há pendência.
 */
@Service
public class SatisfacaoAlunoService {

    /** Reenvio (duplo clique, volta da rede) dentro desta janela responde 200 sem gravar de novo. */
    private static final Duration JANELA_IDEMPOTENTE = Duration.ofHours(24);
    private static final int NOTA_BAIXA_ATE = 6;

    private final SatisfacaoConfiguracaoService configuracao;
    private final AlunoRepository alunos;
    private final SatisfacaoConviteRepository convites;
    private final SatisfacaoRespostaRepository respostas;
    private final SatisfacaoRespostaAreaRepository areasDaResposta;
    private final AvaliacaoBaixaAtencao avaliacaoBaixa;
    private final PoliticaDeAcesso politica;

    public SatisfacaoAlunoService(SatisfacaoConfiguracaoService configuracao, AlunoRepository alunos, SatisfacaoConviteRepository convites,
                                  SatisfacaoRespostaRepository respostas, SatisfacaoRespostaAreaRepository areasDaResposta,
                                  AvaliacaoBaixaAtencao avaliacaoBaixa, PoliticaDeAcesso politica) {
        this.politica = politica;
        this.configuracao = configuracao;
        this.alunos = alunos;
        this.convites = convites;
        this.respostas = respostas;
        this.areasDaResposta = areasDaResposta;
        this.avaliacaoBaixa = avaliacaoBaixa;
    }

    @Transactional(readOnly = true)
    public Pendente pendente(UUID alunoId) {
        Instant agora = Instant.now();
        return conviteVigente(alunoId, agora).filter(c -> c.visivel(agora))
                .map(c -> new Pendente(true, c.getId(), c.getExpiraEm(), perguntas())).orElse(Pendente.nenhuma());
    }

    /** "Agora não": esconde o cartão por 3 dias (o convite segue valendo até expirar). Idempotente; sem convite aberto é 404. */
    @Transactional
    public void adiar(UUID alunoId) {
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        SatisfacaoConvite c = conviteVigente(alunoId, agora).filter(x -> x.aberto(agora)).orElseThrow(SatisfacaoAlunoService::semConvite);
        SatisfacaoConvite travado = convites.travar(c.getId()).orElseThrow(SatisfacaoAlunoService::semConvite);
        if (travado.visivel(agora)) {
            travado.adiar(agora);
        }
    }

    /** Devolve se a resposta foi criada agora (201) ou já existia (200, reenvio). */
    @Transactional
    public boolean responder(UUID alunoId, RespostaRequest r) {
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        Aluno aluno = alunos.findById(alunoId).filter(a -> a.isAtivo() && !a.isAnonimizado()).orElseThrow(SatisfacaoAlunoService::semConvite);
        SatisfacaoConvite ultimo = convites.findFirstByAlunoIdOrderByCriadoEmDesc(alunoId).orElseThrow(SatisfacaoAlunoService::semConvite);
        SatisfacaoConvite convite = convites.travar(ultimo.getId()).orElseThrow(SatisfacaoAlunoService::semConvite);
        if (convite.getRespondidoEm() != null) {
            if (Duration.between(convite.getRespondidoEm(), agora).compareTo(JANELA_IDEMPOTENTE) < 0) {
                return false;
            }
            throw semConvite();
        }
        if (!configuracao.ligada() || !convite.aberto(agora) || aluno.getAcessoDesativadoEm() != null
                || politica.encerrado(aluno.getConsultoriaId(), alunoId)) {
            throw semConvite();
        }
        Map<AreaDeSatisfacao, Integer> notas = validar(r, configuracao.areasAtivas());
        String motivo = limpar(r.motivo());
        boolean problema = r.teveProblema();
        String relato = problema ? limpar(r.relatoProblema()) : null;
        boolean atencao = (r.notaGeral() <= NOTA_BAIXA_ATE || problema) && avaliacaoBaixa.ligadaPara(alunoId);
        SatisfacaoResposta resposta = respostas.saveAndFlush(new SatisfacaoResposta(alunoId, convite.getId(), r.notaGeral(), motivo,
                r.autorizaContato(), problema, relato, atencao, agora));
        int ordem = 0;
        for (Map.Entry<AreaDeSatisfacao, Integer> e : notas.entrySet()) {
            areasDaResposta.save(new SatisfacaoRespostaArea(resposta.getId(), e.getKey(), ordem++, e.getValue()));
        }
        convite.responder(agora);
        return true;
    }

    private Optional<SatisfacaoConvite> conviteVigente(UUID alunoId, Instant agora) {
        Optional<Aluno> aluno = alunos.findById(alunoId).filter(a -> a.isAtivo() && !a.isAnonimizado() && a.getAcessoDesativadoEm() == null);
        if (aluno.isEmpty() || !configuracao.ligada() || politica.encerrado(aluno.get().getConsultoriaId(), alunoId)) {
            return Optional.empty();
        }
        return convites.findFirstByAlunoIdOrderByCriadoEmDesc(alunoId).filter(c -> c.aberto(agora));
    }

    private List<AreaDaPergunta> perguntas() {
        return configuracao.areasAtivas().stream().map(a -> new AreaDaPergunta(a.name(), a.nome())).toList();
    }

    /**
     * Confere a resposta contra as áreas ligadas agora (todas, cada uma uma vez) e as faixas; 422 {@code SATISFACAO_INVALIDA} com o
     * campo, nunca repetindo texto do aluno. Devolve as notas na ordem fixa das áreas ({@code null} = N/A).
     */
    private static Map<AreaDeSatisfacao, Integer> validar(RespostaRequest r, List<AreaDeSatisfacao> ativas) {
        List<ApiError.FieldError> problemas = new ArrayList<>();
        if (r.notaGeral() < 0 || r.notaGeral() > 10) {
            problemas.add(new ApiError.FieldError("notaGeral", "Escolha uma nota de 0 a 10."));
        }
        Map<AreaDeSatisfacao, Integer> notas = new HashMap<>();
        Set<AreaDeSatisfacao> vistas = new HashSet<>();
        for (int i = 0; i < r.areas().size(); i++) {
            NotaDaArea n = r.areas().get(i);
            Optional<AreaDeSatisfacao> area = AreaDeSatisfacao.ler(n.codigo()).filter(ativas::contains);
            if (area.isEmpty() || !vistas.add(area.get())) {
                problemas.add(new ApiError.FieldError("areas[" + i + "].codigo", "Área inválida."));
            } else if (n.nota() != null && (n.nota() < 0 || n.nota() > 10)) {
                problemas.add(new ApiError.FieldError("areas[" + i + "].nota", "Escolha uma nota de 0 a 10 ou Não se aplica."));
            } else {
                notas.put(area.get(), n.nota());
            }
        }
        if (problemas.isEmpty() && vistas.size() != ativas.size()) {
            problemas.add(new ApiError.FieldError("areas", "Avalie todas as áreas."));
        }
        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira as respostas.", "SATISFACAO_INVALIDA", problemas);
        }
        Map<AreaDeSatisfacao, Integer> ordenadas = new java.util.LinkedHashMap<>();
        ativas.forEach(a -> ordenadas.put(a, notas.get(a)));
        return ordenadas;
    }

    private static String limpar(String texto) {
        if (texto == null) {
            return null;
        }
        String s = texto.strip();
        return s.isEmpty() ? null : s;
    }

    private static ResourceNotFoundException semConvite() {
        return new ResourceNotFoundException("Não há avaliação pedida no momento.", "SEM_CONVITE");
    }
}
