package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import jakarta.persistence.EntityManager;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Cobranças que chegam pela importação de planilha (destino {@code cobrancas} de {@code ImportacaoService}, R1128-C54): cada linha
 * boa vira uma cobrança {@code AVULSA} de uma parcela, igual à de {@link CobrancaAvulsaService}, sem contratação nem competência.
 * Valor e vencimento vêm da planilha, conferidos e convertidos no servidor pela importação (exceção à regra "o valor da cobrança é
 * do servidor"). O {@code pedidoId} de cada linha é derivado do hash da prévia e do número da linha: reconfirmar o mesmo arquivo
 * acha o pedido ({@link #jaImportados}) e não grava de novo; o índice {@code ux_cobranca_avulsa_pedido} (V090) é a rede. A linha
 * PAGA ganha a baixa manual por {@link BaixaManualDeUma} (o {@link BaixaDeCobranca} e a auditoria da baixa manual). Nunca altera
 * cobrança que já existe. A gravação roda na transação da confirmação, com a consultoria travada, e trava os alunos como a avulsa
 * digitada; um evento {@code COBRANCAS_AVULSAS_GERADAS} por aluno, com resumo fixo.
 */
@Service
public class CobrancasImportadas {

    /** As mesmas regras da avulsa digitada: descrição até 120 e valor de 1 centavo até R$ 10.000.000,00. */
    public static final int MAXIMO_DA_DESCRICAO = CobrancaAvulsaService.MAXIMO_DA_DESCRICAO;
    public static final long VALOR_MAXIMO = PagamentosDtos.VALOR_MAXIMO;

    /**
     * Uma cobrança a gravar; {@code pagoEm} e {@code forma} juntos = PAGA (forma manual, data já conferida), nulos = ABERTA.
     * Sem o conteúdo no {@code toString}: a descrição é texto livre do treinador.
     */
    public record Nova(UUID pedidoId, UUID alunoId, String descricao, long valorCentavos, LocalDate vencimento,
                       LocalDate pagoEm, FormaDePagamento forma) {
        @Override
        public String toString() {
            return "Nova[...]";
        }
    }

    private final PagamentosProperties propriedades;
    private final CobrancaAlunoRepository cobrancas;
    private final BaixaManualDeUma baixaManual;
    private final EntityManager entityManager;
    private final AlunoRepository alunos;
    private final Auditoria auditoria;
    private final ConfiguracaoDeLembretesRepository configuracoes;

    CobrancasImportadas(PagamentosProperties propriedades, CobrancaAlunoRepository cobrancas, BaixaManualDeUma baixaManual,
                        EntityManager entityManager, AlunoRepository alunos, Auditoria auditoria,
                        ConfiguracaoDeLembretesRepository configuracoes) {
        this.alunos = alunos;
        this.auditoria = auditoria;
        this.configuracoes = configuracoes;
        this.propriedades = propriedades;
        this.cobrancas = cobrancas;
        this.baixaManual = baixaManual;
        this.entityManager = entityManager;
    }

    /** Financeiro desligado ({@code TREINOS_PAGAMENTOS_HABILITADO=false}): 503 {@code FINANCEIRO_INDISPONIVEL}, como o resto. */
    public void exigirLigado() {
        if (!propriedades.habilitado()) {
            throw new FinanceiroIndisponivelException();
        }
    }

    /** Os pedidos da lista que a consultoria já tem (JPQL: o {@code @TenantId} isola o UUID). */
    @Transactional(readOnly = true)
    public Set<UUID> jaImportados(List<UUID> pedidos) {
        Set<UUID> achados = new HashSet<>();
        for (int i = 0; i < pedidos.size(); i += 1000) { // lotes de 1000: longe do teto de parâmetros do driver
            achados.addAll(entityManager.createQuery(
                            "select c.pedidoId from CobrancaAluno c where c.pedidoId in :pedidos", UUID.class)
                    .setParameter("pedidos", pedidos.subList(i, Math.min(i + 1000, pedidos.size()))).getResultList());
        }
        return achados;
    }

    /** A pausa automática por atraso está ligada na consultoria (a prévia avisa que a cobrança vencida pode pausar o aluno). */
    @Transactional(readOnly = true)
    public boolean pausaAutomaticaLigada() {
        return configuracoes.daConsultoria().map(ConfiguracaoDeLembretes::isPausaAutomaticaLigada).orElse(false);
    }

    /**
     * Trava os alunos (ordem de id, a primeira trava do financeiro, como {@link CobrancaAvulsaService}), reconfere que seguem ativos
     * e não anonimizados, grava as novas desses e dá a baixa das pagas. Devolve os alunos que saíram entre a leitura e a trava: as
     * linhas deles não são gravadas e quem chama as recusa. A violação do índice de pedido (corrida por fora da trava) vira 409.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public Set<UUID> gravar(List<Nova> todas, UUID usuarioId) {
        Set<UUID> ids = new LinkedHashSet<>();
        todas.forEach(n -> ids.add(n.alunoId()));
        Set<UUID> vivos = new HashSet<>();
        for (Aluno a : alunos.buscarParaAlterarVarios(ids)) {
            if (a.isAtivo() && !a.isAnonimizado()) {
                vivos.add(a.getId());
            }
        }
        Set<UUID> sairam = new HashSet<>(ids);
        sairam.removeAll(vivos);
        List<Nova> novas = todas.stream().filter(n -> vivos.contains(n.alunoId())).toList();
        if (novas.isEmpty()) {
            return sairam;
        }
        List<CobrancaAluno> gravadas = new ArrayList<>(novas.size());
        for (Nova n : novas) {
            gravadas.add(CobrancaAluno.avulsa(n.pedidoId(), n.alunoId(), 1, n.descricao(), n.valorCentavos(), n.vencimento()));
        }
        try {
            cobrancas.saveAll(gravadas);
            cobrancas.flush(); // a baixa trava a linha no banco: ela precisa existir lá
        } catch (DataIntegrityViolationException e) {
            throw new ConflictException("Os dados mudaram durante a importação. Valide de novo.", "CONFLITO_NA_IMPORTACAO");
        }
        for (int i = 0; i < novas.size(); i++) {
            Nova n = novas.get(i);
            if (n.pagoEm() != null) {
                baixaManual.baixar(gravadas.get(i).getId(), n.pagoEm(), n.forma(), null, null, usuarioId);
            }
        }
        // Um evento por aluno cobrado, como a avulsa digitada: resumo fixo, sem valor, nome nem descrição.
        novas.stream().map(Nova::alunoId).distinct().forEach(id ->
                auditoria.registrarEvento("COBRANCAS_AVULSAS_GERADAS", "ALUNO", id, "Gerou cobranças avulsas para o aluno pela importação."));
        return sairam;
    }
}
