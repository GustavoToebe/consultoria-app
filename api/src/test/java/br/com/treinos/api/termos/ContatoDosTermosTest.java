package br.com.treinos.api.termos;

import org.junit.jupiter.api.Test;

import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;

class ContatoDosTermosTest {

    @Test
    void comTudoPreenchidoListaNomeWhatsAppEEmail() {
        assertThat(ContatoDosTermos.montar("Equipe Fictícia", "(45) 99999-8888", "contato@exemplo.test")).isEqualTo(
                "- **Consultoria:** Equipe Fictícia\n- **WhatsApp:** (45) 99999-8888\n- **E-mail:** contato@exemplo.test");
    }

    @Test
    void comUmCanalSoMostraOQueExiste() {
        assertThat(ContatoDosTermos.montar("Equipe Fictícia", " ", "contato@exemplo.test"))
                .isEqualTo("- **Consultoria:** Equipe Fictícia\n- **E-mail:** contato@exemplo.test");
        assertThat(ContatoDosTermos.montar("Equipe Fictícia", "(45) 99999-8888", null))
                .isEqualTo("- **Consultoria:** Equipe Fictícia\n- **WhatsApp:** (45) 99999-8888");
    }

    @Test
    void semCanalMostraONomeEFalarPeloApp() {
        assertThat(ContatoDosTermos.montar("Equipe Fictícia", null, ""))
                .isEqualTo("- **Consultoria:** Equipe Fictícia\n\nFale com o seu treinador pelo app.");
    }

    @Test
    void semConsultoriaSoAFraseENuncaOColchete() {
        String contato = ContatoDosTermos.montar(null, null, null);
        assertThat(contato).isEqualTo("Fale com o seu treinador pelo app.").doesNotContain("[", "{{");
    }

    @Test
    void nomeComAsteriscoOuQuebraNaoLigaONegritoNemQuebraOItem() {
        assertThat(ContatoDosTermos.montar("**Equipe**\nFictícia", "(45) 99999-8888", null))
                .isEqualTo("- **Consultoria:** Equipe Fictícia\n- **WhatsApp:** (45) 99999-8888");
    }

    @Test
    void oMarcadorEstaNoTermoDeUsoESaiAoMontar() {
        Termos.Documento termo = Termos.documentos("X").getFirst();
        assertThat(termo.id()).isEqualTo("TERMO_USO");
        assertThat(termo.texto()).contains("## 8. Contato\nX").doesNotContain(ContatoDosTermos.MARCADOR, "PREENCHER]");
        assertThat(Termos.documentos("X")).allSatisfy(d -> assertThat(d.texto()).doesNotContain("RASCUNHO", "{{"));
        // O contato de privacidade do aviso usa o mesmo marcador (decisão de 28/11, a confirmar com o advogado do cliente).
        assertThat(Termos.documentos("X").get(1).texto()).contains("**Contato para assuntos de privacidade:** X\n");
    }

    @Test
    void noAvisoOContatoFicaNaLinhaDoRotuloENoTermoContinuaEmItens() {
        List<Termos.Documento> docs = Termos.documentos(ContatoDosTermos.montar("Equipe Fictícia", "(45) 99999-8888", "contato@exemplo.test"));
        assertThat(docs.getFirst().texto()).contains("## 8. Contato\n- **Consultoria:** Equipe Fictícia\n- **WhatsApp:** (45) 99999-8888\n- **E-mail:** contato@exemplo.test");
        assertThat(docs.get(1).texto()).contains("- **Contato para assuntos de privacidade:** **Consultoria:** Equipe Fictícia **WhatsApp:** (45) 99999-8888 "
                + "**E-mail:** contato@exemplo.test\n\n## 2.");
        // Só o nome: a frase vem depois de um ponto; sem nada (página pública), só a frase.
        assertThat(Termos.documentos(ContatoDosTermos.montar("Equipe Fictícia", null, null)).get(1).texto())
                .contains("privacidade:** **Consultoria:** Equipe Fictícia. Fale com o seu treinador pelo app.\n\n## 2.");
        assertThat(Termos.documentos(ContatoDosTermos.montar(null, null, null)).get(1).texto())
                .contains("privacidade:** Fale com o seu treinador pelo app.\n\n## 2.");
    }

