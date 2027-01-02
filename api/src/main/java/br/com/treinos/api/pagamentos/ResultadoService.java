package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.CategoriaDoResultado;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.Resultado;
import br.com.treinos.api.pagamentos.MovimentacoesDtos.TotaisDoResultado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.Comparator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** O resultado de um mês por categoria, em regime de caixa, comparado com outro anterior (sem pedido, o mês antes). */
@Service
public class ResultadoService {

    private record Chave(GrupoDeCategoria grupo, UUID categoriaId, String categoria) { }

    private final ExtratoConsulta consulta;
    private final ConsultoriaRepository consultorias;

    ResultadoService(ExtratoConsulta consulta, ConsultoriaRepository consultorias) {
        this.consulta = consulta;
        this.consultorias = consultorias;
    }

    @Transactional(readOnly = true)
    public Resultado doMes(String pedido) {
        return doMes(pedido, null);
    }

    @Transactional(readOnly = true)
    public Resultado doMes(String pedido, String comparar) {
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        YearMonth atual = YearMonth.from(hoje);
        YearMonth mes = mes(pedido, atual);
        YearMonth antes = comparar == null || comparar.isBlank() ? mes.minusMonths(1) : mes(comparar, atual);
        if (!antes.isBefore(mes)) {
            throw new BadRequestException("Mês inválido.");
        }
        var periodo = new PagamentosDtos.Periodo(mes.atDay(1), mes.equals(atual) ? hoje : mes.atEndOfMonth());
        var periodoAnterior = new PagamentosDtos.Periodo(antes.atDay(1), antes.atEndOfMonth());

        UUID consultoria = TenantContext.get();
        Map<Chave, Long> noMes = somas(consultoria, periodo);
        Map<Chave, Long> noAnterior = somas(consultoria, periodoAnterior);
        YearMonth criacao = consultorias.findById(consultoria).map(Consultoria::getCriadoEm)
                .map(em -> YearMonth.from(em.atZone(Fuso.BRASILIA))).orElse(null);
        // Antes de a consultoria existir e sem nada registrado é "sem dado" (nulo), nunca zero (D19).
        boolean semMes = noMes.isEmpty() && criacao != null && mes.isBefore(criacao);
        boolean semAnterior = noAnterior.isEmpty() && criacao != null && antes.isBefore(criacao);

        Map<Chave, Long> todas = new LinkedHashMap<>(noMes);
        noAnterior.keySet().forEach(k -> todas.putIfAbsent(k, 0L));
        // Mês sem dado não lista categoria: viria com zero.
        List<CategoriaDoResultado> categorias = semMes ? List.of() : todas.entrySet().stream()
                .map(e -> new CategoriaDoResultado(e.getKey().categoriaId(), e.getKey().categoria(), e.getKey().grupo(),
                        e.getValue(), semAnterior ? null : noAnterior.getOrDefault(e.getKey(), 0L)))
                // Por grupo, da maior para a menor; o nome desempata.
                .sorted(Comparator.comparing(CategoriaDoResultado::grupo)
                        .thenComparing(CategoriaDoResultado::valorCentavos, Comparator.reverseOrder())
                        .thenComparing(CategoriaDoResultado::categoria, Comparator.nullsLast(String.CASE_INSENSITIVE_ORDER)))
                .toList();
        return new Resultado(mes.toString(), mes.equals(atual), periodo, periodoAnterior,
                semMes ? null : totais(noMes), semAnterior ? null : totais(noAnterior), categorias);
    }

    private static YearMonth mes(String pedido, YearMonth atual) {
        if (pedido == null || pedido.isBlank()) {
            return atual;
        }
        try {
            YearMonth mes = YearMonth.parse(pedido);
            // Regime de caixa: mês futuro não tem resultado.
            if (mes.isAfter(atual) || mes.getYear() < 1900) {
                throw new BadRequestException("Mês inválido.");
            }
            return mes;
        } catch (DateTimeParseException e) {
            throw new BadRequestException("Mês inválido.");
        }
    }

    private Map<Chave, Long> somas(UUID consultoria, PagamentosDtos.Periodo periodo) {
        Map<Chave, Long> somas = new LinkedHashMap<>();
        consulta.somasPorCategoria(consultoria, periodo.de(), periodo.ate())
                .forEach(s -> somas.put(new Chave(s.grupo(), s.categoriaId(), s.categoria()), s.valorCentavos()));
        return somas;
    }

    private static TotaisDoResultado totais(Map<Chave, Long> somas) {
        long receitas = doGrupo(somas, GrupoDeCategoria.RECEITA);
        long despesas = doGrupo(somas, GrupoDeCategoria.DESPESA);
        return new TotaisDoResultado(receitas, despesas, receitas - despesas, doGrupo(somas, GrupoDeCategoria.RETIRADA));
    }

    private static long doGrupo(Map<Chave, Long> somas, GrupoDeCategoria grupo) {
        return somas.entrySet().stream().filter(e -> e.getKey().grupo() == grupo).mapToLong(Map.Entry::getValue).sum();
    }
}
