package br.com.treinos.api.satisfacao;

import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Contratos da pesquisa de satisfação. Texto livre do aluno ({@code motivo}, {@code relatoProblema}) nunca vai a log nem a erro. */
public final class SatisfacaoDtos {

    private SatisfacaoDtos() { }

    /** Uma área na configuração: {@code nome} só sai na resposta (na entrada é ignorado). */
    public record AreaDaConfiguracao(@NotNull String codigo, String nome, @NotNull Boolean ativa) { }

    public record ConfiguracaoRequest(@NotNull Boolean ligada, @NotNull @Valid List<AreaDaConfiguracao> areas, Long versao) { }

    public record ConfiguracaoResponse(boolean ligada, List<AreaDaConfiguracao> areas, Long versao) { }

    public record PedirResponse(int convidados, int ignorados) { }

    /**
     * Prévia do "Pedir avaliação", só contagens e com a mesma regra do envio. Base = alunos ativos não anonimizados da consultoria
     * (o envio não filtra por responsável); a soma dos três é essa base. {@code foraSemApp} = sem conta no app ou com o acesso
     * desativado (MANUAL ou ATRASO), mesmo que tenha convite recente; {@code foraPorConviteRecente} = com app e acesso ativo, mas
     * convidado nos últimos 30 dias (é o {@code ignorados} do envio); {@code receberao} = o {@code convidados} do envio agora. Perfil com
     * a trava "só os próprios alunos": 403 {@code PERMISSAO_NEGADA} no envio e na prévia ({@code TravaDosAlunosProprios.NEGADAS}).
     */
    public record PreviaDoPedido(int receberao, int foraPorConviteRecente, int foraSemApp) { }

    // ---- aluno ----

    public record AreaDaPergunta(String codigo, String nome) { }

    public record Pendente(boolean disponivel, UUID conviteId, Instant expiraEm, List<AreaDaPergunta> areas) {
        static Pendente nenhuma() {
            return new Pendente(false, null, null, List.of());
        }
    }

    /** {@code nota} nula = "Não se aplica". */
    public record NotaDaArea(@NotNull String codigo, Integer nota) { }

    public record RespostaRequest(@NotNull Integer notaGeral, @Size(max = 1000) String motivo, @NotNull Boolean autorizaContato,
                                  @NotNull Boolean teveProblema, @Size(max = 1000) String relatoProblema,
                                  @NotNull @Valid List<NotaDaArea> areas) {
        @Override
        public String toString() {
            return "RespostaRequest";
        }
    }

    // ---- equipe ----

    public record MediaDaArea(String codigo, String nome, Double media, int avaliacoes, int naoSeAplica) { }

    /**
     * {@code nps} e {@code taxaDeResposta} nulos = sem base (nunca 0). {@code poucasRespostas}: menos de 5 respostas no período
     * (os números aparecem mesmo assim).
     */
    public record Painel(int totalRespostas, Integer nps, int promotores, int neutros, int detratores, long convidados,
                         long respondidos, Double taxaDeResposta, long comAtencao, boolean poucasRespostas,
                         List<MediaDaArea> areas) { }

    public record NotaPorArea(String codigo, String nome, boolean naoSeAplica, Integer nota) { }

    public record RespostaDaLista(UUID id, UUID alunoId, String alunoNome, boolean alunoAtivo, boolean alunoAnonimizado,
                                  String telefoneContato, int notaGeral, String motivo, boolean autorizaContato,
                                  boolean teveProblema, String relatoProblema, boolean atencao, Instant criadoEm,
                                  List<NotaPorArea> areas) {
        @Override
        public String toString() {
            return "RespostaDaLista[" + id + "]";
        }
    }

    public record PaginaDeRespostas(List<RespostaDaLista> itens, long total) { }

    /** A resposta na exportação LGPD do aluno (direito de acesso): o que ele mesmo escreveu e as notas. */
    public record RespostaExportada(Instant criadoEm, int notaGeral, String motivo, boolean autorizaContato, boolean teveProblema,
                                    String relatoProblema, List<NotaPorArea> areas) { }
}
