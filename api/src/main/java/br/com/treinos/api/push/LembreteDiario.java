package br.com.treinos.api.push;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.Sexo;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.ciclo.CicloProperties;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.integracao.AcessoPorDireitos;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.push.PushDtos.PreferenciaDoLembrete;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.LocalDate;
import java.util.Optional;
import java.util.UUID;

/**
 * Lembrete diário de registro (V214, {@code docs/planos/lembrete-diario-do-ciclo.md}): às 20h de Brasília, um push de texto fixo e
 * genérico ({@link TipoDePush#LEMBRETE_DIARIO}) na fila para a aluna que ligou o lembrete, tem o acompanhamento ativo, um aparelho
 * com token e ainda não registrou o dia. Dado sensível de saúde: nada disso vai a texto, {@code data}, auditoria, sino ou log (o
 * log leva só contagens e a classe do erro).
 */
@Component
public class LembreteDiario {

    private static final Logger LOG = LoggerFactory.getLogger(LembreteDiario.class);

    // shortcut: horário fixo para todas, trocar quando houver horário por aluna.
    static final String HORARIO = "0 0 20 * * *";

    private final ConsultoriaRepository consultorias;
    private final ContaLocalRepositorio contas;
    private final AlunoRepository alunos;
    private final UsuarioRepository usuarios;
    private final PushRepositorio fila;
    private final PushProperties push;
    private final CicloProperties ciclo;
    private final TransactionTemplate transacao;

    LembreteDiario(ConsultoriaRepository consultorias, ContaLocalRepositorio contas, AlunoRepository alunos, UsuarioRepository usuarios,
            PushRepositorio fila, PushProperties push, CicloProperties ciclo, PlatformTransactionManager transacoes) {
        this.consultorias = consultorias;
        this.contas = contas;
        this.alunos = alunos;
        this.usuarios = usuarios;
        this.fila = fila;
        this.push = push;
        this.ciclo = ciclo;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(cron = HORARIO, zone = Fuso.ID)
    void rodarAgendado() {
        if (!push.envioAgendado()) {
            return;
        }
        try {
            int naFila = rodar(LocalDate.now(Fuso.BRASILIA));
            if (naFila > 0) {
                LOG.info("Lembrete diário: {} na fila.", naFila);
            }
        } catch (RuntimeException e) {
            LOG.warn("Lembrete diário falhou ({}).", e.getClass().getSimpleName());
        }
    }

    /** Uma rodada no dia {@code hoje} (de Brasília); devolve quantos entraram na fila. Os testes a chamam à mão. */
    int rodar(LocalDate hoje) {
        if (!push.habilitado() || !ciclo.habilitado()) {
            return 0;
        }
        int naFila = 0;
        for (Consultoria c : consultorias.findAll()) {
            try {
                if (contas.direitos(c.getId()).filter(d -> d.suspensa() || AcessoPorDireitos.testeEncerrado(d, hoje)).isEmpty()) {
                    Integer n = transacao.execute(s -> fila.enfileirarLembretes(c.getId(), hoje));
                    naFila += n == null ? 0 : n;
                }
            } catch (RuntimeException e) {
                LOG.warn("Lembrete diário: uma consultoria ficou de fora ({}).", e.getClass().getSimpleName());
            }
        }
        return naFila;
    }

    /** {@code GET /aluno/preferencias-de-push}. {@code lembreteDisponivel}: a aluna tem o acompanhamento que o lembrete serve. */
    @Transactional(readOnly = true)
    public PreferenciaDoLembrete preferencia(UUID alunoId, UUID usuarioId) {
        return ler(alunoId, daSessao(usuarios.findById(usuarioId)));
    }

    /** {@code PUT}: só a própria aluna liga ou desliga. Sem auditoria: a linha diria que ela usa o acompanhamento. */
    @Transactional
    public PreferenciaDoLembrete alterar(UUID alunoId, UUID usuarioId, boolean ligado) {
        Usuario u = daSessao(usuarios.buscarParaAlterar(usuarioId));
        u.alterarPushLembreteDiario(ligado);
        return ler(alunoId, u);
    }

    private PreferenciaDoLembrete ler(UUID alunoId, Usuario u) {
        Aluno a = alunos.findById(alunoId).orElseThrow(() -> new NaoEncontradoException("Aluno não encontrado."));
        boolean disponivel = ciclo.habilitado() && a.getSexo() == Sexo.FEMININO && a.getCicloAtivadoEm() != null;
        return new PreferenciaDoLembrete(u.isPushLembreteDiario(), disponivel);
    }

    private static Usuario daSessao(Optional<Usuario> u) {
        return u.filter(x -> x.getConsultoriaId().equals(TenantContext.get()))
                .orElseThrow(() -> new NaoEncontradoException("Usuário não encontrado."));
    }
}
