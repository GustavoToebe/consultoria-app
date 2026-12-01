package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.PagamentosDtos.AvisoDePausa;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/**
 * A pausa automática por atraso (opção da consultoria, desligada por padrão; plano {@code inadimplencia}, D2), sem banco nem
 * relógio: o "hoje" é o de Brasília, de quem chama. Conta pela cobrança ABERTA vencida mais antiga do aluno: o atraso chega ao
 * limite em {@code vencimento + pausaAutomaticaDias} ({@link #pausaEm}); o aviso prévio sai a partir de {@value #DIAS_DO_AVISO_PREVIO}
 * dias antes dele (ou depois, se a opção foi ligada tarde) e a pausa vale em {@link #pausaEfetiva}: nunca menos de
 * {@value #DIAS_DO_AVISO_PREVIO} dias depois do aviso. Também guarda as faixas das opções de atraso da configuração dos lembretes (o aviso ao treinador e a pausa).
 */
public final class RegraDaPausaAutomatica {

    public static final int AVISO_MINIMO = 1;
    public static final int AVISO_MAXIMO = 60;
    public static final int PAUSA_MINIMA = 3;
    public static final int PAUSA_MAXIMA = 60;
    /** O aviso prévio sai quando faltam este número de dias ou menos para a pausa. */
    public static final int DIAS_DO_AVISO_PREVIO = 3;

    /** As opções de atraso de {@code lembrete_configuracao} (V124); sem linha = {@link #PADRAO}, tudo desligado. */
    public record Opcoes(boolean atrasoAvisoLigado, int atrasoAvisoDias, boolean pausaAutomaticaLigada, int pausaAutomaticaDias) {

        public static final Opcoes PADRAO = new Opcoes(false, 3, false, 10);
    }

    private RegraDaPausaAutomatica() {
    }

    /**
     * A cobrança ABERTA vencida (antes de hoje) mais antiga que conta para a pausa; {@code abertas} já vem ordenada por vencimento e
     * id. A mensalidade cobrada pela Kiwify ({@link CobrancaAutomatica#eh}, contratações em {@code automaticas}) nunca conta: a
     * baixa dela depende do webhook, e um aviso perdido pausaria (ou avisaria) quem pagou. Ela segue no aviso ao treinador e nos
     * inadimplentes.
     */
    static Optional<CobrancaAluno> maisAntigaVencida(List<CobrancaAluno> abertas, Set<UUID> automaticas, LocalDate hoje) {
        return abertas.stream().filter(c -> c.getSituacao() == CobrancaAluno.Situacao.ABERTA && c.getVencimento().isBefore(hoje)
                && !CobrancaAutomatica.eh(c, automaticas)).findFirst();
    }

    static LocalDate pausaEm(LocalDate vencimentoMaisAntigo, int pausaAutomaticaDias) {
        return vencimentoMaisAntigo.plusDays(pausaAutomaticaDias);
    }

    static int diasRestantes(LocalDate hoje, LocalDate pausaEm) {
        return (int) ChronoUnit.DAYS.between(hoje, pausaEm);
    }

    /**
     * O aviso prévio é devido (se ainda não foi dado para esta cobrança) a partir de {@value #DIAS_DO_AVISO_PREVIO} dias antes da
     * pausa, sem limite depois: quem a consultoria ligou com o atraso já além do limite também é avisado, e a pausa espera.
     */
    static boolean avisoDevido(LocalDate hoje, LocalDate pausaEm) {
        return !hoje.isBefore(pausaEm.minusDays(DIAS_DO_AVISO_PREVIO));
    }

    /**
     * A data em que a pausa vale de fato: a do atraso ({@link #pausaEm}) ou, se o aviso saiu tarde, {@value #DIAS_DO_AVISO_PREVIO}
     * dias depois dele. No caso normal (aviso em {@code pausaEm - 3}) é a própria {@code pausaEm}.
     */
    static LocalDate pausaEfetiva(LocalDate pausaEm, LocalDate diaDoAviso) {
        LocalDate depoisDoAviso = diaDoAviso.plusDays(DIAS_DO_AVISO_PREVIO);
        return depoisDoAviso.isAfter(pausaEm) ? depoisDoAviso : pausaEm;
    }

    /**
     * Se o aviso prévio dado em {@code diaDoAviso} ainda vale hoje. Vencido (e tratado como se não existisse: a rotina apaga o marco
     * e avisa de novo) quando o prazo mudou depois dele ({@code diaDoAviso < pausaEm - 3}: vencimento empurrado, prazo da opção
     * aumentado) ou quando a pausa ficou parada mais de um dia depois da {@link #pausaEfetiva} (opção desligada e religada, "nunca"
     * desmarcado, aluno reativado, acordo desfeito). Nunca pausar sem um aviso que valha agora.
     */
    static boolean avisoVale(LocalDate hoje, LocalDate pausaEm, LocalDate diaDoAviso) {
        return !diaDoAviso.isBefore(pausaEm.minusDays(DIAS_DO_AVISO_PREVIO))
                && !hoje.isAfter(pausaEfetiva(pausaEm, diaDoAviso).plusDays(1));
    }

    /** Pausa só com o aviso dado num dia anterior ao de hoje e a partir da {@link #pausaEfetiva}. */
    static boolean pausaDevida(LocalDate hoje, LocalDate pausaEm, LocalDate diaDoAviso) {
        return diaDoAviso.isBefore(hoje) && !hoje.isBefore(pausaEfetiva(pausaEm, diaDoAviso));
    }

    /**
     * O aviso do "Meu plano" do aluno, calculado na leitura (não depende de o e-mail ter saído): a opção ligada, o aluno sem a
     * exceção, o acesso normal e a mais antiga vencida ({@code maisAntiga}, nula = nenhuma). Com o marco do aviso
     * ({@code diaDoAviso}) que ainda vale ({@link #avisoVale}), a pausa efetiva conta dele; sem marco (ou com ele vencido) e já na
     * janela, conta de hoje (o aviso sai na próxima rodada). {@code jaPausou} = esta cobrança já pausou o aluno uma vez e não pausa
     * de novo. Nulo = nada a avisar (inclusive quando a pausa efetiva já chegou).
     */
    static AvisoDePausa avisoDePausa(Opcoes opcoes, boolean alunoNunca, boolean acessoNormal, CobrancaAluno maisAntiga,
                                     LocalDate diaDoAviso, boolean jaPausou, LocalDate hoje) {
        if (!opcoes.pausaAutomaticaLigada() || alunoNunca || !acessoNormal || maisAntiga == null || jaPausou) {
            return null;
        }
        LocalDate em = pausaEm(maisAntiga.getVencimento(), opcoes.pausaAutomaticaDias());
        LocalDate efetiva;
        if (diaDoAviso != null && avisoVale(hoje, em, diaDoAviso)) {
            efetiva = pausaEfetiva(em, diaDoAviso);
        } else if (avisoDevido(hoje, em)) {
            efetiva = pausaEfetiva(em, hoje);
        } else {
            return null;
        }
        int dias = diasRestantes(hoje, efetiva);
        return dias > 0 ? new AvisoDePausa(efetiva, dias, maisAntiga.getValorCentavos()) : null;
    }
}
