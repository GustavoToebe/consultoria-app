package br.com.treinos.api.reengajamento;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import jakarta.validation.constraints.NotNull;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.Optional;

/**
 * A configuração do reengajamento automático da consultoria (desligado por padrão, 7 dias, texto padrão). Cria ou altera como os
 * lembretes de cobrança: sem linha, {@code versao} preenchida é 409; com linha, a versão é obrigatória e conferida. Auditoria de
 * resumo fixo (sem o texto) só quando algo muda.
 */
@Service
public class ReengajamentoService {

    public static final int DIAS_PADRAO = 7;
    public static final java.util.Set<Integer> DIAS_PERMITIDOS = java.util.Set.of(3, 7, 14);

    public record ConfiguracaoRequest(@NotNull Boolean ligado, @NotNull Integer dias, @NotNull String texto, Long versao) { }

    public record ConfiguracaoResponse(boolean ligado, int dias, String texto, Long versao) { }

    private final ReengajamentoConfiguracaoRepository configuracoes;
    private final Auditoria auditoria;

    public ReengajamentoService(ReengajamentoConfiguracaoRepository configuracoes, Auditoria auditoria) {
        this.configuracoes = configuracoes;
        this.auditoria = auditoria;
    }

    /** Sem linha: os padrões (desligado), sem criar nada. */
    @Transactional(readOnly = true)
    public ConfiguracaoResponse obter() {
        return configuracoes.daConsultoria().map(ReengajamentoService::resposta)
                .orElse(new ConfiguracaoResponse(false, DIAS_PADRAO, TextoDoReengajamento.PADRAO, null));
    }

    @Transactional
    public ConfiguracaoResponse salvar(ConfiguracaoRequest r) {
        String texto = r.texto().strip();
        validar(r.dias(), texto);
        Optional<ReengajamentoConfiguracao> existente = configuracoes.daConsultoria();
        Instant agora = Instant.now();
        ReengajamentoConfiguracao gravada;
        boolean mudou;
        try {
            if (existente.isEmpty()) {
                if (r.versao() != null) {
                    throw conflito();
                }
                gravada = configuracoes.saveAndFlush(new ReengajamentoConfiguracao(r.ligado(), r.dias(), texto, agora));
                mudou = true;
            } else {
                gravada = existente.get();
                if (r.versao() == null || !r.versao().equals(gravada.getVersao())) {
                    throw conflito();
                }
                mudou = gravada.alterar(r.ligado(), r.dias(), texto, agora);
                gravada = configuracoes.saveAndFlush(gravada);
            }
        } catch (DataIntegrityViolationException | ObjectOptimisticLockingFailureException e) {
            // Duas criações ao mesmo tempo batem no único da consultoria; duas edições da mesma versão, no @Version.
            throw conflito();
        }
        if (mudou) {
            auditoria.registrarEvento("REENGAJAMENTO_CONFIGURADO", "REENGAJAMENTO", gravada.getId(),
                    "Configurou o reengajamento automático.");
        }
        return resposta(gravada);
    }

    /**
     * 400 {@code REENGAJAMENTO_INVALIDO} com a mensagem do problema (contrato combinado com o app, como o {@code dias} do painel;
     * a mensagem nunca repete o texto). Os dias são só 3, 7 ou 14: o token de push some com 30 dias sem uso, então um limite maior alcançaria poucos alunos (decisão do Gustavo, 05/12).
     */
    private static void validar(int dias, String texto) {
        if (!DIAS_PERMITIDOS.contains(dias)) {
            throw new BadRequestException("Use 3, 7 ou 14 dias.", "REENGAJAMENTO_INVALIDO");
        }
        String problema = TextoDoReengajamento.problema(texto);
        if (problema != null) {
            throw new BadRequestException(problema, "REENGAJAMENTO_INVALIDO");
        }
    }

    private static ConflictException conflito() {
        return new ConflictException("Outra pessoa ou aba alterou o reengajamento. Recarregue para ver a versão atual.",
                "CONFLITO_EDICAO");
    }

    private static ConfiguracaoResponse resposta(ReengajamentoConfiguracao c) {
        return new ConfiguracaoResponse(c.isLigado(), c.getDias(), c.getTexto(), c.getVersao());
    }
}
