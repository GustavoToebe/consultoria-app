package br.com.treinos.api.vitrine;

import br.com.treinos.api.fotos.ComparacaoDeFotosService.Ajuste;
import br.com.treinos.api.profissionais.ProfissionaisDtos.MembroDaPagina;
import br.com.treinos.api.vitrine.VitrineDtos.MarcaDaLoja;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contratos da página pública da consultoria, da lista de consultorias e da avaliação do aluno (V461 a V463). O corpo não usa Bean
 * Validation (daria 400): a recusa é 422 com {@code fieldErrors}, sem repetir o valor. Nada público leva id de consultoria nem de aluno.
 */
public final class ConsultoriaPublicaDtos {

    private ConsultoriaPublicaDtos() { }

    // ---- Público ----

    /** A média (uma casa) e quantas avaliações publicadas; nulo sem nenhuma. */
    public record Nota(double media, long total) { }

    /** {@code alunos} já vem arredondado para baixo de 10 em 10 (abaixo de 10, exato) e nulo se a consultoria não mostra. */
    public record CartaoDaConsultoria(String codigo, MarcaDaLoja marca, boolean atendeOnline, boolean atendePresencial, String cidade,
                                      String uf, String especialidades, Nota nota, Long alunos, boolean temCapa,
                                      Instant capaAtualizadaEm) { }

    public record ConsultoriasResponse(List<CartaoDaConsultoria> consultorias, long total, int pagina, int tamanho) { }

    /** {@code porNota}: quantas de 5, 4, 3, 2 e 1, nessa ordem. */
    public record ResumoDasNotas(double media, long total, List<Long> porNota) { }

    /** Como o aluno escolheu aparecer; {@code mesesDeAluno} nulo no anônimo e em quem já não é aluno ativo. */
    public record AvaliacaoPublica(int nota, String texto, String nome, String iniciais, Integer mesesDeAluno) { }

    /** Os textos à mostra, paginados; {@code total} é o de textos, não o de notas. */
    public record AvaliacoesResponse(List<AvaliacaoPublica> avaliacoes, long total, int pagina, int tamanho) { }

    /** Um antes e depois: o app escreve "Antes" e o intervalo por cima. Sem data, sem medida e sem dizer de quem é. */
    public record ResultadoPublico(UUID id, int intervaloDias) { }

    /** Seção desligada ou sem conteúdo sai vazia; {@code secoes} é a ordem escolhida. O WhatsApp só sai depois do consentimento. */
    public record PaginaDaConsultoria(String codigo, MarcaDaLoja marca, String apresentacao, String especialidades, boolean atendeOnline,
                                      boolean atendePresencial, String cidade, String uf, Integer atendeDesde, Long alunos,
                                      Long precoMensalCentavos, String instagram, boolean temWhatsapp, boolean temCapa,
                                      Instant capaAtualizadaEm, List<String> secoes, ResumoDasNotas notas,
                                      List<AvaliacaoPublica> avaliacoes, long totalDeTextos, List<ResultadoPublico> resultados,
                                      List<MembroDaPagina> equipe, String textoConsentimento) { }

    // ---- Equipe ----

    /** O estado inteiro do formulário; {@code versao} é a da configuração da página (ausente só se ela nunca foi gravada). */
    public record ConsultoriaRequest(String apresentacao, String especialidades, Boolean atendeOnline, Boolean atendePresencial,
                                     String cidade, String uf, Integer atendeDesde, Boolean mostrarAlunos, Boolean mostrarPreco,
                                     List<String> secoes, Long versao) { }

    public record ConsultoriaResponse(String apresentacao, String especialidades, boolean atendeOnline, boolean atendePresencial,
                                      String cidade, String uf, Integer atendeDesde, boolean mostrarAlunos, boolean mostrarPreco,
                                      List<String> secoes, boolean temCapa, Instant capaAtualizadaEm, Long versao) { }

    /** Como a equipe vê: o nome é o que o aluno escolheu mostrar. {@code publicada} falso = só a equipe vê. */
    public record AvaliacaoDaEquipe(UUID id, int nota, String texto, String nome, boolean publicada, boolean textoOculto,
                                    Instant atualizadaEm) { }

    public record TextoOcultoRequest(Boolean oculto) { }

    public record OrdemDaPaginaRequest(List<UUID> ids) { }

    /** Duas fotos do aluno, em qualquer ordem (a mais antiga é o "antes"). {@code semRosto}: a equipe conferiu que o rosto não aparece. */
    public record ResultadoRequest(List<UUID> fotoIds, List<Ajuste> ajustes, Boolean semRosto) { }

    public record ResultadoDaEquipe(UUID id, int intervaloDias, String nome) { }

    /** O "sim" do aluno para as fotos dele na página, e se o rosto pode aparecer. */
    public record AutorizacaoDasFotos(boolean autorizadas, boolean comRosto) { }

    // ---- Aluno ----

    /** {@code podeAvaliarEm}: quando a avaliação abre para quem acabou de chegar; nulo = já pode. */
    public record MinhaAvaliacaoResponse(boolean paginaLigada, LocalDate podeAvaliarEm, String nomeCurto, String iniciais,
                                         MinhaAvaliacao avaliacao, boolean fotosNaPagina, boolean rostoNaPagina,
                                         List<ResultadoPublico> resultados) { }

    public record MinhaAvaliacao(int nota, String texto, boolean publicar, String exibicao) { }

    public record AvaliacaoRequest(Integer nota, String texto, Boolean publicar, String exibicao) {
        @Override
        public String toString() {
            return "AvaliacaoRequest[...]";
        }
    }

    public record AutorizacaoRequest(Boolean autorizadas, Boolean comRosto) { }

    /** Exportação do titular. */
    public record AvaliacaoExportada(int nota, String texto, boolean publicada, String exibicao, Instant criadaEm, Instant atualizadaEm) { }
}
