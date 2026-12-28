package br.com.treinos.api.reengajamento;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.PoliticaDeAcesso;
import br.com.treinos.api.cardio.RegistroCardioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.execucao.ExecucaoSerieRepository;
import br.com.treinos.api.pastas.PastaVigente;
import br.com.treinos.api.push.PushDeReengajamento;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.push.TipoDePush;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Rotina diária do reengajamento automático (10h de Brasília). Para cada consultoria com o reengajamento ligado, manda UM push
 * ao aluno que sumiu: ativo, não anonimizado, que já entrou no app ({@code usuario_id}), com o acesso não desativado (nem
 * MANUAL nem a pausa por atraso, {@code acesso_desativado_em}), com pasta vigente ({@link PastaVigente}) que ainda não venceu (`fim >= hoje`), de consultoria não suspensa (BLOQUEADA/CANCELADA), com aparelho
 * registrado e com o último registro de treino (a mesma fonte do painel: {@code max(execucao_serie.data)}) anterior a
 * {@code hoje - dias}. Quem nunca registrou fica de fora: é onboarding (ainda não começou), não sumiço.
 * <p>
 * Um aviso por sumiço: a reserva em {@code reengajamento_aviso} ({@code (aluno, último registro)} único) vem antes do envio, e
 * é liberada se o push não chegou a nenhum aparelho (tenta de novo na próxima rodada). O envio é fora de transação. Falha de um
 * aluno não derruba os outros. Log só com contagens.
 */
@Component
public class RotinaDeReengajamento {

    private static final Logger LOG = LoggerFactory.getLogger(RotinaDeReengajamento.class);

    /** O que uma rodada fez (só contagens). {@code executou} falso = push desligado, nada foi feito. */
    public record Resultado(boolean executou, int enviados, int naoEntregues, int falhas) {
        static final Resultado NADA = new Resultado(false, 0, 0, 0);
    }

    /** {@code corpo} leva o primeiro nome do aluno: fora do {@code toString}. */
    record Candidato(UUID alunoId, UUID usuarioId, LocalDate ultimoRegistro, String corpo) {
        @Override
        public String toString() {
            return "Candidato[" + alunoId + "]";
        }
    }

    private final ConsultoriaRepository consultorias;
    private final ReengajamentoConfiguracaoRepository configuracoes;
    private final AlunoRepository alunos;
    private final ExecucaoSerieRepository execucoes;
    private final RegistroCardioRepository cardios;
    private final PastaVigente pastaVigente;
    private final AvisosDeReengajamento avisos;
    private final PushDeReengajamento push;
    private final PushService sino;
    private final ContaLocalRepositorio contas;
    private final TransactionTemplate transacao;
    private final TransactionTemplate leitura;
    private final boolean agendado;
    private final PoliticaDeAcesso politica;

    public RotinaDeReengajamento(ConsultoriaRepository consultorias, ReengajamentoConfiguracaoRepository configuracoes,
                                 AlunoRepository alunos, ExecucaoSerieRepository execucoes, PastaVigente pastaVigente,
                                 AvisosDeReengajamento avisos, PushDeReengajamento push, PushService sino,
                                 ContaLocalRepositorio contas, RegistroCardioRepository cardios,
                                 PlatformTransactionManager transacoes, PoliticaDeAcesso politica,
                                 @Value("${treinos.reengajamento.agendado:true}") boolean agendado) {
        this.politica = politica;
        this.cardios = cardios;
        this.consultorias = consultorias;
        this.configuracoes = configuracoes;
        this.alunos = alunos;
        this.execucoes = execucoes;
        this.pastaVigente = pastaVigente;
        this.avisos = avisos;
        this.push = push;
        this.sino = sino;
        this.contas = contas;
        this.transacao = new TransactionTemplate(transacoes);
        this.leitura = new TransactionTemplate(transacoes);
        this.leitura.setReadOnly(true);
        this.agendado = agendado;
    }

    /** A rotina das 10h; os testes a desligam ({@code treinos.reengajamento.agendado=false}) e chamam {@link #rodar} à mão. */
    @Scheduled(cron = "0 0 10 * * *", zone = Fuso.ID)
    public void rodarDiariamente() {
        if (!agendado) {
            return;
        }
        try {
            Resultado r = rodar(LocalDate.now(Fuso.BRASILIA));
            if (r.enviados() + r.naoEntregues() + r.falhas() > 0) {
                LOG.info("Reengajamento: {} enviados, {} não entregues, {} falhas.", r.enviados(), r.naoEntregues(), r.falhas());
            }
        } catch (RuntimeException e) {
            LOG.warn("Reengajamento falhou ({}).", e.getClass().getSimpleName());
        }
    }

