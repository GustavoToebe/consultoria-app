package br.com.treinos.api.push;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.time.Instant;

public final class PushDtos {

    private PushDtos() {
    }

    static final String FORMATO = "^(Exponent|Expo)PushToken\\[[A-Za-z0-9_\\-]{8,170}\\]$";

    /** O {@code toString} do record não repete o token (dado do aparelho); as mensagens de validação também não. */
    public record RegistrarRequest(
            @NotBlank(message = "Informe o token.") @Size(max = 200, message = "Token inválido.")
            @Pattern(regexp = FORMATO, message = "Token inválido.") String token,
            @NotBlank(message = "Informe a plataforma.")
            @Pattern(regexp = "ANDROID|IOS", message = "Plataforma inválida.") String plataforma) {

        @Override
        public String toString() {
            return "RegistrarRequest[" + plataforma + "]";
        }
    }

    public record RemoverRequest(
            @NotBlank(message = "Informe o token.") @Size(max = 200, message = "Token inválido.") String token) {

        @Override
        public String toString() {
            return "RemoverRequest[]";
        }
    }

    /**
     * {@code GET|PUT /eu/preferencias-de-push}: os avisos na conta do membro (pontos de atenção, interessado novo, pagamento antes
     * do aceite e resumo dos retornos). No {@code PUT}, os três de interessados são opcionais (ausente mantém).
     */
    public record PreferenciasDePush(@NotNull(message = "Informe se quer o aviso.") Boolean atencao, Boolean inscricao,
                                     Boolean inscricaoPaga, Boolean retornos) { }

    /** {@code GET|PUT /aluno/preferencias-de-push}: o lembrete diário da aluna e se ele faz sentido para ela. */
    public record PreferenciaDoLembrete(boolean lembreteDiario, boolean lembreteDisponivel) { }

    public record AlterarLembrete(@NotNull(message = "Informe se quer o lembrete.") Boolean lembreteDiario) { }

    /** Exportação do aluno (LGPD): só que existe, de que aparelho e desde quando; nunca o valor. */
    public record PushExportado(String plataforma, Instant registradoEm) { }
}
