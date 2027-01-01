package br.com.treinos.api.agente;

import org.springframework.stereotype.Component;

/**
 * Que modelo e com que esforço, em cada força. Treino e dieta nunca rodam no Haiku. O Haiku fica com o esforço high e o
 * raciocínio desligado ({@link ClienteClaudeAgente}); classificar o assunto, ler as fontes e buscar os temas do dia são
 * sempre dele, em qualquer força.
 */
@Component
public class MotoresDoOver {

    public enum Uso { CONVERSA, PLANO, POST }

    public record Motor(ModeloDoOver modelo, String esforco) {
        public static final Motor PADRAO = new Motor(ModeloDoOver.HAIKU, "high");
    }

    public Motor motor(ForcaDoOver forca, Uso uso) {
        return switch (forca) {
            case RAPIDO -> uso == Uso.PLANO ? new Motor(ModeloDoOver.SONNET, "low") : Motor.PADRAO;
            case EQUILIBRADO -> uso == Uso.CONVERSA ? Motor.PADRAO : new Motor(ModeloDoOver.SONNET, "medium");
            case FORTE -> new Motor(uso == Uso.CONVERSA ? ModeloDoOver.SONNET : ModeloDoOver.OPUS, "medium");
        };
    }
}
