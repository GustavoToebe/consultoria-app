package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.dominioemail.RemetenteProprio;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.push.PushService;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * A pausa automática do acesso por atraso (opção da consultoria, desligada por padrão; a exceção OPCIONAL à regra "pagamento
 * atrasado nunca bloqueia"). Rotina diária às 9h de Brasília, só com o financeiro ligado, uma consultoria por vez e só as com
 * {@code pausaAutomaticaLigada}. Para cada aluno ativo, com acesso, com o acesso normal e sem a exceção "nunca pausar", conta pela
 * cobrança ABERTA vencida mais antiga ({@link RegraDaPausaAutomatica}; a mensalidade cobrada pela Kiwify nunca conta):
 * <ul>
 * <li>sem aviso que valha ({@link RegraDaPausaAutomatica#avisoVale}: o vencido é apagado e refeito) e a 3 dias ou menos do
 * limite (ou já além dele, se a opção foi ligada tarde): grava o marco
 * {@code PAUSA_AVISO_PREVIO} da cobrança (em {@code aviso_de_atraso}) e, com o e-mail do app ligado e um endereço que
 * sirva, manda o aviso ({@link AvisoPrevioDaPausa}) depois do commit. O marco vale também sem e-mail: o "Meu plano" do aluno
 * mostra o aviso na leitura;</li>
 * <li>com o aviso dado num dia ANTERIOR ao de hoje e chegada a pausa efetiva ({@code max(limite, dia do aviso + 3)}): pausa pelo
 * mesmo update da pausa manual ({@code AlunoRepository.pausarAcessoPorAtraso}, motivo ATRASO, só com o acesso normal), se esta
 * cobrança ainda não pausou o aluno uma vez (o "Reativar acesso" do treinador não é desfeito no dia seguinte). Grava o marco
 * {@code PAUSA_APLICADA}, audita como o Sistema e, na mesma transação, deixa o push {@code ACESSO_PAUSADO} a quem vê o financeiro
 * do aluno ({@code PushService.enfileirarAcessoPausado}: o responsável com o Financeiro, senão os administradores).</li>
 * </ul>
 * Quitar reativa sozinho ({@code PagamentosDoAluno.reativarSeQuitou}). Um aluno por transação, com a trava dele (a primeira da
 * ordem do financeiro); falha num aluno não derruba os outros. Nada de nome, valor, endereço ou id em log: só contagens e a classe.
 */
@Component
@EnableConfigurationProperties(PausaAutomaticaProperties.class)
public class PausaAutomaticaDeAcesso {

    private static final Logger LOG = LoggerFactory.getLogger(PausaAutomaticaDeAcesso.class);
    static final String RESUMO_PAUSADO = "Pausou o acesso do aluno automaticamente por atraso.";

    /** O que uma rodada fez (só contagens). {@code executou} falso = financeiro desligado. */
    public record Resultado(boolean executou, int avisos, int emails, int pausas, int falhas) {

        static final Resultado NADA = new Resultado(false, 0, 0, 0, 0);

        Resultado mais(Resultado o) {
            return new Resultado(executou, avisos + o.avisos, emails + o.emails, pausas + o.pausas, falhas + o.falhas);
        }
    }

    /** O que coube a um aluno: avisou (com o e-mail a mandar, ou nulo), pausou ou nada. */
    private record Passo(boolean avisou, EnviadorDeEmail.Mensagem email, boolean pausou) {

        static final Passo NADA = new Passo(false, null, false);
    }

    private final GeracaoRepositorio consultorias;
    private final PausaAutomaticaRepositorio candidatos;
    private final ConfiguracaoDeLembretesRepository configuracoes;
    private final CobrancaAlunoRepository cobrancas;
    private final AvisoDeAtrasoRepository avisos;
    private final AlunoRepository alunos;
    private final AvisoPrevioDaPausa avisoPrevio;
    private final CobrancaAutomatica automatica;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final Auditoria auditoria;
    private final PushService push;
    private final PagamentosProperties pagamentos;
    private final br.com.treinos.api.conta.ContaLocalRepositorio contas;
    private final PausaAutomaticaProperties propriedades;
    private final TransactionTemplate transacao;

    PausaAutomaticaDeAcesso(GeracaoRepositorio consultorias, PausaAutomaticaRepositorio candidatos,
                            ConfiguracaoDeLembretesRepository configuracoes, CobrancaAlunoRepository cobrancas,
                            AvisoDeAtrasoRepository avisos, AlunoRepository alunos, AvisoPrevioDaPausa avisoPrevio,
                            CobrancaAutomatica automatica, ObjectProvider<EnviadorDeEmail> emails, Auditoria auditoria, PushService push,
                            PagamentosProperties pagamentos, br.com.treinos.api.conta.ContaLocalRepositorio contas,
                            PausaAutomaticaProperties propriedades, PlatformTransactionManager transacoes) {
        this.contas = contas;
        this.consultorias = consultorias;
        this.candidatos = candidatos;
        this.configuracoes = configuracoes;
        this.cobrancas = cobrancas;
        this.avisos = avisos;
        this.alunos = alunos;
        this.avisoPrevio = avisoPrevio;
        this.automatica = automatica;
        this.emails = emails;
        this.auditoria = auditoria;
        this.push = push;
        this.pagamentos = pagamentos;
        this.propriedades = propriedades;
        this.transacao = new TransactionTemplate(transacoes);
    }

    @Scheduled(cron = "0 0 9 * * *", zone = Fuso.ID)
    void rodarAgendado() {
        if (!Boolean.TRUE.equals(propriedades.agendada())) {
            return;
        }
        try {
            Resultado r = rodarSeLigado(LocalDate.now(Fuso.BRASILIA));
            if (r.avisos() + r.pausas() + r.falhas() > 0) {
                LOG.info("Pausa automática: {} avisos ({} e-mails), {} pausas, {} falhas.", r.avisos(), r.emails(), r.pausas(),
                        r.falhas());
            }
        } catch (RuntimeException e) {
            LOG.warn("Pausa automática falhou ({}).", e.getClass().getSimpleName());
        }
    }

    /** Com o financeiro desligado não faz nada. */
    public Resultado rodarSeLigado(LocalDate hoje) {
        if (!pagamentos.habilitado()) {
            return Resultado.NADA;
        }
        Resultado total = new Resultado(true, 0, 0, 0, 0);
        // shortcut: lê a configuração de cada consultoria (uma consulta por consultoria por dia); filtrar no banco se pesar.
        for (UUID consultoriaId : consultorias.consultoriasDaRotina()) {
            total = total.mais(rodarNa(consultoriaId, hoje));
        }
        return total;
    }

    /**
     * Uma rodada só numa consultoria, com {@code hoje} (Brasília); opção desligada ou teste grátis encerrado = nada: sem o aviso
     * prévio (que é cobrança ao aluno) também não há pausa.
     */
    public Resultado rodarNa(UUID consultoriaId, LocalDate hoje) {
        RegraDaPausaAutomatica.Opcoes opcoes = TenantContext.executarComo(consultoriaId, () -> transacao.execute(s ->
                configuracoes.daConsultoria().map(ConfiguracaoDeLembretes::opcoes).orElse(RegraDaPausaAutomatica.Opcoes.PADRAO)));
        if (opcoes == null || !opcoes.pausaAutomaticaLigada() || contas.testeEncerrado(consultoriaId)) {
            return new Resultado(true, 0, 0, 0, 0);
        }
        // A mais antiga vencida decide: só interessa quem tem alguma vencida que já entrou na janela do aviso prévio (aviso tardio e
        // pausa efetiva caem depois dela, então a mesma busca serve).
        LocalDate ate = hoje.minusDays(Math.max(1, opcoes.pausaAutomaticaDias() - RegraDaPausaAutomatica.DIAS_DO_AVISO_PREVIO));
        List<UUID> ids = TenantContext.executarComo(consultoriaId, () -> transacao.execute(s ->
                candidatos.candidatos(CobrancaAluno.Situacao.ABERTA, ate)));
        EnviadorDeEmail enviador = emails.getIfAvailable();
        int avisados = 0;
        int enviados = 0;
        int pausados = 0;
        int falhas = 0;
        for (UUID alunoId : ids == null ? List.<UUID>of() : ids) {
            Passo passo;
            try {
                passo = TenantContext.executarComo(consultoriaId, () -> transacao.execute(s ->
                        processar(consultoriaId, alunoId, opcoes.pausaAutomaticaDias(), hoje, enviador != null)));
            } catch (RuntimeException e) {
                falhas++;
                LOG.warn("Pausa automática não concluída para um aluno ({}).", e.getClass().getSimpleName());
                continue;
            }
            if (passo == null) {
                continue;
            }
            avisados += passo.avisou() ? 1 : 0;
            pausados += passo.pausou() ? 1 : 0;
            if (passo.email() != null && enviar(enviador, passo.email())) {
                enviados++;
            }
        }
        return new Resultado(true, avisados, enviados, pausados, falhas);
    }

    private Passo processar(UUID consultoriaId, UUID alunoId, int dias, LocalDate hoje, boolean comEmail) {
        Aluno aluno = alunos.buscarParaAlterar(alunoId).orElse(null);
        // Relido sob a trava: inativar, desativar, pausar à mão ou marcar a exceção depois da lista vencem.
        if (aluno == null || !aluno.isAtivo() || aluno.isAnonimizado() || aluno.getUsuarioId() == null
                || aluno.getAcessoDesativadoMotivo() != null || aluno.isPausaAutomaticaNunca()) {
            return Passo.NADA;
        }
        List<CobrancaAluno> abertas = cobrancas.findByAlunoIdAndSituacaoOrderByVencimentoAscIdAsc(alunoId,
                CobrancaAluno.Situacao.ABERTA);
        Optional<CobrancaAluno> maisAntiga = RegraDaPausaAutomatica.maisAntigaVencida(abertas,
                automatica.contratacoesAutomaticas(abertas), hoje);
        if (maisAntiga.isEmpty()) {
            return Passo.NADA;
        }
        CobrancaAluno cobranca = maisAntiga.get();
        // A cobrança que já pausou uma vez não pausa nem avisa de novo (o "Reativar acesso" do treinador vale).
        if (avisos.existsByCobrancaIdAndMarco(cobranca.getId(), AvisoDeAtraso.PAUSA_APLICADA)) {
            return Passo.NADA;
        }
        LocalDate pausaEm = RegraDaPausaAutomatica.pausaEm(cobranca.getVencimento(), dias);
        Optional<LocalDate> marcado = avisos.findByCobrancaIdAndMarco(cobranca.getId(), AvisoDeAtraso.PAUSA_AVISO_PREVIO)
                .map(a -> a.getCriadoEm().atZone(Fuso.BRASILIA).toLocalDate());
        // O aviso vencido (o prazo mudou depois dele ou a pausa ficou parada) conta como se não houvesse.
        Optional<LocalDate> diaDoAviso = marcado.filter(d -> RegraDaPausaAutomatica.avisoVale(hoje, pausaEm, d));
        if (diaDoAviso.isPresent()) {
            if (!RegraDaPausaAutomatica.pausaDevida(hoje, pausaEm, diaDoAviso.get())) {
                return Passo.NADA;
            }
            Instant quando = Instant.now().truncatedTo(ChronoUnit.MICROS);
            if (alunos.pausarAcessoPorAtraso(consultoriaId, alunoId, quando) == 0) {
                return Passo.NADA;
            }
            avisos.saveAndFlush(new AvisoDeAtraso(cobranca.getId(), alunoId, AvisoDeAtraso.PAUSA_APLICADA, Instant.now()));
            auditoria.registrarDoSistema(consultoriaId, "ALUNO_ACESSO_PAUSADO_AUTOMATICAMENTE", "ALUNO", alunoId, RESUMO_PAUSADO);
            push.enfileirarAcessoPausado(consultoriaId, alunoId);
            return new Passo(false, null, true);
        }
        if (!RegraDaPausaAutomatica.avisoDevido(hoje, pausaEm)) {
            return Passo.NADA;
        }
        if (marcado.isPresent()) {
            avisos.deleteByCobrancaIdAndMarco(cobranca.getId(), AvisoDeAtraso.PAUSA_AVISO_PREVIO);
            avisos.flush(); // o flush põe INSERT antes de DELETE: sem ele o marco novo bate no UNIQUE do antigo
        }
        // O marco antes do envio: repetir a rodada (ou duas instâncias, em série pela trava do aluno) nunca manda outro e-mail.
        // O dia do marco é o de hoje (Brasília): a pausa efetiva conta dele.
        avisos.saveAndFlush(new AvisoDeAtraso(cobranca.getId(), alunoId, AvisoDeAtraso.PAUSA_AVISO_PREVIO, Instant.now()));
        int diasRestantes = RegraDaPausaAutomatica.diasRestantes(hoje, RegraDaPausaAutomatica.pausaEfetiva(pausaEm, hoje));
        EnviadorDeEmail.Mensagem email = comEmail ? avisoPrevio.preparar(aluno, cobranca, diasRestantes).orElse(null) : null;
        return new Passo(true, email, false);
    }

    /**
     * Fora de transação. shortcut: no máximo uma tentativa (o marco já foi gravado e o "Meu plano" mostra o aviso); uma fila com
     * novas tentativas, como a dos lembretes, se a falha do provedor virar problema. Só a classe do erro vai ao log.
     */
    private static boolean enviar(EnviadorDeEmail enviador, EnviadorDeEmail.Mensagem email) {
        try {
            RemetenteProprio.enviar(enviador, email);
            return true;
        } catch (RuntimeException e) {
            LOG.warn("Aviso prévio da pausa não enviado ({}).", e.getClass().getSimpleName());
            return false;
        }
    }
}
