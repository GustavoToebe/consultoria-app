package br.com.treinos.api.automacoes;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.automacoes.CandidatosDaAutomacao.Candidato;
import br.com.treinos.api.automacoes.EntregaDeAutomacao.Motivo;
import br.com.treinos.api.automacoes.EntregaDeAutomacao.Situacao;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.conta.ContaLocalRepositorio;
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

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * A rotina das Automações (a cada 15 min, horário de Brasília). Só as regras ligadas fazem algo. Para cada uma: cancela o aviso
 * pendente que deixou de valer e, da hora da regra até as 21h (fora disso é silêncio), grava uma entrega por ocorrência, na mesma
 * transação do item do sino. {@code AUTOMATICO} já vai ao aluno; {@code REVISAR} espera o treinador. O push (genérico) sai depois
 * do commit; a mensagem no app não depende dele. Uma transação por regra: a falha de uma não derruba as outras. Log só com contagens.
 */
@Component
public class RotinaDeAutomacoes {

    private static final Logger LOG = LoggerFactory.getLogger(RotinaDeAutomacoes.class);

    static final int HORA_MINIMA = 8;
    static final int FIM_DO_DIA = 21;

    public record Resultado(int enviadas, int paraRevisar, int falhas) {
    }

    private final ConsultoriaRepository consultorias;
    private final ContaLocalRepositorio contas;
    private final RegraDeAutomacaoRepository regras;
    private final EntregaDeAutomacaoRepository entregas;
    private final AutomacoesRepositorio gravacao;
    private final CandidatosDaAutomacao candidatos;
    private final AvisosDaEquipe equipe;
    private final PushService sino;
    private final PushDeReengajamento push;
    private final TransactionTemplate transacao;
    private final boolean agendado;

    RotinaDeAutomacoes(ConsultoriaRepository consultorias, ContaLocalRepositorio contas, RegraDeAutomacaoRepository regras,
                       EntregaDeAutomacaoRepository entregas, AutomacoesRepositorio gravacao, CandidatosDaAutomacao candidatos,
                       AvisosDaEquipe equipe, PushService sino, PushDeReengajamento push, PlatformTransactionManager transacoes,
                       @Value("${treinos.automacoes.agendado:true}") boolean agendado) {
        this.consultorias = consultorias;
        this.contas = contas;
        this.regras = regras;
        this.entregas = entregas;
        this.gravacao = gravacao;
        this.candidatos = candidatos;
        this.equipe = equipe;
        this.sino = sino;
        this.push = push;
        this.transacao = new TransactionTemplate(transacoes);
        this.agendado = agendado;
    }

    /** Fora de 8h às 21h não se avisa o celular de ninguém. */
    static boolean emHorario(int hora) {
        return hora >= HORA_MINIMA && hora < FIM_DO_DIA;
    }

    /** Os testes a desligam ({@code treinos.automacoes.agendado=false}) e chamam {@link #rodar} à mão. */
    @Scheduled(cron = "0 */15 * * * *", zone = Fuso.ID)
    public void rodarAgendado() {
        if (!agendado) {
            return;
        }
        try {
            Resultado r = rodar(LocalDateTime.now(Fuso.BRASILIA));
            if (r.enviadas() + r.paraRevisar() + r.falhas() > 0) {
                LOG.info("Automações: {} enviadas, {} para revisar, {} falhas.", r.enviadas(), r.paraRevisar(), r.falhas());
            }
        } catch (RuntimeException e) {
            LOG.warn("Automações falharam ({}).", e.getClass().getSimpleName());
        }
    }

    /** Uma rodada no instante {@code agora} (de Brasília). */
    public Resultado rodar(LocalDateTime agora) {
        int enviadas = 0;
        int paraRevisar = 0;
        int falhas = 0;
        long inicio = System.nanoTime();
        for (Consultoria c : consultorias.findAll()) {
            List<UUID> ligadas;
            try {
                if (contas.suspensa(c.getId())) {
                    continue;
                }
                ligadas = TenantContext.executarComo(c.getId(), () -> regras.ativas().stream().map(RegraDeAutomacao::getId).toList());
            } catch (RuntimeException e) {
                LOG.warn("Automações: uma consultoria não foi lida ({}).", e.getClass().getSimpleName());
                falhas++;
                continue;
            }
            for (UUID regraId : ligadas) {
                try {
                    List<UUID> celulares = new ArrayList<>();
                    int[] feitas = TenantContext.executarComo(c.getId(),
                            () -> transacao.execute(s -> rodarRegra(c, regraId, agora, celulares)));
                    enviadas += feitas[0];
                    paraRevisar += feitas[1];
                    celulares.forEach(u -> {
                        // A rodada pode atravessar as 21h: a hora é conferida a cada push (a mensagem já está no app).
                        if (emHorario(agora.plusNanos(System.nanoTime() - inicio).getHour())) {
                            push.avisarMensagem(c.getId(), u);
                        }
                    });
                } catch (RuntimeException e) {
                    LOG.warn("Automações: uma regra não rodou ({}).", e.getClass().getSimpleName());
                    falhas++;
                    registrarFalha(c.getId(), regraId);
                }
            }
        }
        return new Resultado(enviadas, paraRevisar, falhas);
    }

