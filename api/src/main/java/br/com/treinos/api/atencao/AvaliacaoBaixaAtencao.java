package br.com.treinos.api.atencao;

import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/**
 * A regra "Avaliação baixa" ({@link TipoDeRegra#NOTA_BAIXA}) da pesquisa de satisfação, no molde da {@link NotaNoTreinoAtencao}: sem
 * pergunta, sem número, fora da atualização. Vale só com a chave {@code TREINOS_REGRAS_ATENCAO_HABILITADO}, a regra ligada na
 * consultoria e sem exceção do aluno que a desligue (V114). Quem decide o que é "baixa" (nota 0 a 6 ou "teve problema") é
 * {@code satisfacao/}; aqui só se confere se a regra vale. Sempre dentro de uma transação, com o {@code TenantContext} da consultoria.
 */
@Component
public class AvaliacaoBaixaAtencao {

    private final RegrasAtencaoProperties propriedades;
    private final RegraDeAtencaoRepository regras;
    private final ExcecaoDoAlunoRepository excecoes;

    public AvaliacaoBaixaAtencao(RegrasAtencaoProperties propriedades, RegraDeAtencaoRepository regras, ExcecaoDoAlunoRepository excecoes) {
        this.propriedades = propriedades;
        this.regras = regras;
        this.excecoes = excecoes;
    }

    /**
     * Ao ligar a pesquisa: cria a regra ligada se a consultoria ainda não tem nenhuma "Avaliação baixa" (ligada ou desligada: quem a
     * desligou nas Regras de atenção não a vê religar). Nada com a chave das regras desligada.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void garantirRegra() {
        if (!propriedades.habilitado() || regras.findAllByOrderByCriadoEmAscIdAsc().stream().anyMatch(r -> r.getTipo() == TipoDeRegra.NOTA_BAIXA)) {
            return;
        }
        regras.saveAndFlush(new RegraDeAtencao(TipoDeRegra.NOTA_BAIXA, null, null, true, Instant.now().truncatedTo(ChronoUnit.MICROS)));
    }

    /** A regra vale para o aluno: chave ligada, regra ligada na consultoria do contexto e sem exceção que a desligue. */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean ligadaPara(UUID alunoId) {
        if (!propriedades.habilitado()) {
            return false;
        }
        RegraDeAtencao regra = regras.findByTipoAndAtivaTrue(TipoDeRegra.NOTA_BAIXA).orElse(null);
        return regra != null && excecoes.findByAlunoIdAndRegraId(alunoId, regra.getId()).filter(e -> !e.isAtiva()).isEmpty();
    }
}
