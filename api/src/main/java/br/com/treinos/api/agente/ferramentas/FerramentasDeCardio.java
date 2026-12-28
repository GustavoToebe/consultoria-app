package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.alunos.AlunosDoEscopo;
import br.com.treinos.api.cardio.CardioDtos;
import br.com.treinos.api.cardio.CardioService;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/**
 * Leitura do cardio registrado pelo aluno. O resultado é montado campo a campo: batimento, calorias e esforço nunca vão ao
 * provedor (D7 do plano cardio-evolucao), nem inclinação, nível ou andares.
 */
@Component
class FerramentasDeCardio implements GrupoDeFerramentas {

    private static final int DIAS = 28;
    private static final int ITENS = 20;
    private static final DateTimeFormatter DIA = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    private final AlunosDoEscopo escopo;
    private final CardioService cardios;

    FerramentasDeCardio(AlunosDoEscopo escopo, CardioService cardios) {
        this.escopo = escopo;
        this.cardios = cardios;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(new FerramentaDoAgente("ver_cardios_do_aluno",
                "Cardios que o aluno registrou, do plano e por conta própria, do mais novo ao mais antigo: data, tipo, tempo, "
                        + "distância e ritmo ou velocidade. Padrão: últimos " + DIAS + " dias.",
                """
                {"type":"object","properties":{"alunoId":{"type":"string"},"dias":{"type":"integer","description":"Últimos N dias (1 a 366)."}},"required":["alunoId"]}""",
                () -> AcessoAtual.pode("REGISTRO_LER") && AcessoAtual.pode("ALUNO_LER"), this::verCardios));
    }

    private JsonNode verCardios(JsonNode entrada, ContextoDoAgente ctx) {
        AcessoAtual.exigir("REGISTRO_LER");
        AcessoAtual.exigir("ALUNO_LER");
        UUID alunoId = Dados.uuid(entrada, "alunoId");
        escopo.exigir(alunoId);
        Integer dias = Dados.inteiroNaFaixa(entrada, "dias", 1, 366);
        LocalDate hoje = LocalDate.now(Fuso.BRASILIA);
        LocalDate de = hoje.minusDays((dias == null ? DIAS : dias) - 1L);
        List<CardioDtos.DoTreinador> lista = cardios.paraTreinador(alunoId, de, hoje);
        ObjectNode r = Dados.objeto();
        r.put("de", de.toString()).put("ate", hoje.toString()).put("registros", lista.size());
        r.put("fonte", ctx.fonte("cardios registrados de " + DIA.format(de) + " a " + DIA.format(hoje)));
        ArrayNode itens = r.putArray("cardios");
        lista.stream().limit(ITENS).forEach(c -> {
            CardioDtos.Registro reg = c.registro();
            ObjectNode o = itens.addObject().put("data", String.valueOf(reg.data())).put("tipo", reg.tipo())
                    .put("tempo", tempo(reg.duracaoSeg())).put("doPlano", c.doPlano());
            if (reg.distanciaM() != null) {
                o.put("distanciaMetros", reg.distanciaM().intValue());
                String ritmo = ritmo(reg.tipo(), reg.duracaoSeg(), reg.distanciaM());
                if (ritmo != null) {
                    o.put("ritmo", ritmo);
                }
            }
        });
        if (lista.size() > ITENS) {
            r.put("cardiosDeFora", lista.size() - ITENS);
        }
        return r;
    }

    /** As unidades do app ({@code REGRAS} em {@code app/src/dominio/registroDeCardio.ts}): mude as duas juntas. */
    static String ritmo(String tipo, int segundos, int metros) {
        return switch (tipo) {
            case "ESTEIRA", "CORRIDA_AO_AR_LIVRE", "CAMINHADA" -> tempo(segundos * 1000.0 / metros) + " min/km";
            case "REMO" -> tempo(segundos * 500.0 / metros) + " /500 m";
            case "NATACAO" -> tempo(segundos * 100.0 / metros) + " /100 m";
            case "BIKE", "OUTRO" -> String.format(Locale.of("pt", "BR"), "%.1f km/h", metros * 3.6 / segundos);
            default -> null;
        };
    }

    /** "40:00" e, de uma hora em diante, "1:05:00". */
    private static String tempo(double segundos) {
        long s = Math.round(segundos);
        return s < 3600 ? "%d:%02d".formatted(s / 60, s % 60) : "%d:%02d:%02d".formatted(s / 3600, s % 3600 / 60, s % 60);
    }
}
