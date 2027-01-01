package br.com.treinos.api.gamificacao;

import br.com.treinos.api.comunidade.RegrasDoPerfil.ImpedimentoDoRanking;
import br.com.treinos.api.gamificacao.regras.Emblema;
import br.com.treinos.api.gamificacao.regras.EstiloDoElo;
import br.com.treinos.api.gamificacao.regras.Patente;
import br.com.treinos.api.gamificacao.regras.Raridade;
import br.com.treinos.api.gamificacao.regras.Temporada;
import com.fasterxml.jackson.annotation.JsonInclude;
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
        public static PatenteDto de(long xp, Patente.Escala escala) {
            Patente.Posto p = Patente.de(xp, escala);
            return new PatenteDto(p.patente().name(), p.patente().nome(), p.divisao(), p.inicio(), p.proximo());
        }
    }

    public record SequenciaDto(int atual, int maior, int folgas) {
    }

    /** {@code PERMANENTE}: a regra de antes das temporadas, sem {@code temporada}. O app nunca decide por data. */
    public enum Modo { PERMANENTE, TEMPORADA }

    /** A temporada em andamento; {@code diasRestantes} 0 = termina hoje. */
    public record TemporadaDto(int codigo, String nome, LocalDate inicio, LocalDate fim, int diasRestantes) {
        /** Nulo na regra permanente. */
        static TemporadaDto de(Temporada t, LocalDate hoje) {
            return t.ehPre() ? null : new TemporadaDto(t.codigo(), t.nome(), t.inicio(), t.fim(), t.diasRestantes(hoje));
        }
    }

    /** Patente e divisão, sem XP nenhum: é o que os colegas veem. */
    public record Rank(String codigo, String nome, Integer divisao) {
        static Rank de(Patente patente, Integer divisao) {
            return new Rank(patente.name(), patente.nome(), divisao);
        }
    }

    /** Uma linha do histórico. {@code inicio} nulo na Pré-temporada; {@code encerrada} falso nas 72 h depois do fim. */
    public record TemporadaDoHistorico(int codigo, String nome, LocalDate inicio, LocalDate fim, Rank rank, long xp,
                                       int semanasCumpridas, int treinos, int recordes, boolean encerrada) {
    }

    /** {@code itens} sem a atual, da mais nova para a mais antiga; {@code melhor} considera também a atual. */
    public record Historico(TemporadaDoHistorico melhor, List<TemporadaDoHistorico> itens) {
    }

    public record FimDeTemporada(TemporadaDoHistorico encerrada, TemporadaDto nova) {
    }

    /** O que mostrar, só para a chamada que registrou o fim como visto; nulo, nada. */
    public record ComemoracaoDeTemporada(FimDeTemporada fimDeTemporada) {
    }

    /** O rank final da temporada anterior como moldura da foto. */
    public record MolduraDaTemporada(String temporada, Rank rank, boolean emUso) {
    }

    public record UsarMoldura(@NotNull Boolean usar) {
    }

    public record TemporadaDoColega(int codigo, String nome, Rank rank) {
    }

    public record MolduraDoColega(String temporada, Rank rank) {
    }

    /** Histórico e moldura que os colegas veem; nulos quando não há nada. */
    public record DoColega(List<TemporadaDoColega> temporadas, MolduraDoColega moldura) {
    }

    /**
     * Com a gamificação desligada na consultoria, {@code ativa} é falso e o app não mostra cartão, tela nem aviso.
     * {@code avisoDoRanking}: o aluno está no ranking e ainda não viu o aviso.
     * {@code estiloDoElo}: o que desenhar; {@code estilosDoElo}: os que o aluno pode escolher.
     */
    public record Resumo(boolean ativa, boolean rankingAtivo, long xp, PatenteDto patente, PatenteDto seguinte,
                         SequenciaDto sequencia, boolean participaDoRanking, boolean podeParticipar, boolean avisarEmblemas,
                         Modo modo, TemporadaDto temporada, MolduraDaTemporada molduraDaTemporada,
                         ImpedimentoDoRanking impedimentoDoRanking, boolean avisoDoRanking, EstiloDoElo estiloDoElo,
                         List<EstiloDoElo> estilosDoElo) {
    }

    public record UsarEstiloDoElo(@NotNull EstiloDoElo estilo) {
    }

    /** Secreto não ganho vem sem nome, sem critério e sem progresso. */
    public record EmblemaDto(String tipo, String familia, int grau, String raridade, String titulo, String descricao, int xp,
                             Instant conquistadoEm, int atual, int alvo) {

        /** {@code xp} é o que o emblema rende: zero nas temporadas. */
        static EmblemaDto de(Emblema e, int xp, Instant conquistadoEm, int atual) {
            return new EmblemaDto(e.name(), e.familia().name(), e.grau(), e.raridade().name(), e.titulo(), e.descricao(), xp,
                    conquistadoEm, conquistadoEm != null ? e.alvo() : atual, e.alvo());
        }

        static EmblemaDto oculto(Emblema e, int xp) {
            return new EmblemaDto("OCULTO_" + e.grau(), e.familia().name(), e.grau(), e.raridade().name(), "Emblema secreto",
                    "Continue treinando para descobrir.", xp, null, 0, 0);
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
                            PatenteNova patenteNova, FimDeTemporada fimDeTemporada) {
    }

    /** O que mostrar, só para a chamada que registrou a patente como vista; nulo, nada. */
    public record Comemoracao(PatenteNova patenteNova) {
    }

    /** {@code autorId} é o id de usuário (o do perfil do colega); {@code patente}, o elo atual, mesmo em mês passado. */
    public record Posicao(int posicao, String nome, long xp, boolean ehVoce, UUID autorId, Rank patente,
                          EstiloDoElo estiloDoElo) {
    }

    public enum Periodo { TEMPORADA, MES }

    /**
     * A lista só vai para quem participa. {@code voce} nulo = sem XP no período. {@code mes} nulo no da temporada.
     * {@code preTemporada}: o período {@code TEMPORADA} é o da Pré-temporada (soma tudo até aqui).
     */
    public record Ranking(String mes, boolean ativo, boolean participa, boolean podeParticipar, List<Posicao> primeiros, Posicao voce,
                          Periodo periodo, ImpedimentoDoRanking impedimentoDoRanking, boolean preTemporada) {
    }

    /** O XP e a posição no perfil, no período em vigor; {@code posicao} nula sem XP nele. */
    public record RankingNoPerfil(Periodo periodo, long xp, Integer posicao, boolean preTemporada) {
    }

    public record Participacao(@NotNull Boolean participa) {
    }

    public record Avisos(@NotNull Boolean avisar) {
    }

    public record DoAluno(Resumo resumo, List<EmblemaDto> emblemas, Historico temporadas) {
    }

    /** {@code estilosDoElo}: os liberados (o Lapidado sempre); ausente no pedido, ficam como estão. */
    public record Configuracao(@NotNull Boolean gamificacaoAtiva, @NotNull Boolean rankingAtivo,
                               List<@NotNull EstiloDoElo> estilosDoElo) {
    }

    /**
     * As regras em vigor, para explicar na tela. O aluno não recebe secretos, alunos, ganharam, participantes nem
     * {@code semDataDeNascimento}; o {@code total} por patente é só o número.
     */
    public record Regras(List<PatenteDasRegras> patentes, XpDasRegras xp, SequenciaDasRegras sequencia,
                         List<EmblemaDasRegras> emblemas, RankingDasRegras ranking, Modo modo, TemporadaDto temporada,
                         Integer semDataDeNascimento) {
    }

    public record PatenteDasRegras(String codigo, String nome, List<Patente.Degrau> divisoes, int semanasEstimadas, Integer total,
                                   List<AlunoNaPatente> alunos) {
    }

    public record AlunoNaPatente(UUID id, String nome, long xp) {
    }

    /** Permanente: XP por treino e recordes por dia. Temporada: total de treinos da semana, recordes por semana e o teto. */
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record XpDasRegras(Integer treinoCompleto, Integer treinoParcial, int semanaCumprida, int recorde, Integer recordesPorDia,
                              Map<Raridade, Integer> emblema, Integer treinosNaSemana, Integer recordesPorSemana,
                              Integer maximoNaSemana) {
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
    public record Exportacao(long xp, SequenciaDto sequencia, boolean participaDoRanking, boolean saiuDoRanking, boolean avisarEmblemas,
                             List<Lancamento> extrato, boolean molduraDeTemporada, List<TemporadaDoHistorico> temporadas,
                             Instant rankingAvisadoEm, EstiloDoElo estiloDoElo) {
    }
}
