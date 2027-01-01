package br.com.treinos.api.vitrine;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import br.com.treinos.api.fotos.ComparacaoDeFotosService.Ajuste;
import br.com.treinos.api.profissionais.ProfissionaisDtos.MembroDaPagina;
import br.com.treinos.api.vitrine.VitrineDtos.MarcaDaLoja;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contratos da página pública da consultoria, da lista de consultorias e da avaliação do aluno (V617 a V621). O corpo não usa Bean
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

    /** {@code codigo} e {@code versao} são nulos enquanto a página nunca foi gravada. {@code secoes}: as à mostra, na ordem. */
    public record ConsultoriaResponse(boolean publicada, String codigo, String apresentacao, String especialidades, boolean atendeOnline,
                                      boolean atendePresencial, String cidade, String uf, Integer atendeDesde, boolean mostrarAlunos,
                                      boolean mostrarPreco, List<String> secoes, boolean temCapa, Instant capaAtualizadaEm,
                                      Long versao) { }

    public record PublicacaoDaConsultoriaRequest(Boolean publicada) { }

    /** Um texto que o aluno publicou; o nome é o que ele escolheu mostrar. {@code escolhida} = está na página. */
    public record AvaliacaoDaEquipe(UUID id, int nota, String texto, String nome, boolean escolhida, Instant atualizadaEm) { }

    /** {@code notas} nulo sem nenhuma publicada; conta também as sem texto. */
    public record AvaliacoesDaEquipeResponse(ResumoDasNotas notas, List<AvaliacaoDaEquipe> avaliacoes) { }

    /** Os ids na ordem em que aparecem. */
    public record OrdemDaPaginaRequest(List<UUID> ids) { }

    /** A avaliação como a equipe a leu: a data diz se ela ainda é a mesma. */
    public record AvaliacaoEscolhida(UUID id, Instant atualizadaEm) { }

    /** Na ordem em que aparecem; o que ficar de fora sai da página. */
    public record EscolhaDasAvaliacoesRequest(List<AvaliacaoEscolhida> avaliacoes) { }

    /** Duas fotos do aluno, em qualquer ordem (a mais antiga é o "antes"). {@code semRosto}: a equipe conferiu que o rosto não aparece. */
    public record ResultadoRequest(List<UUID> fotoIds, List<Ajuste> ajustes, Boolean semRosto) { }

    public record ResultadoDaEquipe(UUID id, UUID alunoId, String nome, int intervaloDias, boolean comRosto) { }

    /** Quem deu o "sim" para as fotos: é de quem a equipe pode montar um resultado. */
    public record AlunoAutorizado(UUID alunoId, String nome, boolean comRosto) { }

    // ---- Aluno ----

    /**
     * {@code nomeCurto} ("Ana M.") e {@code iniciais} ("A. M.") são a prévia de como o aluno aparece. {@code avaliacao} nula = ainda
     * não avaliou. {@code podeAutorizarFotos} falso = menor de idade ou sem data de nascimento no cadastro.
     */
    public record MinhaAvaliacaoResponse(boolean paginaPublicada, String nomeCurto, String iniciais, MinhaAvaliacao avaliacao,
                                         boolean podeAvaliar, boolean podeAutorizarFotos, boolean fotosNaPagina, boolean rostoNaPagina, List<ResultadoPublico> resultados) { }

    public record MinhaAvaliacao(int nota, String texto, boolean publicar, String exibicao) { }

    public record AvaliacaoRequest(Integer nota, String texto, Boolean publicar, String exibicao) {
        @Override
        public String toString() {
            return "AvaliacaoRequest[...]";
        }
    }

    public record AutorizacaoRequest(Boolean autorizadas, Boolean comRosto) { }

    /** Pedido público do link de retirada. */
    public record LinkDeRetiradaRequest(@NotBlank @Size(max = 254) String email, @Size(max = 2048) String turnstileToken) {
        @Override
        public String toString() {
            return "LinkDeRetiradaRequest[...]";
        }
    }

    /** O token do link do e-mail, só no corpo: só lê o que há para retirar. */
    public record LinkRecebidoRequest(@NotBlank @Size(max = 100) String codigo) {
        @Override
        public String toString() {
            return "LinkRecebidoRequest[...]";
        }
    }

    public record OQueRetirar(boolean avaliacao, boolean fotos) { }

    /** O toque em confirmar: o que retirar (ausente = não). */
    public record RetiradaPorLinkRequest(@NotBlank @Size(max = 100) String codigo, Boolean avaliacao, Boolean fotos) {
        @Override
        public String toString() {
            return "RetiradaPorLinkRequest[...]";
        }
    }

    public record LinkDeRetiradaPedido(String mensagem) { }

    // ---- Exportação do titular ----

    public record AvaliacaoExportada(int nota, String texto, boolean publicada, String exibicao, Instant criadaEm, Instant atualizadaEm) { }

    public record FotosNaPaginaExportadas(Instant autorizadasEm, boolean comRosto, List<VitrineResultadoRepository.Exportado> resultados) { }

    /** O que há dele para a página da consultoria; cada parte nula se não houver. */
    public record VitrineExportada(AvaliacaoExportada avaliacao, FotosNaPaginaExportadas fotosNaPagina) { }
}
