package br.com.treinos.api.conversas;

import br.com.treinos.api.tenant.TenantContext;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.stream.Collectors;

/**
 * O anexo de cada mensagem: o que a tela mostra, o que o webhook anuncia e o que sai quando a mensagem é apagada. Os bytes são
 * buscados depois, pelo {@link MidiaDaFila}. Nome do arquivo é dado pessoal: cifrado no banco e nunca em log.
 */
@Component
public class AnexosDasMensagens {

    static final int NOME_MAXIMO = 200;

    /**
     * {@code pronta}: já dá para abrir ({@code GET .../midia}); antes disso está chegando ou subindo. {@code conversaId}: o balão
     * monta o endereço com ele sem depender de quem o desenha.
     */
    public record Midia(UUID conversaId, String tipoMime, long bytes, String nome, boolean pronta) {
        @Override
        public String toString() {
            return "Midia[" + tipoMime + "]";
        }
    }

    private final MidiaRepository midias;
    private final CifraDasConversas cifra;
    private final BucketDeMidia bucket;

    AnexosDasMensagens(MidiaRepository midias, CifraDasConversas cifra, BucketDeMidia bucket) {
        this.midias = midias;
        this.cifra = cifra;
        this.bucket = bucket;
    }

    Map<UUID, Midia> de(List<Mensagem> mensagens) {
        if (mensagens.isEmpty()) {
            return Map.of();
        }
        Map<UUID, UUID> conversaDe = mensagens.stream().collect(Collectors.toMap(Mensagem::getId, Mensagem::getConversaId, (a, b) -> a));
        Map<UUID, Midia> achadas = new HashMap<>();
        for (MidiaDoWhatsApp m : midias.findByMensagemIdIn(conversaDe.keySet())) {
            achadas.put(m.getMensagemId(), new Midia(conversaDe.get(m.getMensagemId()), m.getTipoMime(), m.getBytes(),
                    cifra.decifrar(m.getConsultoriaId(), m.getNomeCifrado()), m.getSituacao() == MidiaDoWhatsApp.Situacao.PRONTA));
        }
        return achadas;
    }

    /**
     * A mensagem nova do webhook ({@code daMeta}: o item como a Meta mandou). Sem bucket, sem id ou com tipo que não se guarda,
     * fica sem anexo e a tela manda ver no celular.
     */
    void receber(Mensagem mensagem, JsonNode daMeta) {
        JsonNode arquivo = daMeta.path(daMeta.path("type").asString(""));
        String id = arquivo.path("id").asString("");
        String mime = TiposDeMidia.limpo(arquivo.path("mime_type").asString(""));
        if (!bucket.ligado() || !MetaDeMidia.idValido(id) || !TiposDeMidia.guardaRecebido(mime)) {
            return;
        }
        String nome = nomeLimpo(arquivo.path("filename").asString(""));
        midias.save(MidiaDoWhatsApp.aBaixar(mensagem.getId(), id, mime,
                nome == null ? null : cifra.cifrar(TenantContext.get(), nome)));
    }

    /** Apagada para todos: o arquivo sai também. */
    void soltar(UUID mensagemId) {
        midias.findByMensagemId(mensagemId).ifPresent(MidiaDoWhatsApp::soltar);
    }

    /** Sem caminho e sem caractere de controle; cortado; vazio vira nulo. */
    static String nomeLimpo(String nome) {
        if (nome == null) {
            return null;
        }
        String limpo = nome.replaceAll("[\\p{Cntrl}\\p{Cf}]", "").replaceAll("^.*[/\\\\]", "").strip();
        if (limpo.length() > NOME_MAXIMO) {
            limpo = limpo.substring(limpo.length() - NOME_MAXIMO); // o fim é a extensão
        }
        return limpo.isEmpty() ? null : limpo;
    }
}
