package br.com.treinos.api.comunidade;

import java.time.LocalDate;
import java.time.Period;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;

/**
 * Regras puras do perfil na comunidade (decisões 2, 9 e 10 do plano {@code perfil-estilo-steam}). Sem estado e sem relógio:
 * quem chama passa o "hoje" de Brasília ({@code Fuso.BRASILIA}).
 */
public final class RegrasDoPerfil {

    public static final int MAIORIDADE = 18;
    /** Janela da atividade recente (decisão 8): os últimos 30 dias, contando hoje. */
    public static final int DIAS_DA_ATIVIDADE = 30;
    public static final int MAXIMO_DE_CONQUISTAS_RECENTES = 5;
    public static final int MAXIMO_DE_DESTAQUES = 4;
    public static final int MAXIMO_DE_MAIS_FORTES = 3;
    /** O que o colega vê de um menor ou de quem não informou a data: só as maiores cargas, como antes do ranking para todos. */
    public static final int MAXIMO_DE_RECORDES = 10;

    /** Por que o aluno não pode entrar no ranking. A ordem é a da prioridade. */
    public enum ImpedimentoDoRanking { SEM_DATA, MENOR, RESERVADO }

    private RegrasDoPerfil() {
    }

    /**
     * Tem 18 anos completos em {@code hoje}. Sem data, ou com data depois de hoje, não é maior. Quem nasceu em 29/02 completa
     * os anos em 01/03 nos anos comuns (a leitura que erra para o lado de quem protege o menor).
     */
    public static boolean maiorDeIdade(LocalDate dataNascimento, LocalDate hoje) {
        return dataNascimento != null && Period.between(dataNascimento, hoje).getYears() >= MAIORIDADE;
    }

    /** Quem nasceu até este dia é maior em {@code hoje}: a mesma conta de {@link #maiorDeIdade}, para filtrar no banco. */
    public static LocalDate nascidoAte(LocalDate hoje) {
        return hoje.minusYears(MAIORIDADE);
    }

    /** Nulo = o perfil e a idade não impedem o ranking (quem chama ainda exige aluno ativo e com acesso). */
    public static ImpedimentoDoRanking impedimentoDoRanking(Boolean escolhaExplicita, LocalDate dataNascimento, LocalDate hoje) {
        if (dataNascimento == null) {
            return ImpedimentoDoRanking.SEM_DATA;
        }
        if (!maiorDeIdade(dataNascimento, hoje)) {
            return ImpedimentoDoRanking.MENOR;
        }
        return reservadoEfetivo(escolhaExplicita, dataNascimento, hoje) ? ImpedimentoDoRanking.RESERVADO : null;
    }

    /**
     * Os recordes em destaque (até 3): os escolhidos que ainda estão em {@code porCarga}, na ordem escolhida, completados pelos
     * primeiros de {@code porCarga} (que vem da maior carga para a menor), sem repetir.
     */
    public static <T> List<T> maisFortes(List<T> escolhidos, List<T> porCarga) {
        return Stream.concat(escolhidos.stream().filter(porCarga::contains), porCarga.stream())
                .distinct().limit(MAXIMO_DE_MAIS_FORTES).toList();
    }

    /** Primeiro dia da atividade recente: {@code hoje} menos 29 dias (30 dias contando hoje). */
    public static LocalDate inicioDaAtividade(LocalDate hoje) {
        return hoje.minusDays(DIAS_DA_ATIVIDADE - 1L);
    }

    /** O dono vê o próprio perfil por inteiro; os colegas só veem o que não está reservado (decisão 3). */
    public static boolean mostraTudo(boolean ehVoce, boolean reservadoEfetivo) {
        return ehVoce || !reservadoEfetivo;
    }

    /**
     * Os destaques que o colega vê: na ordem escolhida, sem repetir, só tipos já ganhos e no máximo 4. Um destaque gravado com
     * tipo que o aluno não tem (ou que deixou de existir) é ignorado em vez de quebrar o perfil.
     */
    public static List<String> destaquesVisiveis(List<String> escolhidos, Set<String> ganhos) {
        return escolhidos.stream().filter(ganhos::contains).distinct().limit(MAXIMO_DE_DESTAQUES).toList();
    }

    /**
     * Se o perfil fica reservado (escondido dos colegas). A escolha explícita do aluno vale sempre; sem escolha, é reservado
     * quando o aluno é menor OU não tem data de nascimento, e visível só quando é maior de idade.
     */
    public static boolean reservadoEfetivo(Boolean escolhaExplicita, LocalDate dataNascimento, LocalDate hoje) {
        if (escolhaExplicita != null) {
            return escolhaExplicita;
        }
        return !maiorDeIdade(dataNascimento, hoje);
    }
}
