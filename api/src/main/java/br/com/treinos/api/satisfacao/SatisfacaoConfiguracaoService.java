package br.com.treinos.api.satisfacao;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.atencao.AvaliacaoBaixaAtencao;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.AreaDaConfiguracao;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.ConfiguracaoRequest;
import br.com.treinos.api.satisfacao.SatisfacaoDtos.ConfiguracaoResponse;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * A configuração da pesquisa (desligada por padrão; as 5 áreas ligadas). Cria ou altera como o reengajamento: sem linha, {@code versao}
 * preenchida é 409; com linha, a versão é obrigatória e conferida. Ao <b>ligar</b>, garante a regra de atenção "Avaliação baixa".
 * Auditoria de resumo fixo só quando algo muda.
 */
@Service
public class SatisfacaoConfiguracaoService {

    private final SatisfacaoConfiguracaoRepository configuracoes;
    private final AvaliacaoBaixaAtencao avaliacaoBaixa;
    private final Auditoria auditoria;

    public SatisfacaoConfiguracaoService(SatisfacaoConfiguracaoRepository configuracoes, AvaliacaoBaixaAtencao avaliacaoBaixa,
                                         Auditoria auditoria) {
        this.configuracoes = configuracoes;
        this.avaliacaoBaixa = avaliacaoBaixa;
        this.auditoria = auditoria;
    }

    /** Sem linha: desligada, com as áreas ligadas, sem criar nada. */
    @Transactional(readOnly = true)
    public ConfiguracaoResponse obter() {
        return configuracoes.daConsultoria().map(SatisfacaoConfiguracaoService::resposta)
                .orElse(new ConfiguracaoResponse(false, areas(List.of()), null));
    }

    /** A pesquisa está ligada na consultoria da sessão. Dentro de uma transação. */
    @Transactional(readOnly = true)
    public boolean ligada() {
        return configuracoes.daConsultoria().filter(SatisfacaoConfiguracao::isLigada).isPresent();
    }

    /** As áreas ligadas, na ordem fixa. Dentro de uma transação. */
    @Transactional(readOnly = true)
    public List<AreaDeSatisfacao> areasAtivas() {
        List<String> desligadas = configuracoes.daConsultoria().map(SatisfacaoConfiguracao::getAreasDesligadas).orElse(List.of());
        return java.util.Arrays.stream(AreaDeSatisfacao.values()).filter(a -> !desligadas.contains(a.name())).toList();
    }

    @Transactional
    public ConfiguracaoResponse salvar(ConfiguracaoRequest r) {
        List<String> desligadas = desligadas(r.areas());
        Optional<SatisfacaoConfiguracao> existente = configuracoes.daConsultoria();
        Instant agora = Instant.now();
        SatisfacaoConfiguracao gravada;
        boolean mudou;
        boolean passouALigar;
        try {
            if (existente.isEmpty()) {
                if (r.versao() != null) {
                    throw conflito();
                }
                gravada = configuracoes.saveAndFlush(new SatisfacaoConfiguracao(r.ligada(), desligadas, agora));
                mudou = true;
                passouALigar = r.ligada();
            } else {
                gravada = existente.get();
                if (r.versao() == null || !r.versao().equals(gravada.getVersao())) {
                    throw conflito();
                }
                passouALigar = r.ligada() && !gravada.isLigada();
                mudou = gravada.alterar(r.ligada(), desligadas, agora);
                gravada = configuracoes.saveAndFlush(gravada);
            }
        } catch (DataIntegrityViolationException | ObjectOptimisticLockingFailureException e) {
            throw conflito();
        }
        if (passouALigar) {
            avaliacaoBaixa.garantirRegra();
        }
        if (mudou) {
            auditoria.registrarEvento("SATISFACAO_CONFIGURADA", "SATISFACAO", gravada.getId(), "Configurou a pesquisa de satisfação.");
        }
        return resposta(gravada);
    }

    /** Cada uma das 5 áreas exatamente uma vez; código desconhecido ou repetido é 422. Devolve os códigos desligados, na ordem fixa. */
    private static List<String> desligadas(List<AreaDaConfiguracao> pedidas) {
        List<ApiError.FieldError> problemas = new ArrayList<>();
        Set<String> vistas = new HashSet<>();
        Set<String> ligadas = new HashSet<>();
        for (int i = 0; i < pedidas.size(); i++) {
            AreaDaConfiguracao a = pedidas.get(i);
            if (AreaDeSatisfacao.ler(a.codigo()).isEmpty()) {
                problemas.add(new ApiError.FieldError("areas[" + i + "].codigo", "Área desconhecida."));
            } else if (!vistas.add(a.codigo())) {
                problemas.add(new ApiError.FieldError("areas[" + i + "].codigo", "A mesma área apareceu duas vezes."));
            } else if (Boolean.TRUE.equals(a.ativa())) {
                ligadas.add(a.codigo());
            }
        }
        if (problemas.isEmpty() && vistas.size() != AreaDeSatisfacao.values().length) {
            problemas.add(new ApiError.FieldError("areas", "Envie as 5 áreas."));
        }
        if (!problemas.isEmpty()) {
            throw new ValidacaoException("Confira as áreas da pesquisa.", "SATISFACAO_CONFIGURACAO_INVALIDA", problemas);
        }
        return java.util.Arrays.stream(AreaDeSatisfacao.values()).map(Enum::name).filter(c -> !ligadas.contains(c)).toList();
    }

    private static List<AreaDaConfiguracao> areas(List<String> desligadas) {
        return java.util.Arrays.stream(AreaDeSatisfacao.values())
                .map(a -> new AreaDaConfiguracao(a.name(), a.nome(), !desligadas.contains(a.name()))).toList();
    }

    private static ConfiguracaoResponse resposta(SatisfacaoConfiguracao c) {
        return new ConfiguracaoResponse(c.isLigada(), areas(c.getAreasDesligadas()), c.getVersao());
    }

    private static ConflictException conflito() {
        return new ConflictException("Outra pessoa ou aba alterou a pesquisa. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
    }
}
