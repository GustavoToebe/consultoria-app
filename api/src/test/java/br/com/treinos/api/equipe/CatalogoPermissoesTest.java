package br.com.treinos.api.equipe;
import br.com.plataforma.comum.web.BadRequestException;
import org.junit.jupiter.api.Test;
import java.util.Set;
import static org.assertj.core.api.Assertions.*;
class CatalogoPermissoesTest {
    @Test void publicacaoEDadosSensiveisExigemDependencias() {
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("TREINO_PUBLICAR"))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("CODIGO_INVENTADO"))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> CatalogoPermissoes.validar(null)).isInstanceOf(BadRequestException.class);
        var comNulo=new java.util.HashSet<String>();comNulo.add("ALUNO_LER");comNulo.add(null);
        assertThatThrownBy(() -> CatalogoPermissoes.validar(comNulo)).isInstanceOf(BadRequestException.class);
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("ATUALIZACAO_RESPONDER"))))
                .containsExactlyInAnyOrder("ATUALIZACAO_RESPONDER","ATUALIZACAO_LER","ALUNO_SENSIVEL_LER","ALUNO_LER");
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("DIETA_PUBLICAR"))))
                .containsExactlyInAnyOrder("DIETA_PUBLICAR","DIETA_ALTERAR","DIETA_LER");
    }
    @Test void fotoHistoricaAlterarESensivelEDependeDeAtualizacaoLer() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().equals("FOTO_HISTORICA_ALTERAR"))
                .extracting(CatalogoPermissoes.Permissao::sensivel).containsExactly(true);
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("FOTO_HISTORICA_ALTERAR"))).isInstanceOf(BadRequestException.class);
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("FOTO_HISTORICA_ALTERAR"))))
                .containsExactlyInAnyOrder("FOTO_HISTORICA_ALTERAR","ATUALIZACAO_LER","ALUNO_SENSIVEL_LER","ALUNO_LER");
    }
    @Test void questionariosAlterarExigeLerENaoSaoSensiveis() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("QUESTIONARIO_"))
                .extracting(CatalogoPermissoes.Permissao::codigo,CatalogoPermissoes.Permissao::sensivel)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("QUESTIONARIO_LER",false),org.assertj.core.groups.Tuple.tuple("QUESTIONARIO_ALTERAR",false));
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("QUESTIONARIO_ALTERAR"))).isInstanceOf(BadRequestException.class);
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("QUESTIONARIO_ALTERAR"))))
                .containsExactlyInAnyOrder("QUESTIONARIO_ALTERAR","QUESTIONARIO_LER");
    }
    @Test void exportarEAnonimizarAlunoSaoSensiveisEDependemDeLerEAlterarDadosSensiveis() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().equals("ALUNO_EXPORTAR") || p.codigo().equals("ALUNO_ANONIMIZAR"))
                .extracting(CatalogoPermissoes.Permissao::sensivel).containsExactly(true,true);
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("ALUNO_EXPORTAR"))))
                .containsExactlyInAnyOrder("ALUNO_EXPORTAR","ALUNO_SENSIVEL_LER","ALUNO_LER");
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("ALUNO_ANONIMIZAR"))))
                .containsExactlyInAnyOrder("ALUNO_ANONIMIZAR","ALUNO_ALTERAR","ALUNO_SENSIVEL_ALTERAR","ALUNO_SENSIVEL_LER","ALUNO_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("ALUNO_ANONIMIZAR","ALUNO_ALTERAR","ALUNO_LER"))).isInstanceOf(BadRequestException.class);
    }
    @Test void ergogenicosSaoSensiveisEDependemDaBiblioteca() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("ERGOGENICO_"))
                .extracting(CatalogoPermissoes.Permissao::sensivel).containsExactly(true,true);
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("ERGOGENICO_ALTERAR"))))
                .containsExactlyInAnyOrder("ERGOGENICO_ALTERAR","ERGOGENICO_LER","BIBLIOTECA_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("ERGOGENICO_ALTERAR"))).isInstanceOf(BadRequestException.class);
    }
    @Test void inscricaoNaoESensivelEAlterarDependeDeLer() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("INSCRICAO_"))
                .extracting(CatalogoPermissoes.Permissao::codigo,CatalogoPermissoes.Permissao::sensivel)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("INSCRICAO_LER",false),org.assertj.core.groups.Tuple.tuple("INSCRICAO_ALTERAR",false));
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("INSCRICAO_ALTERAR"))))
                .containsExactlyInAnyOrder("INSCRICAO_ALTERAR","INSCRICAO_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("INSCRICAO_ALTERAR"))).isInstanceOf(BadRequestException.class);
    }
    @Test void financeiroESensivelEAlterarDependeDeLerQueDependeDeLerAluno() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("FINANCEIRO_"))
                .extracting(CatalogoPermissoes.Permissao::codigo,CatalogoPermissoes.Permissao::sensivel)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("FINANCEIRO_LER",true),org.assertj.core.groups.Tuple.tuple("FINANCEIRO_ALTERAR",true));
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("FINANCEIRO_ALTERAR"))))
                .containsExactlyInAnyOrder("FINANCEIRO_ALTERAR","FINANCEIRO_LER","ALUNO_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("FINANCEIRO_ALTERAR","ALUNO_LER"))).isInstanceOf(BadRequestException.class);
    }
    @Test void reagirAoTreinoNaoESensivelEDependeDeLerRegistros() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().equals("REGISTRO_REAGIR"))
                .extracting(CatalogoPermissoes.Permissao::sensivel).containsExactly(false);
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("REGISTRO_REAGIR"))))
                .containsExactlyInAnyOrder("REGISTRO_REAGIR","REGISTRO_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("REGISTRO_REAGIR"))).isInstanceOf(BadRequestException.class);
    }
    @Test void moderarComunidadeNaoESensivelEDependeDeLerTreino() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().equals("COMUNIDADE_MODERAR"))
                .extracting(CatalogoPermissoes.Permissao::sensivel).containsExactly(false);
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("COMUNIDADE_MODERAR"))))
                .containsExactlyInAnyOrder("COMUNIDADE_MODERAR","TREINO_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("COMUNIDADE_MODERAR"))).isInstanceOf(BadRequestException.class);
    }
    @Test void vitrineNaoESensivelEAlterarDependeDeLer() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("VITRINE_"))
                .extracting(CatalogoPermissoes.Permissao::codigo,CatalogoPermissoes.Permissao::sensivel)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("VITRINE_LER",false),org.assertj.core.groups.Tuple.tuple("VITRINE_ALTERAR",false));
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("VITRINE_ALTERAR"))))
                .containsExactlyInAnyOrder("VITRINE_ALTERAR","VITRINE_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("VITRINE_ALTERAR"))).isInstanceOf(BadRequestException.class);
    }
    @Test void postsENaoSensivelENaoDependeDeNada() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("POST_"))
                .extracting(CatalogoPermissoes.Permissao::codigo,CatalogoPermissoes.Permissao::sensivel)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("POST_ALTERAR",false));
        assertThat(CatalogoPermissoes.validar(Set.of("POST_ALTERAR"))).containsExactly("POST_ALTERAR");
    }
    @Test void agendaNaoESensivelEAlterarDependeDeLerQueDependeDeLerAluno() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("AGENDA_"))
                .extracting(CatalogoPermissoes.Permissao::codigo,CatalogoPermissoes.Permissao::sensivel)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("AGENDA_LER",false),org.assertj.core.groups.Tuple.tuple("AGENDA_ALTERAR",false));
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("AGENDA_ALTERAR"))))
                .containsExactlyInAnyOrder("AGENDA_ALTERAR","AGENDA_LER","ALUNO_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("AGENDA_ALTERAR","ALUNO_LER"))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("AGENDA_LER"))).isInstanceOf(BadRequestException.class);
    }
    @Test void whatsappAlterarESensivelESemDependencia() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().equals("WHATSAPP_ALTERAR"))
                .extracting(CatalogoPermissoes.Permissao::sensivel).containsExactly(true);
        assertThat(CatalogoPermissoes.validar(Set.of("WHATSAPP_ALTERAR"))).containsExactly("WHATSAPP_ALTERAR");
    }
    @Test void contratosSaoSensiveisEAlterarDependeDeLerQueDependeDeLerAluno() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("CONTRATO_"))
                .extracting(CatalogoPermissoes.Permissao::codigo,CatalogoPermissoes.Permissao::sensivel)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("CONTRATO_LER",true),org.assertj.core.groups.Tuple.tuple("CONTRATO_ALTERAR",true));
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("CONTRATO_ALTERAR"))))
                .containsExactlyInAnyOrder("CONTRATO_ALTERAR","CONTRATO_LER","ALUNO_LER","ALUNO_SENSIVEL_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("CONTRATO_ALTERAR","ALUNO_LER"))).isInstanceOf(BadRequestException.class);
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("CONTRATO_LER"))).isInstanceOf(BadRequestException.class);
    }
    @Test void regraDeAtencaoDependeDeLerAtualizacoes() {
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("REGRA_ATENCAO_ALTERAR"))))
                .containsExactlyInAnyOrder("REGRA_ATENCAO_ALTERAR","ATUALIZACAO_LER","ALUNO_SENSIVEL_LER","ALUNO_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("REGRA_ATENCAO_ALTERAR","ALUNO_LER"))).isInstanceOf(BadRequestException.class);
    }
    @Test void layoutsNaoSaoSensiveisEAlterarDependeDeLer() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().startsWith("LAYOUT_"))
                .extracting(CatalogoPermissoes.Permissao::codigo,CatalogoPermissoes.Permissao::sensivel)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("LAYOUT_LER",false),org.assertj.core.groups.Tuple.tuple("LAYOUT_ALTERAR",false));
        assertThat(CatalogoPermissoes.validar(CatalogoPermissoes.comDependencias(Set.of("LAYOUT_ALTERAR"))))
                .containsExactlyInAnyOrder("LAYOUT_ALTERAR","LAYOUT_LER");
        assertThatThrownBy(() -> CatalogoPermissoes.validar(Set.of("LAYOUT_ALTERAR"))).isInstanceOf(BadRequestException.class);
    }
    @Test void agenteUsarEIndependenteESensivelPorGastarCredito() {
        assertThat(CatalogoPermissoes.CATALOGO).filteredOn(p -> p.codigo().equals("AGENTE_USAR"))
                .extracting(CatalogoPermissoes.Permissao::sensivel).containsExactly(true);
        assertThat(CatalogoPermissoes.validar(Set.of("AGENTE_USAR"))).containsExactly("AGENTE_USAR");
        assertThat(CatalogoPermissoes.DEPENDENCIAS).doesNotContainKey("AGENTE_USAR");
    }
}
