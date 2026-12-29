package br.com.treinos.api.whatsapp;

import br.com.treinos.api.whatsapp.WhatsAppEnvio.Situacao;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class MotivosDoAvisoTest {

    @Test
    void todoMotivoDeCancelamentoQueAApiGravaTemFrasePropria() {
        List<String> gravados = List.of(PreparoDoAviso.ALUNO_INATIVO, PreparoDoAviso.OPT_IN_DESLIGADO, PreparoDoAviso.ALUNO_DESLIGOU,
                PreparoDoAviso.SEM_CONEXAO, PreparoDoAviso.SEM_MODELO, PreparoDoAviso.SEM_TELEFONE,
                AvisosDoAlunoService.ALUNO_DESLIGOU, "ALUNO_ANONIMIZADO", "CONEXAO_REMOVIDA", "EXPIRADO", "FINANCEIRO_DESLIGADO",
                "TESTE_ENCERRADO", "COBRANCA_NAO_ABERTA", "NAO_E_MENSALIDADE", "NAO_E_MAIS_DEVIDO", "CONTRATACAO_NAO_ATIVA");
        assertThat(gravados).allSatisfy(codigo -> assertThat(MotivosDoAviso.de(Situacao.CANCELADO, codigo, "META_132001"))
                .isNotEqualTo(MotivosDoAviso.NAO_ENVIADO).doesNotContain("_", "META_", "Modelo não aprovado"));
        assertThat(MotivosDoAviso.de(Situacao.CANCELADO, "SEM_TELEFONE", null)).isEqualTo("Aluno sem telefone");
        assertThat(MotivosDoAviso.de(Situacao.CANCELADO, "OPT_IN_DESLIGADO", null)).isEqualTo("O aluno desligou os avisos");
    }

    @Test
    void falhaLeSoOCodigoDoErroEODesconhecidoNuncaSaiCru() {
        assertThat(MotivosDoAviso.de(Situacao.FALHOU, "SEM_TELEFONE", "META_132001")).isEqualTo("Modelo não aprovado pela Meta");
        for (String codigo : new String[] {"META_999999", "META_FALHA", "HTTP_500", "IllegalStateException", null}) {
            assertThat(MotivosDoAviso.de(Situacao.FALHOU, null, codigo)).isEqualTo(MotivosDoAviso.FALHA);
        }
        assertThat(MotivosDoAviso.de(Situacao.CANCELADO, "OUTRA_COISA", null)).isEqualTo(MotivosDoAviso.NAO_ENVIADO);
        assertThat(MotivosDoAviso.de(Situacao.CANCELADO, null, null)).isEqualTo(MotivosDoAviso.NAO_ENVIADO);
    }

    @Test
    void asOutrasSituacoesNaoTemMotivo() {
        for (Situacao s : List.of(Situacao.PENDENTE, Situacao.ENVIADO, Situacao.ENTREGUE, Situacao.LIDO)) {
            assertThat(MotivosDoAviso.de(s, "SEM_TELEFONE", "META_190")).isNull();
        }
    }
}
