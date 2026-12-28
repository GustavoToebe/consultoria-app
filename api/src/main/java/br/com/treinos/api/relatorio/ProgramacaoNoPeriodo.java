package br.com.treinos.api.relatorio;

import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.function.Predicate;

/**
 * Regra pura: qual versão publicada valia em cada dia. Vale a liberada por último entre as que já tinham começado; quando ela
 * acaba (fim do período ou exclusão), o dia fica sem prescrição: o plano anterior nunca volta sozinho, como no app do aluno.
 */
final class ProgramacaoNoPeriodo {

    /**
     * Uma versão que o aluno chegou a ver. {@code desde} = o dia em que passou a valer; {@code ate} nulo = sem fim; {@code ordem} =
     * posição na linha do tempo das publicações. {@code fimDesconhecido}: plano excluído sem data guardada; ele encerra o anterior,
     * mas não serve de base para o previsto.
     */
    record Vigencia(UUID versaoId, LocalDate desde, LocalDate ate, long ordem, boolean fimDesconhecido) {
    }

    /** Dias seguidos com a mesma versão valendo; {@code versaoId} nulo = plano excluído sem data ({@link Vigencia#fimDesconhecido}). */
    record Trecho(LocalDate de, LocalDate ate, UUID versaoId) {
    }

    private ProgramacaoNoPeriodo() {
    }

    /** Os trechos de [{@code de}, {@code ate}], em ordem; dia sem versão valendo não entra em trecho nenhum. */
    static List<Trecho> trechos(List<Vigencia> vigencias, LocalDate de, LocalDate ate) {
        List<Vigencia> ordenadas = vigencias.stream().sorted(Comparator.comparingLong(Vigencia::ordem).reversed()).toList();
        List<Trecho> trechos = new ArrayList<>();
        for (LocalDate dia = de; !dia.isAfter(ate); dia = dia.plusDays(1)) {
            LocalDate hoje = dia;
            Vigencia v = ordenadas.stream().filter(x -> !x.desde().isAfter(hoje)).findFirst().orElse(null);
            if (v == null || (v.ate() != null && hoje.isAfter(v.ate()))) {
                continue;
            }
            UUID versao = v.fimDesconhecido() ? null : v.versaoId();
            Trecho ultimo = trechos.isEmpty() ? null : trechos.getLast();
            if (ultimo != null && ultimo.ate().plusDays(1).equals(hoje) && java.util.Objects.equals(ultimo.versaoId(), versao)) {
                trechos.set(trechos.size() - 1, new Trecho(ultimo.de(), hoje, versao));
            } else {
                trechos.add(new Trecho(hoje, hoje, versao));
            }
        }
        return trechos;
    }

    /**
     * Quando o aluno passou a ver uma versão publicada em {@code publicada} e trocada pela seguinte do mesmo plano em {@code seguinte}
     * (nulo = é a última). Agendada = no dia da liberação; agendada e trocada antes dela = nulo, ele nunca a viu. Sem evento
     * nenhum (publicada na hora, ou antes de a auditoria guardar) = a publicação.
     * shortcut: a auditoria guarda um ano, então a agendada mais antiga volta a contar da publicação; gravar o dia na versão se pesar.
     */
    static Instant visivelDesde(Instant publicada, Instant seguinte, List<Instant> agendamentos, List<Instant> liberacoes) {
        Predicate<Instant> destaVersao = q -> !q.isBefore(publicada) && (seguinte == null || q.isBefore(seguinte));
        return liberacoes.stream().filter(destaVersao).min(Comparator.naturalOrder())
                .orElse(agendamentos.stream().anyMatch(destaVersao) ? null : publicada);
    }

    /** Um liga e desliga do acesso do aluno, no dia de Brasília. */
    record MudancaDeAcesso(LocalDate dia, boolean pausou) {
    }

    /** Dias com o acesso pausado; {@code ate} nulo = segue pausado. O dia da pausa conta como pausado, o da volta não. */
    record Pausa(LocalDate de, LocalDate ate) {
    }

    /**
     * As pausas a partir das mudanças em ordem. {@code pausadoDesde}: o acesso está desativado agora (nulo = não). Volta sem a pausa
     * antes dela (o começo já saiu da auditoria) = pausado desde {@code conhecidoDesde}.
     */
    static List<Pausa> pausas(List<MudancaDeAcesso> mudancas, LocalDate pausadoDesde, LocalDate conhecidoDesde) {
        List<Pausa> pausas = new ArrayList<>();
        LocalDate aberta = null;
        boolean primeira = true;
        for (MudancaDeAcesso m : mudancas) {
            if (m.pausou()) {
                aberta = aberta == null ? m.dia() : aberta;
            } else {
                LocalDate inicio = aberta == null && primeira ? conhecidoDesde : aberta;
                if (inicio != null && inicio.isBefore(m.dia())) {
                    pausas.add(new Pausa(inicio, m.dia().minusDays(1)));
                }
                aberta = null;
            }
            primeira = false;
        }
        if (pausadoDesde != null) {
            pausas.add(new Pausa(aberta == null ? pausadoDesde : aberta, null));
        }
        return pausas;
    }
}
