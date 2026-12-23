package br.com.treinos.api.alunos;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.time.MonthDay;
import java.time.temporal.ChronoUnit;
import java.util.Comparator;
import java.util.List;
import java.util.UUID;
import java.util.stream.IntStream;

/**
 * Aniversariantes dos próximos dias para o Início do treinador (plano {@code docs/planos/aniversarios.md}). Mostra nome,
 * dia, mês e telefone (o mesmo que a ficha do aluno já dá com {@code ALUNO_LER}), nunca o ano nem a idade (D1); a consulta já não traz o ano. Não é auditado e nada disso vai a log (D6).
 * Quem nasceu em 29/02 comemora em 28/02 nos anos não bissextos ({@link MonthDay#atYear}).
 */
@Service
public class AniversariantesService {

    /** Maior janela aceita, em dias a partir de hoje (0 = só hoje): o cartão Agenda do Início pede até o fim da janela dele (37 dias no máximo, nos 7 últimos dias do mês). */
    static final int DIAS_MAXIMOS = 38;

    /** Uma linha da resposta: sem ano, sem idade. {@code diasAte} = 0 é hoje; {@code telefone} nulo = o aluno não tem (o app desabilita "Dar parabéns"). */
    public record Aniversariante(UUID alunoId, String nome, int dia, int mes, int diasAte, String telefone) {

        /** Nome, telefone e dia/mês são dado pessoal (D6): um log futuro não pode imprimi-los. */
        @Override
        public String toString() {
            return "Aniversariante[...]";
        }
    }

    private final AlunoRepository alunos;

    public AniversariantesService(AlunoRepository alunos) {
        this.alunos = alunos;
    }

    /** Alunos ativos e não anonimizados; com {@code responsavelId}, só os dele ("Meus alunos"). Janela fora de 0 a 38 dias = 400. */
    @Transactional(readOnly = true)
    public List<Aniversariante> proximos(int dias, UUID responsavelId) {
        if (dias < 0 || dias > DIAS_MAXIMOS) {
            throw new BadRequestException("Escolha de 0 a " + DIAS_MAXIMOS + " dias.", "DIAS_INVALIDOS");
        }
        return proximos(alunos.nascimentosSemAnoDoEscopo(responsavelId), dias, LocalDate.now(Fuso.BRASILIA));
    }

    /** Um aniversário num dia do período (sem ano nem idade). Dado pessoal: nunca em log. */
    public record NoDia(UUID alunoId, String nome, LocalDate data) {
        @Override
        public String toString() {
            return "NoDia[...]";
        }
    }

    /** Os aniversários que caem em [{@code de}, {@code ate}] (agenda), dos mesmos alunos de {@link #proximos}. */
    @Transactional(readOnly = true)
    public List<NoDia> noPeriodo(LocalDate de, LocalDate ate, UUID responsavelId) {
        return noPeriodo(alunos.nascimentosSemAnoDoEscopo(responsavelId), de, ate);
    }

    /** Regra pura: 29/02 cai em 28/02 fora do bissexto, como em {@link #diasAte}. */
    static List<NoDia> noPeriodo(List<NascimentoSemAno> nascimentos, LocalDate de, LocalDate ate) {
        return IntStream.rangeClosed(de.getYear(), ate.getYear()).boxed()
                .flatMap(ano -> nascimentos.stream()
                        .map(n -> new NoDia(n.alunoId(), n.nome(), MonthDay.of(n.mes(), n.dia()).atYear(ano))))
                .filter(a -> !a.data().isBefore(de) && !a.data().isAfter(ate))
                .toList();
    }

    /** Regra pura (sem banco nem relógio), com virada de ano; mais próximo primeiro, empate por nome. */
    static List<Aniversariante> proximos(List<NascimentoSemAno> nascimentos, int dias, LocalDate hoje) {
        return nascimentos.stream()
                .map(n -> new Aniversariante(n.alunoId(), n.nome(), n.dia(), n.mes(), diasAte(MonthDay.of(n.mes(), n.dia()), hoje), n.telefone()))
                .filter(a -> a.diasAte() <= dias)
                .sorted(Comparator.comparingInt(Aniversariante::diasAte).thenComparing(Aniversariante::nome, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    public static int diasAte(MonthDay aniversario, LocalDate hoje) {
        LocalDate proximo = aniversario.atYear(hoje.getYear());
        if (proximo.isBefore(hoje)) {
            proximo = aniversario.atYear(hoje.getYear() + 1);
        }
        return (int) ChronoUnit.DAYS.between(hoje, proximo);
    }
}
