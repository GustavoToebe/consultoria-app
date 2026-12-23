package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.AcaoSensivel;
import br.com.treinos.api.agente.PropostasDoAgente;
import br.com.treinos.api.pagamentos.CobrancaParaOAssistente;
import br.com.treinos.api.pagamentos.FormaDePagamento;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;

import java.time.LocalDate;
import java.time.YearMonth;
import java.time.format.DateTimeParseException;
import java.util.List;
import java.util.UUID;

/**
 * Dinheiro, exclusão e acesso: a ferramenta só PROPÕE. O modelo nunca recebe valor, vencimento nem situação de cobrança ou de acesso,
 * só que o cartão foi mostrado ou um texto fixo de recusa.
 */
@Component
class FerramentasDeAcaoSensivel implements GrupoDeFerramentas {

    private final PropostasDoAgente propostas;

    FerramentasDeAcaoSensivel(PropostasDoAgente propostas) {
        this.propostas = propostas;
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(
                new FerramentaDoAgente("propor_acao_cobranca",
                        "Mostra ao treinador o cartão de confirmação para mudar o vencimento (MUDAR_VENCIMENTO, com novoVencimento) ou registrar "
                                + "um pagamento já recebido (REGISTRAR_PAGAMENTO, com data e forma) de UMA cobrança em aberto do aluno. NÃO faz nada: "
                                + "só ele confirma. Use só data e forma que ele escreveu; se faltar, pergunte. Uma por mensagem.",
                        """
                        {"type":"object","properties":{"acao":{"type":"string","enum":["MUDAR_VENCIMENTO","REGISTRAR_PAGAMENTO"]},\
                        "alunoId":{"type":"string"},\
                        "mesDoVencimento":{"type":"string","description":"aaaa-mm, só se o treinador disser de qual mês é a cobrança."},\
                        "novoVencimento":{"type":"string","description":"aaaa-mm-dd"},\
                        "data":{"type":"string","description":"Dia do pagamento, aaaa-mm-dd"},\
                        "forma":{"type":"string","enum":["DINHEIRO","PIX_DIRETO","TRANSFERENCIA","OUTRO"]}},"required":["acao","alunoId"]}""",
                        () -> propostas.pode(AcaoSensivel.COBRANCA_VENCIMENTO), this::cobranca),
                new FerramentaDoAgente("propor_exclusao_plano",
                        "Mostra ao treinador o cartão de confirmação para excluir UM treino ou dieta do aluno que nunca foi publicado. NÃO exclui: "
                                + "só ele confirma. Uma por mensagem.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"planoId":{"type":"string"},\
                        "tipo":{"type":"string","enum":["TREINO","DIETA"]}},"required":["alunoId","planoId","tipo"]}""",
                        () -> propostas.pode(AcaoSensivel.TREINO_EXCLUIR) || propostas.pode(AcaoSensivel.DIETA_EXCLUIR), this::exclusao),
                new FerramentaDoAgente("propor_acesso_aluno",
                        "Mostra ao treinador o cartão de confirmação para desativar ou reativar o acesso de UM aluno ao app. NÃO muda nada: só ele "
                                + "confirma. Uma por mensagem.",
                        """
                        {"type":"object","properties":{"alunoId":{"type":"string"},"acao":{"type":"string","enum":["DESATIVAR","REATIVAR"]}},\
                        "required":["alunoId","acao"]}""",
                        () -> propostas.pode(AcaoSensivel.ACESSO_DESATIVAR), this::acesso));
    }

    private JsonNode cobranca(JsonNode in, ContextoDoAgente ctx) {
        boolean vencimento = primeira(in, "acao", "MUDAR_VENCIMENTO", "REGISTRAR_PAGAMENTO");
        UUID alunoId = Dados.uuid(in, "alunoId");
        LocalDate data = FerramentasDeFicha.data(in, vencimento ? "novoVencimento" : "data");
        if (data == null) throw new ErroDaFerramenta(vencimento ? "Pergunte ao treinador o novo vencimento." : "Pergunte ao treinador o dia do pagamento.");
        if (vencimento) {
            CobrancaParaOAssistente.exigirNovoVencimento(data);
            return mostrar(ctx, AcaoSensivel.COBRANCA_VENCIMENTO, alunoId, null, mes(in), data, null);
        }
        FormaDePagamento forma = FormaDePagamento.MANUAIS.stream().filter(f -> f.name().equals(Dados.texto(in, "forma"))).findFirst()
                .orElseThrow(() -> new ErroDaFerramenta("Pergunte ao treinador a forma do pagamento: dinheiro, Pix, transferência ou outra."));
        CobrancaParaOAssistente.exigirPagamento(data, forma);
        return mostrar(ctx, AcaoSensivel.COBRANCA_PAGAMENTO, alunoId, null, mes(in), data, forma);
    }

    private JsonNode exclusao(JsonNode in, ContextoDoAgente ctx) {
        AcaoSensivel acao = primeira(in, "tipo", "TREINO", "DIETA") ? AcaoSensivel.TREINO_EXCLUIR : AcaoSensivel.DIETA_EXCLUIR;
        return mostrar(ctx, acao, Dados.uuid(in, "alunoId"), Dados.uuid(in, "planoId"), null, null, null);
    }

    private JsonNode acesso(JsonNode in, ContextoDoAgente ctx) {
        AcaoSensivel acao = primeira(in, "acao", "DESATIVAR", "REATIVAR") ? AcaoSensivel.ACESSO_DESATIVAR : AcaoSensivel.ACESSO_REATIVAR;
        return mostrar(ctx, acao, Dados.uuid(in, "alunoId"), null, null, null, null);
    }

    private JsonNode mostrar(ContextoDoAgente ctx, AcaoSensivel acao, UUID alunoId, UUID planoId, YearMonth mes, LocalDate data,
                             FormaDePagamento forma) {
        propostas.propor(ctx, acao, alunoId, planoId, mes, data, forma);
        return Dados.objeto().put("ok", true)
                .put("observacao", "Cartão mostrado. Nada foi feito: só as duas confirmações do treinador no cartão executam.");
    }

    /** Verdadeiro para a primeira opção, falso para a segunda; outra coisa é erro. */
    private static boolean primeira(JsonNode in, String campo, String primeira, String segunda) {
        String v = Dados.textoObrigatorio(in, campo);
        if (v.equals(primeira)) return true;
        if (v.equals(segunda)) return false;
        throw new ErroDaFerramenta("O campo '" + campo + "' é " + primeira + " ou " + segunda + ".");
    }

    private static YearMonth mes(JsonNode in) {
        String t = Dados.texto(in, "mesDoVencimento");
        if (t == null) return null;
        try {
            return YearMonth.parse(t);
        } catch (DateTimeParseException e) {
            throw new ErroDaFerramenta("O campo 'mesDoVencimento' deve ser aaaa-mm.");
        }
    }
}
