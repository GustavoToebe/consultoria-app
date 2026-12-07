package br.com.treinos.api.atencao;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

/**
 * A regra "Pagamento atrasado" ({@link TipoDeRegra#PAGAMENTO_ATRASADO}) para a rotina do financeiro que manda o push
 * {@code COBRANCA_ATRASADA} ({@code pagamentos.AvisoDeCobrancaAtrasada}): só a leitura da regra e da exceção do aluno (V114), sem
 * nada de cobrança aqui. Vale só com a chave {@code TREINOS_REGRAS_ATENCAO_HABILITADO} e a regra ligada (nasce desligada). Quem chama
 * está dentro da consultoria ({@code TenantContext}) e de uma transação.
 */
@Component
public class PagamentoAtrasadoAtencao {

    /** A regra ligada da consultoria: o id (para a exceção) e os dias. */
    public record Vigente(UUID regraId, int dias) { }

    private final RegrasAtencaoProperties propriedades;
    private final RegraDeAtencaoRepository regras;
    private final ExcecaoDoAlunoRepository excecoes;

    public PagamentoAtrasadoAtencao(RegrasAtencaoProperties propriedades, RegraDeAtencaoRepository regras,
            ExcecaoDoAlunoRepository excecoes) {
        this.propriedades = propriedades;
        this.regras = regras;
        this.excecoes = excecoes;
    }

    /** A regra ligada na consultoria do contexto; vazio com a chave ou a regra desligada. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Vigente> vigente() {
        if (!propriedades.habilitado()) {
            return Optional.empty();
        }
        return regras.findByTipoAndAtivaTrue(TipoDeRegra.PAGAMENTO_ATRASADO).filter(r -> r.getLimite() != null)
                .map(r -> new Vigente(r.getId(), r.getLimite().intValue()));
    }

    /** Os dias que valem para o aluno: os da exceção dele, os da regra sem exceção; vazio se a exceção desligou a regra para ele. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Integer> diasPara(Vigente regra, UUID alunoId) {
        Optional<ExcecaoDoAluno> excecao = excecoes.findByAlunoIdAndRegraId(alunoId, regra.regraId());
        if (excecao.isEmpty()) {
            return Optional.of(regra.dias());
        }
        ExcecaoDoAluno e = excecao.get();
        return e.isAtiva() && e.getLimite() != null ? Optional.of(e.getLimite().intValue()) : Optional.empty();
    }
}
