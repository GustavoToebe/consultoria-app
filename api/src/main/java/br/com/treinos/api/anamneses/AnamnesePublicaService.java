package br.com.treinos.api.anamneses;

import br.com.treinos.api.anamneses.AnamneseDtos.AnamnesePublica;
import br.com.treinos.api.anamneses.AnamneseDtos.EnviarPublicaRequest;
import br.com.treinos.api.anamneses.AnamneseDtos.FotoPublicaCriada;
import br.com.treinos.api.fotos.FotoService;
import br.com.treinos.api.questionarios.QuestionarioImagemService;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.tenant.TenantContext;
import org.springframework.stereotype.Service;

import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Página pública da anamnese por link de uso único (D8, D9, D17). Sem transação aqui: descobre a consultoria pelo hash do código
 * ({@link AnamnesePublicaBusca}) e roda cada ação com ela no {@link TenantContext}, a transação abrindo dentro do bloco. O código só
 * existe aqui como argumento: nunca em log, auditoria, exceção nem {@code toString}. Código fora do formato, inexistente, já usado ou de
 * anamnese que deixou de ser pendente: o mesmo 404. Os limites por IP são do controller.
 */
@Service
public class AnamnesePublicaService {

    /** 32 bytes aleatórios em base64 url-safe sem preenchimento (256 bits): 43 caracteres ({@code OpaqueTokenGenerator.gerar}). */
    private static final Pattern FORMATO_DO_CODIGO = Pattern.compile("[A-Za-z0-9_-]{43}");

    private final AnamnesePublicaBusca busca;
    private final AnamnesePublicaAcoes acoes;
    private final AnamneseService anamneses;
    private final FotoService fotos;

    public AnamnesePublicaService(AnamnesePublicaBusca busca, AnamnesePublicaAcoes acoes, AnamneseService anamneses, FotoService fotos) {
        this.busca = busca;
        this.acoes = acoes;
        this.anamneses = anamneses;
        this.fotos = fotos;
    }

    /** O hash do código e a consultoria dele; o código nunca passa daqui. */
    private record Alvo(String hash, UUID consultoriaId) {
        @Override
        public String toString() {
            return "Alvo[...]";
        }
    }

    public AnamnesePublica consultar(String codigo) {
        Alvo alvo = alvo(codigo);
        return TenantContext.executarComo(alvo.consultoriaId(), () -> acoes.consultar(alvo.hash()));
    }

    public QuestionarioImagemService.Imagem imagem(String codigo, UUID imagemId) {
        Alvo alvo = alvo(codigo);
        return TenantContext.executarComo(alvo.consultoriaId(), () -> acoes.imagem(alvo.hash(), imagemId));
    }

    /** O arquivo é conferido e gravado pelo {@code FotoService} (HTTP do bucket fora da transação); aqui só se acha a anamnese do código. */
    public FotoPublicaCriada subirFoto(String codigo, byte[] arquivo) {
        Alvo alvo = alvo(codigo);
        return TenantContext.executarComo(alvo.consultoriaId(), () -> {
            var destino = acoes.alvoDasFotos(alvo.hash());
            return new FotoPublicaCriada(fotos.subirNaAnamnese(destino.alunoId(), destino.anamneseId(), arquivo));
        });
    }

    public void removerFoto(String codigo, UUID fotoId) {
        Alvo alvo = alvo(codigo);
        TenantContext.executarComo(alvo.consultoriaId(), () -> {
            var destino = acoes.alvoDasFotos(alvo.hash());
            fotos.removerDaAnamnese(destino.alunoId(), destino.anamneseId(), fotoId);
            return null;
        });
    }

    public void enviar(EnviarPublicaRequest r) {
        Alvo alvo = alvo(r.codigo());
        TenantContext.executarComo(alvo.consultoriaId(), () -> {
            anamneses.enviarPorLink(alvo.hash(), r.questionarioVersaoId(), r.respostas());
            return null;
        });
    }

    private Alvo alvo(String codigo) {
        if (codigo == null || !FORMATO_DO_CODIGO.matcher(codigo).matches()) {
            throw AnamnesePublicaAcoes.linkInvalido();
        }
        String hash = OpaqueTokenGenerator.hash(codigo);
        UUID consultoriaId = busca.consultoriaDoCodigo(hash).orElseThrow(AnamnesePublicaAcoes::linkInvalido);
        return new Alvo(hash, consultoriaId);
    }
}
