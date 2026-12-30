package br.com.treinos.api.versao;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;

/**
 * O que a ficha do aluno pode afirmar sobre o app dele. {@code desde} é a data da versão antiga em uso (só no
 * {@code DESATUALIZADO}); {@code apkUrl} é o destino da migração quando há APK configurado (sem ela, o navegador).
 */
public record SituacaoDoApp(Situacao situacao,
                            @JsonInclude(JsonInclude.Include.NON_NULL) Instant desde,
                            @JsonInclude(JsonInclude.Include.NON_NULL) String apkUrl) {

    public enum Situacao { ATUALIZADO, DESATUALIZADO, ANDROID_ANTIGO }
}
