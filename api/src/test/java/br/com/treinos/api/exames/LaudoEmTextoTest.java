package br.com.treinos.api.exames;

import org.junit.jupiter.api.Test;

import java.time.LocalDate;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;

/** O leitor em código do laudo e o que pode sair do servidor. Nomes, documentos e valores fictícios. */
class LaudoEmTextoTest {

    private static final MarcadoresConhecidos CONHECIDOS = new MarcadoresConhecidos(Map.of("zonulina", "Zonulina"));

    private static final String LAUDO = """
            LABORATORIO FICTICIO
            Paciente: Fulano Beltrano de Teste
            CPF: 123.456.789-09  Data de nascimento: 01/02/1990
            Dr. Ciclano Exemplo CRM 0000
            Fulano Beltrano de Teste
            Data da coleta: 10/03/2026
            Glicose: 92 mg/dL 70 a 99
            AST (TGO) ........ 41 U/L * Ref.: até 40
            Zonulina 1.234,5 ng/mL
            """;

    @Test
    void leSoOQueConheceSemSobrarNada() {
        LaudoEmTexto.Leitura l = LaudoEmTexto.ler(LAUDO, CONHECIDOS);

        assertThat(l.dataColeta()).isEqualTo(LocalDate.of(2026, 3, 10));
        assertThat(l.sobrou()).isFalse();
        assertThat(l.marcadores()).extracting(ExameDtos.MarcadorProposto::nome).containsExactly("Glicose", "AST (TGO)", "Zonulina");
        assertThat(l.marcadores().get(1).foraDaFaixaNoLaudo()).isTrue();
        assertThat(l.marcadores().get(1).faixaDoLaudo()).isEqualTo("até 40");
        assertThat(l.marcadores().get(2).valor()).isEqualTo("1.234,5");
    }

    @Test
    void naDuvidaDeixaParaAIa() {
        assertThat(LaudoEmTexto.ler("Exame inventado 10 mg/dL", CONHECIDOS).sobrou()).isTrue();
        assertThat(LaudoEmTexto.ler("Glicose 92 mg/dL 88", CONHECIDOS).marcadores()).isEmpty();
        assertThat(LaudoEmTexto.ler("Coleta 10/03/2026\nColeta anterior 01/01/2026", CONHECIDOS).sobrou()).isTrue();
    }

    @Test
    void oTextoEnviadoNaoLevaNomeNemCpf() {
        String enviado = LaudoEmTexto.semIdentificacao(LAUDO, "Fulano Beltrano de Teste", CONHECIDOS);

        assertThat(enviado).doesNotContain("Fulano", "Beltrano", "123.456.789-09", "01/02/1990", "Ciclano");
        assertThat(enviado).contains("Glicose: 92 mg/dL", "AST (TGO)", "Data da coleta: 10/03/2026");
    }

    @Test
    void identificacaoSemDoisPontosOuComOValorNaLinhaSeguinteNaoSai() {
        String laudo = """
                Data Nasc. 01/02/1990
                Dt. Nasc. 02/02/1990
                Nascimento 03/02/1990
                Solicitado por: Ciclano Exemplo
                Paciente
                Beltrana Ficticia
                Médico solicitante:

                Sicrano Inventado
                Data de nascimento
                04/02/1990
                Nome do paciente:
                Data da coleta: 10/03/2026
                Convênio:
                Glicose 92 mg/dL
                """;

        String enviado = LaudoEmTexto.semIdentificacao(laudo, "Aluno Qualquer", CONHECIDOS);

        assertThat(enviado.strip()).isEqualTo("Data da coleta: 10/03/2026\nGlicose 92 mg/dL");
    }

    @Test
    void textoComNumeroNaoReconhecidoContaComoSobra() {
        for (String linha : new String[] {"Glicose 92", "Exame inventado ........ 4,5", "Relação inventada 30 *",
                "25 OH Vitamina D 32", "Contagem inventada 12 por campo"}) {
            assertThat(LaudoEmTexto.ler(linha, CONHECIDOS).sobrou()).as(linha).isTrue();
        }
        for (String linha : new String[] {"Página 1 de 2", "70 a 99", "Ref. até 40", "Idade: 30 anos", "Coleta em 10/03/2026 08:30",
                "Emitido em 10/03/2026 às 14:30", "Unidade 2", "Rua Fictícia 100", "LABORATORIO FICTICIO 24 HORAS"}) {
            assertThat(LaudoEmTexto.ler(linha, CONHECIDOS).sobrou()).as(linha).isFalse();
        }
    }

    @Test
    void confereSeOValorEstaNoLaudo() {
        assertThat(LaudoEmTexto.estaNoLaudo("92", LAUDO)).isTrue();
        assertThat(LaudoEmTexto.estaNoLaudo("1.234,5", LAUDO)).isTrue();
        assertThat(LaudoEmTexto.estaNoLaudo("9", LAUDO)).isFalse();
        assertThat(LaudoEmTexto.estaNoLaudo("93", LAUDO)).isFalse();
    }

    @Test
    void sinonimosCaemNaMesmaChave() {
        assertThat(CONHECIDOS.canonica("TGO")).isEqualTo(CONHECIDOS.canonica("AST (TGO)"));
        assertThat(new MarcadoresConhecidos(Map.of("acucar no sangue", "Glicose")).canonica("Açúcar no sangue"))
                .isEqualTo(CONHECIDOS.canonica("Glicemia de jejum"));
    }
}
