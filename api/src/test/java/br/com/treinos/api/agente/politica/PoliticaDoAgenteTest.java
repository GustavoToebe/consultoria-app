package br.com.treinos.api.agente.politica;

import br.com.treinos.api.agente.ferramentas.CatalogoDeFerramentas;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.ferramentas.FerramentaDoAgente;
import br.com.treinos.api.agente.ferramentas.GrupoDeFerramentas;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import tools.jackson.databind.json.JsonMapper;

import java.util.Arrays;
import java.util.List;
import java.util.stream.Stream;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

/** Ferramenta nova, permissão ou escopo mudado só passam mexendo nesta lista, à vista de quem revisa. */
class PoliticaDoAgenteTest {

    private final JsonMapper json = JsonMapper.builder().build();

    @AfterEach
    void sair() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void listaExata() {
        assertThat(Arrays.stream(OperacaoDoAgente.values()).map(o -> String.join(" ", o.nome(), o.tipo().name(), o.escopo().name(),
                o.sensibilidade().name(), String.valueOf(o.chave()), String.join("+", o.permissoes())))).containsExactly(
                "buscar_ajuda CONSULTA NENHUM GERAL null AGENTE_USAR",
                "indice_das_fontes CONSULTA NENHUM GERAL null AGENTE_USAR",
                "buscar_nas_fontes CONSULTA NENHUM GERAL null AGENTE_USAR",
                "ler_parte_da_fonte CONSULTA NENHUM GERAL null AGENTE_USAR",
                "buscar_alunos CONSULTA CONSULTORIA_COM_CARTEIRA GERAL null AGENTE_USAR+ALUNO_LER",
                "oferecer_conversa_do_aluno CONSULTA CONSULTORIA_COM_CARTEIRA GERAL null AGENTE_USAR+ALUNO_LER",
                "mostrar_onde_fica CONSULTA NENHUM GERAL null AGENTE_USAR",
                "ver_desafios CONSULTA CONSULTORIA_COM_CARTEIRA GERAL null AGENTE_USAR+TREINO_LER",
                "ver_retornos_de_interessados CONSULTA CONSULTORIA_COM_CARTEIRA GERAL null AGENTE_USAR+INSCRICAO_LER",
                "ver_automacoes_ligadas CONSULTA NENHUM GERAL null AGENTE_USAR+MARCA_ALTERAR",
                "oferecer_guardar_combinado CONSULTA NENHUM GERAL null AGENTE_USAR+MARCA_ALTERAR",
                "ver_avisos_para_revisar CONSULTA CONSULTORIA_COM_CARTEIRA GERAL null AGENTE_USAR+ALUNO_LER+ALUNO_SENSIVEL_LER+REGISTRO_LER",
                "ver_satisfacao CONSULTA CONSULTORIA_COM_CARTEIRA GERAL null AGENTE_USAR+SATISFACAO_LER",
                "ver_agenda CONSULTA CONSULTORIA_COM_CARTEIRA GERAL null AGENTE_USAR+AGENDA_LER",
                "ver_atualizacoes_pendentes CONSULTA CONSULTORIA_COM_CARTEIRA GERAL null AGENTE_USAR+ATUALIZACAO_LER+ALUNO_SENSIVEL_LER",
                "ver_treinos_concluidos CONSULTA CONSULTORIA_COM_CARTEIRA GERAL retorno AGENTE_USAR+REGISTRO_LER+ALUNO_LER",
                "ver_financeiro CONSULTA CONSULTORIA_COM_CARTEIRA FINANCEIRO pagamentos AGENTE_USAR+FINANCEIRO_LER+ALUNO_LER",
                "buscar_exercicios_biblioteca CONSULTA NENHUM GERAL null AGENTE_USAR+BIBLIOTECA_LER",
                "buscar_alimentos_biblioteca CONSULTA NENHUM GERAL null AGENTE_USAR+BIBLIOTECA_LER",
                "calcular_equivalencia_alimento CONSULTA NENHUM GERAL null AGENTE_USAR+DIETA_LER+BIBLIOTECA_LER",
                "ler_contexto_aluno CONSULTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_LER",
                "ver_gamificacao_aluno CONSULTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+ALUNO_LER",
                "ver_cardios_do_aluno CONSULTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+REGISTRO_LER+ALUNO_LER",
                "ler_plano_treino CONSULTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+TREINO_LER+ALUNO_LER",
                "ler_plano_dieta CONSULTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+DIETA_LER+ALUNO_LER",
                "ler_suplementacao CONSULTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+DIETA_LER+ALUNO_LER",
                "ver_anamnese_aluno CONSULTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ANAMNESE_LER+ALUNO_SENSIVEL_LER",
                "ver_exames_aluno CONSULTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+EXAME_LER+ALUNO_SENSIVEL_LER",
                "ver_fotos_aluno CONSULTA ALUNO_DA_CONVERSA SAUDE fotos AGENTE_USAR+ATUALIZACAO_LER+ALUNO_SENSIVEL_LER",
                "ver_cuidados_aluno CONSULTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_SENSIVEL_LER",
                "ver_respostas_atualizacoes CONSULTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ATUALIZACAO_LER+ALUNO_SENSIVEL_LER",
                "anotar_o_que_levei_em_conta PROPOSTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+ALUNO_LER",
                "montar_plano_treino PROPOSTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+ALUNO_LER+TREINO_LER+TREINO_ALTERAR+BIBLIOTECA_LER",
                "montar_plano_dieta PROPOSTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_LER+DIETA_LER+DIETA_ALTERAR+BIBLIOTECA_LER",
                "substituir_exercicio_treino PROPOSTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+ALUNO_LER+TREINO_LER+TREINO_ALTERAR+BIBLIOTECA_LER",
                "adicionar_exercicio_treino PROPOSTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+ALUNO_LER+TREINO_LER+TREINO_ALTERAR+BIBLIOTECA_LER",
                "remover_exercicio_treino PROPOSTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+ALUNO_LER+TREINO_LER+TREINO_ALTERAR",
                "ajustar_series_exercicio PROPOSTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+ALUNO_LER+TREINO_LER+TREINO_ALTERAR",
                "alterar_cabecalho_sessao PROPOSTA ALUNO_DA_CONVERSA GERAL null AGENTE_USAR+ALUNO_LER+TREINO_LER+TREINO_ALTERAR",
                "substituir_item_refeicao PROPOSTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_LER+DIETA_LER+DIETA_ALTERAR+BIBLIOTECA_LER",
                "ajustar_quantidade_item_dieta PROPOSTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_LER+DIETA_LER+DIETA_ALTERAR+BIBLIOTECA_LER",
                "adicionar_item_refeicao PROPOSTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_LER+DIETA_LER+DIETA_ALTERAR+BIBLIOTECA_LER",
                "remover_item_refeicao PROPOSTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_LER+DIETA_LER+DIETA_ALTERAR",
                "definir_agua_dieta PROPOSTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_LER+DIETA_LER+DIETA_ALTERAR",
                "definir_orientacao_dieta PROPOSTA ALUNO_DA_CONVERSA SAUDE null AGENTE_USAR+ALUNO_LER+DIETA_LER+DIETA_ALTERAR");
    }

