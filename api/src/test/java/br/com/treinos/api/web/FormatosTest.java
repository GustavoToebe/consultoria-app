package br.com.treinos.api.web;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.Documentos;
import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Formatos do cadastro. CPFs são fictícios: gerados por cálculo do dígito verificador ({@link Documentos}). */
class FormatosTest {

    @Test
    void cpfValidoSaiFormatadoComOuSemPontuacao() {
        // 529.982.247-25 é o CPF de teste conhecido (nove dígitos de exemplo mais os verificadores).
        assertThat(Documentos.comVerificadores("529982247")).isEqualTo("529.982.247-25");
        assertThat(Formatos.cpf("529.982.247-25")).isEqualTo("529.982.247-25");
        assertThat(Formatos.cpf("52998224725")).isEqualTo("529.982.247-25");
        assertThat(Formatos.cpf("  529 982 247 25 ")).isEqualTo("529.982.247-25");
        for (int i = 0; i < 50; i++) {
            String gerado = Documentos.cpf();
            assertThat(Formatos.cpf(Documentos.semPontuacao(gerado))).isEqualTo(gerado);
        }
    }

    @Test
    void cpfVazioViraNulo() {
        assertThat(Formatos.cpf(null)).isNull();
        assertThat(Formatos.cpf("")).isNull();
        assertThat(Formatos.cpf("   ")).isNull();
    }

    @Test
    void cpfInvalidoNaoRepeteOValorNaMensagem() {
        for (String ruim : new String[] {"529.982.247-26", "111.111.111-11", "000.000.000-00", "529.982.247", "529.982.247-255", "abc"}) {
            assertThatThrownBy(() -> Formatos.cpf(ruim)).isInstanceOf(BadRequestException.class)
                    .hasMessage("CPF inválido.");
        }
    }

    @Test
    void cepSaiFormatado() {
        assertThat(Formatos.cep("85800000")).isEqualTo("85800-000");
        assertThat(Formatos.cep("85800-000")).isEqualTo("85800-000");
        assertThat(Formatos.cep(" ")).isNull();
        assertThatThrownBy(() -> Formatos.cep("8580-000")).isInstanceOf(BadRequestException.class).hasMessage("CEP inválido.");
    }

    @Test
    void ufEmMaiusculasEDas27Siglas() {
        assertThat(Formatos.UFS).hasSize(27);
        assertThat(Formatos.uf(" pr ")).isEqualTo("PR");
        assertThat(Formatos.uf("")).isNull();
        assertThatThrownBy(() -> Formatos.uf("XX")).isInstanceOf(BadRequestException.class).hasMessage("UF inválida.");
    }

    @Test
    void telefoneContinuaComOMesmoFormato() {
        assertThat(Formatos.telefone("45999998888")).isEqualTo("(45) 99999-8888");
        assertThat(Formatos.telefone("+55 (45) 3333-4444")).isEqualTo("(45) 3333-4444");
        assertThat(Formatos.telefone(" ")).isNull();
        assertThatThrownBy(() -> Formatos.telefone("(45) 9999-8888")).isInstanceOf(BadRequestException.class);
        assertThat(Formatos.telefone("(45) 3222-1111")).isEqualTo("(45) 3222-1111");
        assertThat(Formatos.telefone("5545999998888")).isEqualTo("(45) 99999-8888");
    }

    @Test
    void telefoneDeOutroPaisGravaMaisDdiEONumero() {
        assertThat(Formatos.telefone("+351 912345678")).isEqualTo("+351 912345678");
        assertThat(Formatos.telefone("+351 912 345 678")).isEqualTo("+351 912345678");
        assertThat(Formatos.telefone(" + 595 (981) 234-567 ")).isEqualTo("+595 981234567");
        assertThat(Formatos.telefone("+351912345678")).as("sem espaço, grava como veio").isEqualTo("+351912345678");
        assertThat(Formatos.telefone("+351-912-345-678")).as("sem espaço, sem separar").isEqualTo("+351912345678");
        assertThat(Formatos.telefone("+55 (45) 99999-8888")).as("+55 é o Brasil").isEqualTo("(45) 99999-8888");
    }

    @Test
    void telefoneDeOutroPaisForaDoE164EhRecusadoSemEcoar() {
        for (String ruim : new String[] {"+1234567", "+1234567890123456", "+351 91234567a", "+351 912+345678", "+0351 912345678", "+"}) {
            assertThatThrownBy(() -> Formatos.telefone(ruim)).as(ruim).isInstanceOf(BadRequestException.class)
                    .hasMessage("Telefone inválido. Informe o código do país e o número.");
        }
    }

    @Test
    void telefoneGravadoPassaDeNovoSemMudar() {
        for (String bruto : new String[] {"45999998888", "+55 45 3222-1111", "+351 912 345 678", "+595981234567", "+1 202 555 0100"}) {
            String gravado = Formatos.telefone(bruto);
            assertThat(Formatos.telefone(gravado)).as(bruto).isEqualTo(gravado);
            assertThat(gravado.length()).isLessThanOrEqualTo(17);
        }
        assertThat(Formatos.telefone("+123 456789012345")).hasSize(17);
    }

    @Test
    void cnpjNumericoEAlfanumericoSaiFormatadoEInvalidoTemMensagemFixa() {
        // 12.ABC.345/01DE-35 é o exemplo alfanumérico da Receita; 11.222.333/0001-81 o numérico conhecido.
        assertThat(Formatos.cnpj("12abc34501de35")).isEqualTo("12.ABC.345/01DE-35");
        assertThat(Formatos.cnpj("11.222.333/0001-81")).isEqualTo("11.222.333/0001-81");
        assertThat(Formatos.cnpj(" ")).isNull();
        for (String ruim : new String[] {"11.222.333/0001-80", "11111111111111", "12ABC34501DE3A", "1122233300018"}) {
            assertThatThrownBy(() -> Formatos.cnpj(ruim)).isInstanceOf(BadRequestException.class).hasMessage("CNPJ inválido.");
        }
    }

    @Test
    void documentoDoCadastroSaiCompactoEConfereOTipo() {
        assertThat(Formatos.documento("PF", "529.982.247-25")).isEqualTo("52998224725");
        assertThat(Formatos.documento("PJ", "12.abc.345/01de-35")).isEqualTo("12ABC34501DE35");
        assertThat(Formatos.documento("PF", null)).isNull();
        assertThatThrownBy(() -> Formatos.documento("PF", "11.222.333/0001-81")).hasMessage("Para pessoa física, informe o CPF.");
        assertThatThrownBy(() -> Formatos.documento("PJ", "529.982.247-25")).hasMessage("Para pessoa jurídica, informe o CNPJ.");
        assertThatThrownBy(() -> Formatos.documento("PF", "529.982.247-26")).hasMessage("CPF inválido.");
        assertThatThrownBy(() -> Formatos.documento("PF", "5299822472A")).hasMessage("CPF inválido.");
        assertThatThrownBy(() -> Formatos.documento("PJ", "11.222.333/0001-80")).hasMessage("CNPJ inválido.");
        assertThatThrownBy(() -> Formatos.documento("XX", "529.982.247-25")).hasMessage("Escolha pessoa física ou jurídica.");
    }
}
