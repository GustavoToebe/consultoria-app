package br.com.treinos.api.gamificacao;

import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.gamificacao.regras.Raridade;
import jakarta.validation.constraints.NotNull;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class GamificacaoDtos {

    private GamificacaoDtos() {
    }

    /** {@code inicio} e {@code proximo}: o XP em que começam esta divisão e a próxima ({@code proximo} nulo na Lenda). */
    public record PatenteDto(String codigo, String nome, Integer divisao, long inicio, Long proximo) {
        public static PatenteDto de(long xp) {
            Patente.Posto p = Patente.de(xp);
            return new PatenteDto(p.patente().name(), p.patente().nome(), p.divisao(), p.inicio(), p.proximo());
        }
    }

    public record SequenciaDto(int atual, int maior, int folgas) {
    }

    /** Com a gamificação desligada na consultoria, {@code ativa} é falso e o app não mostra cartão, tela nem aviso. */
    public record Resumo(boolean ativa, boolean rankingAtivo, long xp, PatenteDto patente, PatenteDto seguinte,
                         SequenciaDto sequencia, boolean participaDoRanking, boolean podeParticipar, boolean avisarEmblemas) {
    }

    /** Secreto não ganho vem sem nome, sem critério e sem progresso. */
    public record EmblemaDto(String tipo, String familia, int grau, String raridade, String titulo, String descricao, int xp,
                             Instant conquistadoEm, int atual, int alvo) {

        static EmblemaDto de(Emblema e, Instant conquistadoEm, int atual) {
            return new EmblemaDto(e.name(), e.familia().name(), e.grau(), e.raridade().name(), e.titulo(), e.descricao(), e.xp(),
                    conquistadoEm, conquistadoEm != null ? e.alvo() : atual, e.alvo());
        }

        static EmblemaDto oculto(Emblema e) {
            return new EmblemaDto("OCULTO_" + e.grau(), e.familia().name(), e.grau(), e.raridade().name(), "Emblema secreto",
                    "Continue treinando para descobrir.", e.xp(), null, 0, 0);
        }
    }

    public record Lancamento(String origem, int pontos, LocalDate data, String emblema) {
    }

    public record PaginaDoExtrato(List<Lancamento> itens, boolean temMais) {
    }

    /** {@code de}: a maior já vista; {@code para}: a atual. Mesmo código nas duas = só subiu de divisão. */
    public record PatenteNova(PatenteDto de, PatenteDto para, PatenteDto seguinte, long xp) {
    }

    public record Novidades(List<EmblemaDto> emblemas, List<Lancamento> xpDeHoje, boolean conquistasAtualizadas,
                            PatenteNova patenteNova) {
    }

    /** O que mostrar, só para a chamada que registrou a patente como vista; nulo, nada. */
    public record Comemoracao(PatenteNova patenteNova) {
    }

    public record Posicao(int posicao, String nome, long xp, boolean ehVoce) {
    }

    /** A lista só vai para quem participa. {@code voce} nulo = sem XP no mês. */
    public record Ranking(String mes, boolean ativo, boolean participa, boolean podeParticipar, List<Posicao> primeiros, Posicao voce) {
    }

    public record Participacao(@NotNull Boolean participa) {
    }

    public record Avisos(@NotNull Boolean avisar) {
    }

    public record DoAluno(Resumo resumo, List<EmblemaDto> emblemas) {
    }

    public record Configuracao(@NotNull Boolean gamificacaoAtiva, @NotNull Boolean rankingAtivo) {
    }

    /** As regras em vigor, para explicar na tela. O aluno não recebe secretos, total, alunos, ganharam nem participantes. */
    public record Regras(List<PatenteDasRegras> patentes, XpDasRegras xp, SequenciaDasRegras sequencia,
                         List<EmblemaDasRegras> emblemas, RankingDasRegras ranking) {
    }

    public record PatenteDasRegras(String codigo, String nome, List<Patente.Degrau> divisoes, int semanasEstimadas, Integer total,
                                   List<AlunoNaPatente> alunos) {
    }

    public record AlunoNaPatente(UUID id, String nome, long xp) {
    }

    public record XpDasRegras(int treinoCompleto, int treinoParcial, int semanaCumprida, int recorde, int recordesPorDia,
                              Map<Raridade, Integer> emblema) {
    }

    public record SequenciaDasRegras(int tetoDiasSemDiaFixo, int semanasPorFolga, int maximoDeFolgas) {
    }

    /** {@code privado}: a família Diário, sem contagem da consultoria. */
    public record EmblemaDasRegras(String codigo, String nome, String comoGanha, String familia, String familiaNome, int nivel,
                                   String raridade, String raridadeNome, int xp, boolean secreto, boolean privado,
                                   Integer ganharam) {
    }

    public record RankingDasRegras(int tamanho, boolean xpDeEmblemaConta, Integer participantes) {
    }

    /** Exportação LGPD. */
    public record Exportacao(long xp, SequenciaDto sequencia, boolean participaDoRanking, boolean avisarEmblemas,
                             List<Lancamento> extrato) {
    }
}
