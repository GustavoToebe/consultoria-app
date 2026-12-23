package br.com.treinos.api.pagamentos;

import br.com.treinos.api.pagamentos.PendenciasDeCobrancaDtos.PendenciaDeCobranca;
import br.com.treinos.api.pagamentos.PendenciasDeCobrancaDtos.PendenciasDeCobranca;
import br.com.treinos.api.pagamentos.PendenciasDeCobrancaDtos.TipoDePendencia;
import br.com.treinos.api.pagamentos.PendenciasDeCobrancaRepository.Vencida;
import br.com.treinos.api.atencao.PagamentoAtrasadoAtencao;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Pendências de cobrança do Início, calculadas na leitura (sem tabela): um item por aluno. {@code SEM_PAGAMENTO_APOS_LEMBRETE}
 * quando uma vencida ainda aberta já recebeu o lembrete DEPOIS (o último da régua), valendo a mais antiga dessas; senão
 * {@code ATRASO}, só com a regra "Pagamento atrasado" ligada (a mesma do cartão "Atraso"; a exceção do aluno vale) e a vencida
 * mais antiga há esses dias ou mais. Pagar, cancelar
 * ou renegociar tira a cobrança de ABERTA e a pendência some.
 */
@Service
public class PendenciasDeCobrancaService {

    static final int TETO = 50;

    private final PendenciasDeCobrancaRepository repositorio;
    private final PagamentoAtrasadoAtencao atraso;

    public PendenciasDeCobrancaService(PendenciasDeCobrancaRepository repositorio, PagamentoAtrasadoAtencao atraso) {
        this.repositorio = repositorio;
        this.atraso = atraso;
    }

    /** {@code responsavelId} nulo = todos os alunos; com ele, só os do responsável ("Meus"). */
    @Transactional(readOnly = true)
    public PendenciasDeCobranca listar(UUID responsavelId) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        boolean atrasoLigado = atraso.aviso().ligado();
        var diasDoAluno = atraso.diasPorAluno();
        // shortcut: carrega as vencidas candidatas da consultoria e agrupa aqui; agregar no banco se passarem de alguns milhares.
        List<Vencida> vencidas = repositorio.vencidas(CobrancaAluno.Situacao.ABERTA, hoje, TipoDeLembrete.DEPOIS,
                LembreteDeCobranca.Situacao.ENVIADO, atrasoLigado, hoje.minusDays(1), responsavelId);

        Map<UUID, List<Vencida>> porAluno = new LinkedHashMap<>();
        vencidas.forEach(v -> porAluno.computeIfAbsent(v.getAlunoId(), k -> new ArrayList<>()).add(v));

        List<PendenciaDeCobranca> itens = new ArrayList<>();
        for (List<Vencida> doAluno : porAluno.values()) {
            // Mais antigas primeiro (ordem da consulta).
            Vencida comLembrete = doAluno.stream().filter(v -> v.getEnviadoEm() != null).findFirst().orElse(null);
            if (comLembrete != null) {
                itens.add(item(TipoDePendencia.SEM_PAGAMENTO_APOS_LEMBRETE, comLembrete, hoje));
                continue;
            }
            Vencida maisAntiga = doAluno.get(0);
            if (diasDoAluno.apply(maisAntiga.getAlunoId()).filter(d -> dias(maisAntiga, hoje) >= d).isPresent()) {
                itens.add(item(TipoDePendencia.ATRASO, maisAntiga, hoje));
            }
        }
        itens.sort(Comparator.comparingLong(PendenciaDeCobranca::diasDeAtraso).reversed()
                .thenComparing(PendenciaDeCobranca::alunoNome)
                .thenComparing(PendenciaDeCobranca::alunoId));
        return new PendenciasDeCobranca(itens.stream().limit(TETO).toList(), itens.size());
    }

    private static PendenciaDeCobranca item(TipoDePendencia tipo, Vencida v, LocalDate hoje) {
        return new PendenciaDeCobranca(tipo, v.getAlunoId(), v.getAlunoNome(), v.getCobrancaId(), dias(v, hoje),
                tipo == TipoDePendencia.ATRASO ? null : v.getEnviadoEm());
    }

    private static long dias(Vencida v, LocalDate hoje) {
        return ChronoUnit.DAYS.between(v.getVencimento(), hoje);
    }
}