    private int[] rodarRegra(Consultoria c, UUID regraId, LocalDateTime agora, List<UUID> celulares) {
        int[] feitas = {0, 0};
        // Primeiro a trava da consultoria: pausar, editar, excluir e anonimizar esperam a regra terminar, e vice-versa.
        if (consultorias.travar(c.getId()).isEmpty()) {
            return feitas;
        }
        RegraDeAutomacao regra = regras.findById(regraId).filter(RegraDeAutomacao::isAtiva).orElse(null);
        if (regra == null) {
            return feitas;
        }
        LocalDate hoje = agora.toLocalDate();
        List<Aluno> publico = candidatos.publico(regra);
        List<Candidato> lista = candidatos.de(regra, publico, hoje);
        cancelarOsQueNaoValem(regra, publico, lista);
        if (agora.getHour() < regra.getHora() || !emHorario(agora.getHour())) {
            return feitas;
        }
        boolean automatico = regra.getModo() == RegraDeAutomacao.Modo.AUTOMATICO;
        for (Candidato candidato : lista) {
            Aluno a = candidato.aluno();
            // Só a ausência que acabou de passar do limite (3 dias de folga para rotina parada): quem entra no público já sumido há
            // tempos (convite aceito tarde, reativado, tag nova) não recebe, e o episódio fica marcado.
            if (automatico && regra.getEvento() == Evento.SEM_TREINO && candidato.dias() > regra.getDias() + 3) {
                gravacao.inserir(c.getId(), regra.getId(), a.getId(), candidato.ocorrencia(), Situacao.IGNORADA, "");
                continue;
            }
            String texto = TextoDaAutomacao.montar(regra.getTexto(), a.getNome(), c.getNome(), candidato.dias());
            UUID entrega = gravacao.inserir(c.getId(), regra.getId(), a.getId(), candidato.ocorrencia(),
                    automatico ? Situacao.ENVIADA : Situacao.PENDENTE, texto);
            if (entrega == null) {
                continue;
            }
            if (!automatico && regra.getEvento() == Evento.PERGUNTA_SEMANAL) {
                gravacao.substituirPendentes(c.getId(), regra.getId(), a.getId(), entrega);
            }
            if (automatico) {
                sino.registrarNoSino(c.getId(), a.getId(), TipoDePush.MENSAGEM, entrega.toString());
                celulares.add(a.getUsuarioId());
                feitas[0]++;
            } else {
                equipe.paraRevisar(c.getId(), a.getResponsavelId(), regra.getId() + ":" + hoje);
                feitas[1]++;
            }
        }
        gravacao.limparFalha(c.getId(), regra.getId());
        return feitas;
    }

    /** Em transação própria (a da regra foi desfeita). O painel mostra e a próxima rodada tenta de novo. */
    private void registrarFalha(UUID consultoriaId, UUID regraId) {
        try {
            transacao.executeWithoutResult(s -> gravacao.falhou(consultoriaId, regraId));
        } catch (RuntimeException e) {
            LOG.warn("Automações: a falha não foi anotada ({}).", e.getClass().getSimpleName());
        }
    }

    /** Voltou a treinar, saiu do público ou perdeu o acesso: o aviso pendente sai da fila. */
    private void cancelarOsQueNaoValem(RegraDeAutomacao regra, List<Aluno> publico, List<Candidato> lista) {
        Set<UUID> noPublico = publico.stream().map(Aluno::getId).collect(Collectors.toSet());
        Set<String> episodios = lista.stream().map(x -> x.aluno().getId() + "|" + x.ocorrencia()).collect(Collectors.toSet());
        entregas.findByRegraIdAndSituacao(regra.getId(), Situacao.PENDENTE).forEach(e -> {
            if (!noPublico.contains(e.getAlunoId())) {
                e.cancelar(candidatos.porQueSaiu(e.getAlunoId()));
            } else if (regra.getEvento() == Evento.SEM_TREINO && !episodios.contains(e.getAlunoId() + "|" + e.getOcorrencia())) {
                e.cancelar(Motivo.VOLTOU_A_TREINAR);
            }
        });
    }
}
