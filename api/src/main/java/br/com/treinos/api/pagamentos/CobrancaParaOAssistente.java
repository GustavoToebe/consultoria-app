package br.com.treinos.api.pagamentos;

import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * O que o cartão de confirmação do assistente mostra de uma cobrança; só leitura (quem muda é a rota comum). Mora aqui porque só este
 * módulo lê a cobrança do aluno. Nada disto vai ao provedor de IA: quem chama entrega ao modelo só textos fixos, e já conferiu
 * {@code FINANCEIRO_LER} e a trava "só os próprios alunos".
 */
@Service
public class CobrancaParaOAssistente {

    /** {@code rotulo}: o mesmo da auditoria ({@link RotuloDaCobranca}). {@code podeMudarVencimento}: {@link AjusteDeCobrancaService#motivoSemAjuste}. */
    public record Alvo(UUID id, UUID alunoId, String rotulo, LocalDate vencimento, long versao, boolean aberta, boolean podeMudarVencimento) {
        @Override
        public String toString() {
            return "Alvo[...]";
        }
    }

    private final CobrancaAlunoRepository cobrancas;
    private final CobrancaAutomatica automatica;
    private final RotuloDaCobranca rotulos;
    private final PagamentosProperties propriedades;

    CobrancaParaOAssistente(CobrancaAlunoRepository cobrancas, CobrancaAutomatica automatica, RotuloDaCobranca rotulos,
                            PagamentosProperties propriedades) {
        this.cobrancas = cobrancas;
        this.automatica = automatica;
        this.rotulos = rotulos;
        this.propriedades = propriedades;
    }

    public boolean ligado() {
        return propriedades.habilitado();
    }

    /** A única cobrança em aberto do aluno (no mês de vencimento, se dito); vazio tanto com nenhuma quanto com várias. */
    @Transactional(readOnly = true)
    public Optional<Alvo> unicaAberta(UUID alunoId, YearMonth mesDoVencimento) {
        List<CobrancaAluno> achadas = cobrancas.findByAlunoIdAndSituacao(alunoId, CobrancaAluno.Situacao.ABERTA).stream()
                .filter(c -> mesDoVencimento == null || YearMonth.from(c.getVencimento()).equals(mesDoVencimento)).toList();
        return achadas.size() == 1 ? Optional.of(alvo(achadas.getFirst())) : Optional.empty();
    }

    @Transactional(readOnly = true)
    public Optional<Alvo> ler(UUID id) {
        return cobrancas.findById(id).map(this::alvo);
    }

    private Alvo alvo(CobrancaAluno c) {
        boolean aberta = c.getSituacao() == CobrancaAluno.Situacao.ABERTA;
        boolean ajustavel = aberta && AjusteDeCobrancaService.motivoSemAjuste(c, automatica.eh(c)) == null;
        Map<UUID, String> rotulo = rotulos.de(List.of(c.getId()));
        return new Alvo(c.getId(), c.getAlunoId(), rotulo.get(c.getId()), c.getVencimento(), c.getVersao(), aberta, ajustavel);
    }

    /** As mesmas regras da rota, com mensagem fixa (nunca compara com o vencimento atual, que não pode chegar ao modelo). */
    public static void exigirNovoVencimento(LocalDate novo) {
        AjusteDeCobrancaService.exigirNaFaixa(novo, LocalDate.now(Fuso.BRASILIA));
    }

    public static void exigirPagamento(LocalDate data, FormaDePagamento forma) {
        CobrancaService.exigirDadosDaBaixa(data, forma, LocalDate.now(Fuso.BRASILIA));
    }
}
