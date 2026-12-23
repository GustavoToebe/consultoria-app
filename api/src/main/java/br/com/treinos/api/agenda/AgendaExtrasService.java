package br.com.treinos.api.agenda;

import br.com.treinos.api.agenda.AgendaDtos.ItemExtra;
import br.com.treinos.api.agenda.AgendaDtos.TipoExtra;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.AlunoRepository;
import br.com.treinos.api.alunos.AniversariantesService;
import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.pagamentos.PagamentosDoAluno;
import br.com.treinos.api.pagamentos.PagamentosDoAluno.DataFinanceira;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * Agendas extras de leitura (cobranças a vencer, fim de contrato, aniversários). Os feriados são regra pura do app. Cada tipo
 * exige a própria permissão ({@code FINANCEIRO_LER} nos dois financeiros, {@code ALUNO_LER} no aniversário): sem ela o tipo
 * sai vazio. Aluno anonimizado nunca aparece; com {@code responsavelId}, só os dele.
 */
@Service
public class AgendaExtrasService {

    private final PagamentosDoAluno pagamentos;
    private final AniversariantesService aniversariantes;
    private final AlunoRepository alunos;

    public AgendaExtrasService(PagamentosDoAluno pagamentos, AniversariantesService aniversariantes, AlunoRepository alunos) {
        this.pagamentos = pagamentos;
        this.aniversariantes = aniversariantes;
        this.alunos = alunos;
    }

    @Transactional(readOnly = true)
    public List<ItemExtra> listar(LocalDate de, LocalDate ate, Set<TipoExtra> tipos, UUID responsavelId) {
        if (ate.isBefore(de) || ChronoUnit.DAYS.between(de, ate) + 1 > AgendaService.JANELA_DA_BUSCA_DIAS) {
            throw new BadRequestException("Escolha um período de até " + AgendaService.JANELA_DA_BUSCA_DIAS + " dias.",
                    "PERIODO_INVALIDO");
        }
        boolean financeiro = AcessoAtual.pode("FINANCEIRO_LER");
        List<ItemExtra> itens = new ArrayList<>();
        if (financeiro && tipos.contains(TipoExtra.COBRANCA)) {
            itens.addAll(doFinanceiro(TipoExtra.COBRANCA, pagamentos.cobrancasAVencer(de, ate, responsavelId), responsavelId));
        }
        if (financeiro && tipos.contains(TipoExtra.CONTRATO)) {
            itens.addAll(doFinanceiro(TipoExtra.CONTRATO, pagamentos.fimDeContratos(de, ate, responsavelId), responsavelId));
        }
        if (tipos.contains(TipoExtra.ANIVERSARIO) && AcessoAtual.pode("ALUNO_LER")) {
            aniversariantes.noPeriodo(de, ate, responsavelId).forEach(a -> itens.add(
                    new ItemExtra(TipoExtra.ANIVERSARIO, a.data(), a.alunoId(), a.nome(), null)));
        }
        itens.sort(Comparator.comparing(ItemExtra::data).thenComparing(ItemExtra::tipo)
                .thenComparing(ItemExtra::alunoNome, String.CASE_INSENSITIVE_ORDER));
        return itens;
    }

    private List<ItemExtra> doFinanceiro(TipoExtra tipo, List<DataFinanceira> datas, UUID responsavelId) {
        Map<UUID, Aluno> donos = alunos.findAllById(datas.stream().map(DataFinanceira::alunoId).distinct().toList()).stream()
                .filter(a -> !a.isAnonimizado() && (responsavelId == null || responsavelId.equals(a.getResponsavelId())))
                .collect(Collectors.toMap(Aluno::getId, Function.identity()));
        return datas.stream().filter(d -> donos.containsKey(d.alunoId()))
                .map(d -> new ItemExtra(tipo, d.data(), d.alunoId(), donos.get(d.alunoId()).getNome(), d.valorCentavos()))
                .toList();
    }
}
