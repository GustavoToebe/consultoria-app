package br.com.treinos.api.satisfacao;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.push.TipoDePush;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.PedirResponse;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.PreviaDoPedido;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * "Pedir avaliação" (D4): um convite por aluno elegível. Elegível = ativo, não anonimizado, com conta no app, com o acesso não
 * desativado (nem {@code MANUAL} nem a pausa por {@code ATRASO}: o servidor barraria a tela) e sem convite nos últimos 30 dias
 * (aberto, respondido ou expirado). O push sai depois do commit ({@link br.com.treinos.api.push.PushDeSatisfacao}), fora daqui.
 * A prévia ({@link #previa()}) usa a mesma {@link #elegiveis(Instant)}.
 */
@Service
public class SatisfacaoPedidoService {

    /** O resultado e os usuários a avisar por push (só ids; fora de log). */
    public record Pedido(PedirResponse resposta, List<UUID> usuarioIds) { }

    /** A regra de elegibilidade, num ponto só: quem recebe e por que os outros ficam de fora. */
    record Elegiveis(List<Aluno> convidar, int foraPorConviteRecente, int foraSemApp) { }

    private final SatisfacaoConfiguracaoService configuracao;
    private final AlunoRepository alunos;
    private final SatisfacaoConviteRepository convites;
    private final Auditoria auditoria;
    private final PushService sino;
    private final PoliticaDeAcesso politica;

    public SatisfacaoPedidoService(SatisfacaoConfiguracaoService configuracao, AlunoRepository alunos,
                                   SatisfacaoConviteRepository convites, Auditoria auditoria, PushService sino, PoliticaDeAcesso politica) {
        this.politica = politica;
        this.configuracao = configuracao;
        this.alunos = alunos;
        this.convites = convites;
        this.auditoria = auditoria;
        this.sino = sino;
    }

    @Transactional
    public Pedido pedir() {
        exigirLigada();
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        Elegiveis e = elegiveis(agora);
        List<UUID> usuarios = new ArrayList<>();
        for (Aluno a : e.convidar()) {
            SatisfacaoConvite convite = convites.save(new SatisfacaoConvite(a.getId(), agora));
            sino.registrarNoSino(a.getConsultoriaId(), a.getId(), TipoDePush.SATISFACAO, convite.getId().toString());
            usuarios.add(a.getUsuarioId());
        }
        convites.flush();
        if (!usuarios.isEmpty()) {
            auditoria.registrarEvento("SATISFACAO_PEDIDA", "SATISFACAO", null, "Pediu a avaliação aos alunos.");
        }
        return new Pedido(new PedirResponse(usuarios.size(), e.foraPorConviteRecente()), usuarios);
    }

    /** Só leitura: o que o {@link #pedir()} faria agora, em contagens. */
    @Transactional(readOnly = true)
    public PreviaDoPedido previa() {
        exigirLigada();
        Elegiveis e = elegiveis(Instant.now().truncatedTo(ChronoUnit.MICROS));
        return new PreviaDoPedido(e.convidar().size(), e.foraPorConviteRecente(), e.foraSemApp());
    }

    private void exigirLigada() {
        if (!configuracao.ligada()) {
            throw new ConflictException("Ligue a pesquisa de satisfação antes de pedir a avaliação.", "SATISFACAO_DESLIGADA");
        }
    }

    /** Ativos da consultoria toda ({@code @TenantId}); sem app ou acesso desativado conta antes do convite recente. */
    private Elegiveis elegiveis(Instant agora) {
        Set<UUID> recentes = convites.alunosConvidadosDesde(agora.minus(SatisfacaoConvite.INTERVALO));
        List<Aluno> convidar = new ArrayList<>();
        int recente = 0;
        int semApp = 0;
        List<Aluno> ativos = alunos.ativosDoEscopo(null);
        List<Aluno> comPrazo = politica.comAcesso(ativos);
        for (Aluno a : ativos) {
            if (a.isAnonimizado()) {
                continue;
            }
            if (a.getUsuarioId() == null || a.getAcessoDesativadoEm() != null || !comPrazo.contains(a)) {
                semApp++;
            } else if (recentes.contains(a.getId())) {
                recente++;
            } else {
                convidar.add(a);
            }
        }
        return new Elegiveis(convidar, recente, semApp);
    }
}