    /** Colchete de modelo (`[CONTATO … PREENCHER]`, `[REVISAR …]`) ou marcador `{{…}}` não resolvido: nunca no texto servido. */
    static final java.util.regex.Pattern COLCHETE_DE_MODELO =
            java.util.regex.Pattern.compile("\\[[A-ZÀ-Ú][^\\]]*(PREENCHER|REVISAR|CONTATO)[^\\]]*\\]|\\{\\{");

    @Test
    void nenhumColcheteDeModeloNemMarcadorSobraNoTextoServido() {
        for (String contato : new String[] {ContatoDosTermos.montar(null, null, null), ContatoDosTermos.montar("Equipe", "(45) 99999-8888", "a@b.test")}) {
            assertThat(Termos.documentos(contato)).allSatisfy(d -> assertThat(COLCHETE_DE_MODELO.matcher(d.texto()).find())
                    .as("colchete de modelo em %s", d.id()).isFalse());
        }
    }

    @Test
    void notaInternaSaiDoTextoEFicaSoNaListaDaEquipeSemMexerNoTextoEmVolta() {
        String aviso = Termos.documentos("X").get(1).texto();
        assertThat(aviso).doesNotContain("REVISAR COM ADVOGADO", "base legal da transferência", "base legal e transferência")
                .contains("Conta >\nPrivacidade.\n\n**Avaliação da consultoria.**")
                .contains("do cadastro para conferir.\n\n**Assistente e inteligência artificial**")
                .contains("montando o seu plano sem ele.\n\n**Avisos pelo WhatsApp (opcional).**")
                .contains("inclusive os requisitos de uso limitado.\n\n**YouTube.**")
                .contains("para buscá-la.\n\n**Seus posts.**")
                .contains("\"Usar nos meus posts\".\n\n## 6.")
                .contains("feita com as\nmedidas de segurança descritas abaixo.\n\n## 7.");
        // Na ordem do texto: §4 (ranking), §5 (importação assistida, assistente, saúde, valores, WhatsApp e Google Agenda) e depois §6 (servidor no Canadá).
        assertThat(Termos.notasInternas()).containsExactly(
                new Termos.NotaInterna("AVISO_PRIVACIDADE", "Aviso de privacidade",
                        "base legal para exibir o aluno no ranking sem pedido prévio, com saída a qualquer momento"),
                new Termos.NotaInterna("AVISO_PRIVACIDADE", "Aviso de privacidade", "base legal e transferência internacional para o provedor de IA"),
                new Termos.NotaInterna("AVISO_PRIVACIDADE", "Aviso de privacidade",
                        "dados de alunos e de interessados enviados ao provedor de IA e transferência internacional"),
                new Termos.NotaInterna("AVISO_PRIVACIDADE", "Aviso de privacidade",
                        "dado de saúde (anamnese, exames e fotos) enviado ao provedor de IA; base legal e transferência internacional"),
                new Termos.NotaInterna("AVISO_PRIVACIDADE", "Aviso de privacidade",
                        "valores e pagamentos de alunos citados pela equipe na conversa e enviados ao provedor de IA"),
                new Termos.NotaInterna("AVISO_PRIVACIDADE", "Aviso de privacidade",
                        "envio de dados à Meta e transferência internacional"),
                new Termos.NotaInterna("AVISO_PRIVACIDADE", "Aviso de privacidade",
                        "envio de dados de compromisso ao Google e transferência internacional"),
                new Termos.NotaInterna("AVISO_PRIVACIDADE", "Aviso de privacidade", "base legal da transferência internacional"));
    }
}
