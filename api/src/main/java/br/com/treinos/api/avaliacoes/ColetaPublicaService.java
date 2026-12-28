package br.com.treinos.api.avaliacoes;

import br.com.plataforma.comum.web.ApiError;
import br.com.treinos.api.avaliacoes.ColetaDtos.Convite;
import br.com.treinos.api.avaliacoes.ColetaDtos.EnvioPublicoRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.EnvioRequest;
import br.com.treinos.api.avaliacoes.ColetaDtos.FormularioExterno;
import br.com.treinos.api.fotos.VistaDaFoto;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.UUID;
import java.util.function.Function;
import java.util.regex.Pattern;

/**
 * Convite externo da coleta. Sem transação aqui: descobre a consultoria pelo hash do código e roda cada passo dentro dela. Toda
 * ação confere de novo o código e a confirmação de identidade. O código só existe como argumento: nunca em log nem exceção.
 */
@Service
public class ColetaPublicaService {

    private static final Pattern FORMATO_DO_CODIGO = Pattern.compile("[A-Za-z0-9_-]{43}");

    private final ColetaPublicaBusca busca;
    private final ColetaPublicaAcoes acoes;
    private final ColetaDeAvaliacaoService coletas;

    public ColetaPublicaService(ColetaPublicaBusca busca, ColetaPublicaAcoes acoes, ColetaDeAvaliacaoService coletas) {
        this.busca = busca;
        this.acoes = acoes;
        this.coletas = coletas;
    }

    public Convite consultar(String codigo) {
        return noConvite(codigo, acoes::consultar);
    }

    public FormularioExterno abrir(String codigo, String confirmacao) {
        return confirmado(codigo, confirmacao, acoes::formulario);
    }

    public UUID subirFoto(String codigo, String confirmacao, VistaDaFoto vista, byte[] arquivo) {
        return confirmado(codigo, confirmacao, a -> coletas.adicionarFoto(a.alunoId(), a.coletaId(), vista, arquivo));
    }

    public void enviar(EnvioPublicoRequest r) {
        confirmado(r.codigo(), r.confirmacao(), a -> {
            coletas.enviar(a.alunoId(), a.coletaId(), new EnvioRequest(r.data(), r.medidas(), r.observacao()));
            return a;
        });
    }

    private <T> T confirmado(String codigo, String confirmacao, Function<ColetaPublicaAcoes.Alvo, T> acao) {
        return noConvite(codigo, hash -> {
            var alvo = acoes.confirmar(hash, confirmacao).orElseThrow(() -> new ValidacaoException(
                    "Os dados não conferem.", "CONFIRMACAO_INCORRETA",
                    List.of(new ApiError.FieldError("confirmacao", "Não confere com o cadastro. Confira e tente de novo."))));
            return acao.apply(alvo);
        });
    }

    private <T> T noConvite(String codigo, Function<String, T> acao) {
        if (codigo == null || !FORMATO_DO_CODIGO.matcher(codigo).matches()) {
            throw ColetaPublicaAcoes.linkInvalido();
        }
        String hash = OpaqueTokenGenerator.hash(codigo);
        UUID consultoriaId = busca.consultoriaDoCodigo(hash).orElseThrow(ColetaPublicaAcoes::linkInvalido);
        return TenantContext.executarComo(consultoriaId, () -> acao.apply(hash));
    }
}