    @Test
    void ferramentaSemLinhaImpedeAApiDeSubir() {
        assertThatThrownBy(() -> catalogo("ferramenta_sem_linha", true))
                .isInstanceOf(IllegalStateException.class).hasMessageContaining("ferramenta_sem_linha");
    }

    @Test
    void aPermissaoExigidaEADaPoliticaMesmoQueAFerramentaLibere() {
        var catalogo = catalogo("ver_agenda", true);
        for (String[] faltando : new String[][] {{}, {"AGENTE_USAR"}, {"AGENDA_LER"}}) {
            entrar(faltando);
            assertThat(catalogo.definicoesPermitidas()).isEmpty();
            assertThat(executar(catalogo).erro()).isTrue();
        }
        entrar("AGENTE_USAR", "AGENDA_LER");
        assertThat(catalogo.definicoesPermitidas()).hasSize(1);
        assertThat(executar(catalogo).erro()).isFalse();
    }

    @Test
    void aFerramentaAindaPodeRestringirMais() {
        var catalogo = catalogo("ver_agenda", false);
        entrar("AGENTE_USAR", "AGENDA_LER");
        assertThat(catalogo.definicoesPermitidas()).isEmpty();
        assertThat(executar(catalogo).erro()).isTrue();
    }

    private CatalogoDeFerramentas catalogo(String nome, boolean liberada) {
        GrupoDeFerramentas grupo = () -> List.of(new FerramentaDoAgente(nome, "d", "{\"type\":\"object\"}", () -> liberada,
                (e, c) -> json.createObjectNode()));
        return new CatalogoDeFerramentas(List.of(grupo), json);
    }

    private CatalogoDeFerramentas.Resultado executar(CatalogoDeFerramentas catalogo) {
        return catalogo.executar("ver_agenda", json.createObjectNode(), new ContextoDoAgente(null, ""));
    }

    private static void entrar(String... permissoes) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("teste", null,
                Stream.of(permissoes).map(p -> new SimpleGrantedAuthority("PERM_" + p)).toList()));
    }
}
