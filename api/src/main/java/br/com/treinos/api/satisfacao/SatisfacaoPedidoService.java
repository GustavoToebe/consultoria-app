package br.com.treinos.api.satisfacao;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.PedirResponse;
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
 */
@Service
public class SatisfacaoPedidoService {

    /** O resultado e os usuários a avisar por push (só ids; fora de log). */
    public record Pedido(PedirResponse resposta, List<UUID> usuarioIds) { }

    private final SatisfacaoConfiguracaoService configuracao;
    private final AlunoRepository alunos;
    private final SatisfacaoConviteRepository convites;
    private final Auditoria auditoria;

    public SatisfacaoPedidoService(SatisfacaoConfiguracaoService configuracao, AlunoRepository alunos,
                                   SatisfacaoConviteRepository convites, Auditoria auditoria) {
        this.configuracao = configuracao;
        this.alunos = alunos;
        this.convites = convites;
        this.auditoria = auditoria;
    }

    @Transactional
    public Pedido pedir() {
        if (!configuracao.ligada()) {
            throw new ConflictException("Ligue a pesquisa de satisfação antes de pedir a avaliação.", "SATISFACAO_DESLIGADA");
        }
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        Set<UUID> recentes = convites.alunosConvidadosDesde(agora.minus(SatisfacaoConvite.INTERVALO));
        List<Aluno> elegiveis = alunos.ativosDoEscopo(null).stream()
                .filter(a -> !a.isAnonimizado() && a.getUsuarioId() != null && a.getAcessoDesativadoEm() == null)
                .toList();
        List<UUID> usuarios = new ArrayList<>();
        int ignorados = 0;
        for (Aluno a : elegiveis) {
            if (recentes.contains(a.getId())) {
                ignorados++;
                continue;
            }
            convites.save(new SatisfacaoConvite(a.getId(), agora));
            usuarios.add(a.getUsuarioId());
        }
        convites.flush();
        if (!usuarios.isEmpty()) {
            auditoria.registrarEvento("SATISFACAO_PEDIDA", "SATISFACAO", null, "Pediu a avaliação aos alunos.");
        }
        return new Pedido(new PedirResponse(usuarios.size(), ignorados), usuarios);
    }
}
