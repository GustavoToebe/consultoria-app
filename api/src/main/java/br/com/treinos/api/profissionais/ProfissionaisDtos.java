package br.com.treinos.api.profissionais;

import br.com.treinos.api.vitrine.VitrineDtos.MarcaDaLoja;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

/**
 * Contrato do perfil profissional. O corpo do perfil não usa Bean Validation (daria 400): a recusa é 422
 * {@code PERFIL_PROFISSIONAL_INVALIDO} com {@code fieldErrors}, sem repetir o valor. Dinheiro em centavos.
 */
public final class ProfissionaisDtos {

    private ProfissionaisDtos() { }

    /** O estado inteiro do formulário; {@code versao} ausente só na primeira gravação. */
    public record PerfilRequest(String nomePublico, String apresentacao, String formacao, String especialidades, Boolean atendeOnline,
                                Boolean atendePresencial, String cidade, String uf, Long precoMensalCentavos, Boolean mostrarPlanos,
                                String avaliacaoInicial, String whatsapp, String registroProfissional, List<ItemDaOferta> oferta,
                                UUID planoDestacadoId, Long versao) { }

    /** Uma linha de "O que você recebe"; {@code icone} é um código de {@code PerfilProfissionalService.ICONES_DA_OFERTA}. */
    public record ItemDaOferta(String icone, String texto) { }

    public record PublicacaoRequest(boolean publicado) { }

    public record EnderecoRequest(String endereco) { }

    /** Para onde um {@code /t/nome} leva: o perfil e o nome em uso (diferente do pedido quando o link é antigo). */
    public record EnderecoPublico(String codigo, String endereco) { }

    /** O número conferido e a {@code versao} lida: se o perfil mudou desde então, 409. */
    public record VerificacaoRequest(String registroProfissional, String fonte, LocalDate validaAte, Long versao) { }

    public record Verificacao(LocalDate verificadoEm, LocalDate validaAte, String fonte, boolean vigente) { }

    /** O perfil para a equipe. {@code id}, {@code codigo} e {@code versao} são nulos enquanto nunca foi salvo. */
    public record PerfilResponse(UUID id, String codigo, boolean publicado, String nomePublico, String apresentacao, String formacao,
                                 String especialidades, boolean atendeOnline, boolean atendePresencial, String cidade, String uf,
                                 Long precoMensalCentavos, boolean mostrarPlanos, String avaliacaoInicial, String whatsapp,
                                 String registroProfissional, Verificacao verificacao, boolean temFoto, Instant fotoAtualizadaEm,
                                 Long versao, List<ItemDaOferta> oferta, UUID planoDestacadoId, boolean temCapa,
                                 Instant capaAtualizadaEm, String endereco) {

        /** Para a equipe ver os dos outros: o número só interessa ao dono (e a quem consentiu o contato). */
        PerfilResponse semWhatsapp() {
            return new PerfilResponse(id, codigo, publicado, nomePublico, apresentacao, formacao, especialidades, atendeOnline,
                    atendePresencial, cidade, uf, precoMensalCentavos, mostrarPlanos, avaliacaoInicial, null, registroProfissional,
                    verificacao, temFoto, fotoAtualizadaEm, versao, oferta, planoDestacadoId, temCapa, capaAtualizadaEm, endereco);
        }
    }

    public record PlanoDoPerfil(String nome, String periodicidade, Long valorCentavos, boolean destaque) { }

    /**
     * A página pública do profissional (e a prévia). Sem id de consultoria nem de usuário e <b>sem o WhatsApp</b>: o número só sai
     * depois do consentimento ({@link InteresseRecebido}). {@code registroConferidoEm} só vem com o selo vigente.
     */
    public record PerfilPublico(String codigo, String nome, String apresentacao, String formacao, String especialidades,
                                boolean atendeOnline, boolean atendePresencial, String cidade, String uf, Long precoMensalCentavos,
                                String avaliacaoInicial, String registroProfissional, LocalDate registroConferidoEm, boolean temFoto,
                                Instant fotoAtualizadaEm, boolean temWhatsapp, List<PlanoDoPerfil> planos, MarcaDaLoja marca,
                                String codigoDaLoja, String textoConsentimento, List<AtendimentoDoPerfil> atendimentos,
                                List<ItemDaOferta> oferta, boolean temCapa, Instant capaAtualizadaEm, String endereco) { }

    /** Um link de reserva ativo do profissional (`/reservar/<codigo>`). */
    public record AtendimentoDoPerfil(String codigo, String nome, int duracaoMinutos) { }

    /** Quem atende, na página pública da consultoria: só o que a busca já mostra, mais os links de reserva dele. */
    public record MembroDaPagina(String codigo, String nome, String especialidades, LocalDate registroConferidoEm, boolean temFoto,
                                 Instant fotoAtualizadaEm, List<AtendimentoDoPerfil> atendimentos) { }

    public record CartaoDoProfissional(String codigo, String nome, String especialidades, boolean atendeOnline, boolean atendePresencial,
                                       String cidade, String uf, Long precoMensalCentavos, LocalDate registroConferidoEm,
                                       boolean temFoto, Instant fotoAtualizadaEm, String consultoria) { }

    public record ProfissionaisResponse(List<CartaoDoProfissional> profissionais, long total, int pagina, int tamanho) { }

    public record InteresseRequest(@NotBlank @Size(max = 120) String nome, @NotBlank @Size(max = 30) String whatsapp,
                                   Boolean ciencia, String turnstileToken, @NotBlank @Size(max = 500) String textoConsentimento) {
        @Override
        public String toString() {
            return "InteresseRequest[...]";
        }
    }

    /** {@code whatsapp} do profissional (nulo se ele não informou), para o app abrir a conversa. */
    public record InteresseRecebido(String mensagem, String whatsapp) { }
}