    /** Uma rodada no dia {@code hoje} (de Brasília). Push desligado = não faz nada (nem reserva). */
    public Resultado rodar(LocalDate hoje) {
        if (!push.habilitado()) {
            return Resultado.NADA;
        }
        int enviados = 0;
        int naoEntregues = 0;
        int falhas = 0;
        for (Consultoria c : consultorias.findAll()) {
            if (suspensa(c)) {
                continue;
            }
            List<Candidato> candidatos;
            try {
                candidatos = TenantContext.executarComo(c.getId(), () -> leitura.execute(s -> candidatos(c, hoje)));
            } catch (RuntimeException e) {
                LOG.warn("Reengajamento: uma consultoria não foi lida ({}).", e.getClass().getSimpleName());
                falhas++;
                continue;
            }
            for (Candidato a : candidatos == null ? List.<Candidato>of() : candidatos) {
                boolean reservou = false;
                boolean entregue = false;
                try {
                    Boolean reservado = transacao.execute(s -> avisos.reservar(c.getId(), a.alunoId(), a.ultimoRegistro(), Instant.now()));
                    if (!Boolean.TRUE.equals(reservado)) {
                        continue;
                    }
                    reservou = true;
                    entregue = push.enviar(c.getId(), a.usuarioId(), a.corpo());
                    if (entregue) {
                        enviados++;
                        // Só o que chegou (o sumiço é a chave): a falha que solta a reserva não deixa aviso no sino.
                        transacao.executeWithoutResult(s -> sino.registrarNoSino(c.getId(), a.alunoId(), TipoDePush.REENGAJAMENTO,
                                a.alunoId() + ":" + a.ultimoRegistro()));
                    } else {
                        transacao.executeWithoutResult(s -> avisos.liberar(c.getId(), a.alunoId(), a.ultimoRegistro()));
                        naoEntregues++;
                    }
                } catch (RuntimeException e) {
                    LOG.warn("Reengajamento: um aluno não foi avisado ({}).", e.getClass().getSimpleName());
                    falhas++;
                    if (reservou && !entregue) {
                        // Exceção antes de saber se chegou: solta a reserva (melhor esforço), senão o painel mostraria um aviso que não saiu.
                        liberarSemFalhar(c.getId(), a);
                    }
                }
            }
        }
        return new Resultado(true, enviados, naoEntregues, falhas);
    }

    /** Consultoria suspensa ({@link ContaLocalRepositorio#suspensaSql}, inclusive com o teste encerrado) não manda push. */
    private boolean suspensa(Consultoria c) {
        try {
            return contas.suspensa(c.getId());
        } catch (RuntimeException e) {
            LOG.warn("Reengajamento: direitos de uma consultoria não lidos ({}).", e.getClass().getSimpleName());
            return true; // na dúvida, não envia
        }
    }

    private void liberarSemFalhar(UUID consultoriaId, Candidato a) {
        try {
            transacao.executeWithoutResult(s -> avisos.liberar(consultoriaId, a.alunoId(), a.ultimoRegistro()));
        } catch (RuntimeException e) {
            LOG.warn("Reengajamento: reserva não liberada ({}).", e.getClass().getSimpleName());
        }
    }

    /** Lê dentro da consultoria ({@code @TenantId}): filtros baratos e o último registro em lote antes da pasta vigente (por aluno). */
    private List<Candidato> candidatos(Consultoria c, LocalDate hoje) {
        Optional<ReengajamentoConfiguracao> config = configuracoes.daConsultoria().filter(ReengajamentoConfiguracao::isLigado);
        if (config.isEmpty()) {
            return List.of();
        }
        LocalDate limite = hoje.minusDays(config.get().getDias());
        List<Aluno> elegiveis = politica.comAcesso(alunos.ativosDoEscopo(null).stream()
                .filter(a -> !a.isAnonimizado() && a.getUsuarioId() != null && a.getAcessoDesativadoEm() == null)
                .toList());
        if (elegiveis.isEmpty()) {
            return List.of();
        }
        Map<UUID, LocalDate> ultimo = new HashMap<>();
        List<UUID> ids = elegiveis.stream().map(Aluno::getId).toList();
        execucoes.ultimoRegistro(ids).forEach(u -> ultimo.put(u.alunoId(), u.data()));
        // O cardio por conta própria adia o aviso de quem já treinou (28/12); quem nunca lançou série segue de fora.
        cardios.ultimoAvulso(ids).forEach(r -> ultimo.computeIfPresent(r.alunoId(), (id, dia) -> r.data().isAfter(dia) ? r.data() : dia));
        String texto = config.get().getTexto();
        return elegiveis.stream()
                // Nunca registrou (sem último registro): onboarding, não sumiço; fica de fora.
                .filter(a -> ultimo.get(a.getId()) != null && ultimo.get(a.getId()).isBefore(limite))
                .filter(a -> push.temToken(c.getId(), a.getUsuarioId()))
                .filter(a -> pastaVigente.ativa(a.getId()).filter(p -> p.getFim() == null || !p.getFim().isBefore(hoje)).isPresent())
                .map(a -> new Candidato(a.getId(), a.getUsuarioId(), ultimo.get(a.getId()),
                        TextoDoReengajamento.montar(texto, a.getNome(), c.getNome())))
                .toList();
    }
}
