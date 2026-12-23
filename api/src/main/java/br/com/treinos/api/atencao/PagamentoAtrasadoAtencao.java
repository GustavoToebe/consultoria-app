package br.com.treinos.api.atencao;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * A regra "Pagamento atrasado" ({@link TipoDeRegra#PAGAMENTO_ATRASADO}), sem nada de cobrança aqui. É a mesma opção do cartão
 * "Atraso" dos Lembretes de cobrança (23/12): {@link #aviso} e {@link #definir} a leem e gravam, e o Início a usa por
 * {@link #diasPorAluno}, sem depender da chave. O push {@code COBRANCA_ATRASADA} ({@code pagamentos.AvisoDeCobrancaAtrasada}) só
 * vale com a chave {@code TREINOS_REGRAS_ATENCAO_HABILITADO} e a regra ligada (nasce desligada). Quem chama está dentro da
 * consultoria ({@code TenantContext}) e de uma transação.
 */
@Component
public class PagamentoAtrasadoAtencao {

    /** A regra ligada da consultoria: o id (para a exceção) e os dias. */
    public record Vigente(UUID regraId, int dias) { }

    /** O que o cartão "Atraso" mostra; sem regra, desligado com {@value #DIAS_PADRAO} dias. */
    public record Aviso(boolean ligado, int dias) { }

    private static final int DIAS_PADRAO = 3;

    private final RegrasAtencaoProperties propriedades;
    private final RegraDeAtencaoRepository regras;
    private final ExcecaoDoAlunoRepository excecoes;
    private final ConsultoriaRepository consultorias;
    private final Auditoria auditoria;

    public PagamentoAtrasadoAtencao(RegrasAtencaoProperties propriedades, RegraDeAtencaoRepository regras,
            ExcecaoDoAlunoRepository excecoes, ConsultoriaRepository consultorias, Auditoria auditoria) {
        this.propriedades = propriedades;
        this.regras = regras;
        this.excecoes = excecoes;
        this.consultorias = consultorias;
        this.auditoria = auditoria;
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public Aviso aviso() {
        return regras.findFirstByTipo(TipoDeRegra.PAGAMENTO_ATRASADO)
                .map(r -> new Aviso(r.isAtiva(), r.getLimite() == null ? DIAS_PADRAO : r.getLimite().intValue()))
                .orElse(new Aviso(false, DIAS_PADRAO));
    }

    /**
     * Grava o que o cartão pediu (o nulo mantém o atual), na mesma trava do salvar das Regras de atenção; desligado com os dias
     * padrão e sem regra não cria nada. Devolve se algo mudou. Mudar exige {@code REGRA_ATENCAO_ALTERAR} (403) e criar a regra
     * respeita o teto da tela de Regras (422 {@code REGRA_INVALIDA}).
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public boolean definir(Boolean ligado, Integer dias) {
        if (ligado == null && dias == null) {
            return false;
        }
        if (consultorias.travar(TenantContext.get()).isEmpty()) {
            throw new NaoEncontradoException("Consultoria não encontrada.");
        }
        Aviso atual = aviso();
        boolean novoLigado = ligado != null ? ligado : atual.ligado();
        int novosDias = dias != null ? dias : atual.dias();
        if (novoLigado == atual.ligado() && novosDias == atual.dias()) {
            return false;
        }
        AcessoAtual.exigir("REGRA_ATENCAO_ALTERAR");
        BigDecimal limite = BigDecimal.valueOf(novosDias).setScale(1);
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        Optional<RegraDeAtencao> existente = regras.findFirstByTipo(TipoDeRegra.PAGAMENTO_ATRASADO);
        if (existente.isPresent()) {
            existente.get().alterar(null, limite, novoLigado, agora);
            auditoria.registrarEvento("REGRA_ATENCAO_ALTERADA", "REGRA_ATENCAO", existente.get().getId(),
                    "Alterou uma regra de atenção.");
        } else {
            if (regras.count() >= RegrasDeAtencaoService.TETO) {
                String mensagem = "Você já tem " + RegrasDeAtencaoService.TETO
                        + " regras de atenção, o máximo. Apague uma em Regras de atenção para criar este aviso.";
                throw new ValidacaoException(mensagem, "REGRA_INVALIDA",
                        List.of(new ApiError.FieldError("atrasoAvisoDias", mensagem)));
            }
            RegraDeAtencao nova = regras.save(new RegraDeAtencao(TipoDeRegra.PAGAMENTO_ATRASADO, null, limite, novoLigado, agora));
            auditoria.registrarEvento("REGRA_ATENCAO_CRIADA", "REGRA_ATENCAO", nova.getId(), "Criou uma regra de atenção.");
        }
        return true;
    }

    /** Os dias de cada aluno na regra ligada (a exceção dele vence), lidos de uma vez; vazio = desligada para ele ou para todos. */
    @Transactional(propagation = Propagation.MANDATORY)
    public Function<UUID, Optional<Integer>> diasPorAluno() {
        RegraDeAtencao regra = regras.findByTipoAndAtivaTrue(TipoDeRegra.PAGAMENTO_ATRASADO)
                .filter(r -> r.getLimite() != null).orElse(null);
        if (regra == null) {
            return alunoId -> Optional.empty();
        }
        Map<UUID, ExcecaoDoAluno> porAluno = excecoes.findByRegraId(regra.getId()).stream()
                .collect(Collectors.toMap(ExcecaoDoAluno::getAlunoId, Function.identity()));
        int dias = regra.getLimite().intValue();
        return alunoId -> diasCom(Optional.ofNullable(porAluno.get(alunoId)), dias);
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
        return diasCom(excecoes.findByAlunoIdAndRegraId(alunoId, regra.regraId()), regra.dias());
    }

    private static Optional<Integer> diasCom(Optional<ExcecaoDoAluno> excecao, int diasDaRegra) {
        if (excecao.isEmpty()) {
            return Optional.of(diasDaRegra);
        }
        ExcecaoDoAluno e = excecao.get();
        return e.isAtiva() && e.getLimite() != null ? Optional.of(e.getLimite().intValue()) : Optional.empty();
    }
}
