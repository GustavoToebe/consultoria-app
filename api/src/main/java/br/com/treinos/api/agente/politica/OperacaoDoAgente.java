package br.com.treinos.api.agente.politica;

import br.com.treinos.api.equipe.AcessoAtual;

import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static br.com.treinos.api.agente.politica.OperacaoDoAgente.Escopo.ALUNO_DA_CONVERSA;
import static br.com.treinos.api.agente.politica.OperacaoDoAgente.Escopo.CONSULTORIA_COM_CARTEIRA;
import static br.com.treinos.api.agente.politica.OperacaoDoAgente.Escopo.NENHUM;
import static br.com.treinos.api.agente.politica.OperacaoDoAgente.Sensibilidade.FINANCEIRO;
import static br.com.treinos.api.agente.politica.OperacaoDoAgente.Sensibilidade.GERAL;
import static br.com.treinos.api.agente.politica.OperacaoDoAgente.Sensibilidade.SAUDE;
import static br.com.treinos.api.agente.politica.OperacaoDoAgente.Tipo.CONSULTA;
import static br.com.treinos.api.agente.politica.OperacaoDoAgente.Tipo.PROPOSTA;

/**
 * Tudo o que o assistente pode fazer, negando por padrão: ferramenta sem linha aqui impede a API de subir
 * ({@code CatalogoDeFerramentas}). A permissão exigida é a da linha, sempre com {@code AGENTE_USAR}; a ferramenta só pode restringir
 * mais (chave desligada, perfil Administrador, aceite do aviso de privacidade). O escopo e a sensibilidade declaram o que a
 * ferramenta já confere; quem aplica a carteira é ela.
 */
public enum OperacaoDoAgente {

    BUSCAR_AJUDA("buscar_ajuda", CONSULTA, NENHUM, GERAL, null),
    // fontes do treinador: a ferramenta só libera a quem vê a tela Fontes (uma de três permissões, que a linha não sabe dizer)
    INDICE_DAS_FONTES("indice_das_fontes", CONSULTA, NENHUM, GERAL, null),
    BUSCAR_NAS_FONTES("buscar_nas_fontes", CONSULTA, NENHUM, GERAL, null),
    LER_PARTE_DA_FONTE("ler_parte_da_fonte", CONSULTA, NENHUM, GERAL, null),
    BUSCAR_ALUNOS("buscar_alunos", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, null, "ALUNO_LER"),
    OFERECER_CONVERSA_DO_ALUNO("oferecer_conversa_do_aluno", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, null, "ALUNO_LER"),
    // só mostra o botão de uma tela; a permissão de cada tela e a carteira do aluno quem confere é ela
    MOSTRAR_ONDE_FICA("mostrar_onde_fica", CONSULTA, NENHUM, GERAL, null),
    VER_DESAFIOS("ver_desafios", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, null, "TREINO_LER"),
    // com a trava "só os próprios alunos", só os retornos de quem pede
    VER_RETORNOS_DE_INTERESSADOS("ver_retornos_de_interessados", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, null, "INSCRICAO_LER"),
    VER_AUTOMACOES_LIGADAS("ver_automacoes_ligadas", CONSULTA, NENHUM, GERAL, null, "MARCA_ALTERAR"),
    // só monta o cartão "Guardar isso?" (nada grava); CONSULTA para valer também quando a correção é lida como pergunta
    OFERECER_GUARDAR_COMBINADO("oferecer_guardar_combinado", CONSULTA, NENHUM, GERAL, null, "MARCA_ALTERAR"),
    VER_AVISOS_PARA_REVISAR("ver_avisos_para_revisar", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, null,
            "ALUNO_LER", "ALUNO_SENSIVEL_LER", "REGISTRO_LER"),
    VER_SATISFACAO("ver_satisfacao", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, null, "SATISFACAO_LER"),
    VER_AGENDA("ver_agenda", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, null, "AGENDA_LER"),
    VER_ATUALIZACOES_PENDENTES("ver_atualizacoes_pendentes", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, null,
            "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"),
    VER_TREINOS_CONCLUIDOS("ver_treinos_concluidos", CONSULTA, CONSULTORIA_COM_CARTEIRA, GERAL, "retorno",
            "REGISTRO_LER", "ALUNO_LER"),
    VER_FINANCEIRO("ver_financeiro", CONSULTA, CONSULTORIA_COM_CARTEIRA, FINANCEIRO, "pagamentos", "FINANCEIRO_LER", "ALUNO_LER"),
    BUSCAR_EXERCICIOS_BIBLIOTECA("buscar_exercicios_biblioteca", CONSULTA, NENHUM, GERAL, null, "BIBLIOTECA_LER"),
    BUSCAR_ALIMENTOS_BIBLIOTECA("buscar_alimentos_biblioteca", CONSULTA, NENHUM, GERAL, null, "BIBLIOTECA_LER"),
    CALCULAR_EQUIVALENCIA_ALIMENTO("calcular_equivalencia_alimento", CONSULTA, NENHUM, GERAL, null, "DIETA_LER", "BIBLIOTECA_LER"),

    LER_CONTEXTO_ALUNO("ler_contexto_aluno", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, null, "ALUNO_LER"),
    VER_GAMIFICACAO_ALUNO("ver_gamificacao_aluno", CONSULTA, ALUNO_DA_CONVERSA, GERAL, null, "ALUNO_LER"),
    VER_CARDIOS_DO_ALUNO("ver_cardios_do_aluno", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, null, "REGISTRO_LER", "ALUNO_LER"),
    LER_PLANO_TREINO("ler_plano_treino", CONSULTA, ALUNO_DA_CONVERSA, GERAL, null, "TREINO_LER", "ALUNO_LER"),
    LER_PLANO_DIETA("ler_plano_dieta", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, null, "DIETA_LER", "ALUNO_LER"),
    LER_SUPLEMENTACAO("ler_suplementacao", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, null, "DIETA_LER", "ALUNO_LER"),
    VER_ANAMNESE_ALUNO("ver_anamnese_aluno", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, null, "ANAMNESE_LER", "ALUNO_SENSIVEL_LER"),
    VER_EXAMES_ALUNO("ver_exames_aluno", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, null, "EXAME_LER", "ALUNO_SENSIVEL_LER"),
    VER_FOTOS_ALUNO("ver_fotos_aluno", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, "fotos", "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"),
    VER_CUIDADOS_ALUNO("ver_cuidados_aluno", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, null, "ALUNO_SENSIVEL_LER"),
    VER_RESPOSTAS_ATUALIZACOES("ver_respostas_atualizacoes", CONSULTA, ALUNO_DA_CONVERSA, SAUDE, null,
            "ATUALIZACAO_LER", "ALUNO_SENSIVEL_LER"),
    ANOTAR_O_QUE_LEVEI_EM_CONTA("anotar_o_que_levei_em_conta", PROPOSTA, ALUNO_DA_CONVERSA, GERAL, null, "ALUNO_LER"),

    // plano novo (A4): só monta a prévia; aplicar cria um rascunho, com as permissões do editor
    MONTAR_PLANO_TREINO("montar_plano_treino", PROPOSTA, ALUNO_DA_CONVERSA, GERAL, null,
            "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR", "BIBLIOTECA_LER"),
    MONTAR_PLANO_DIETA("montar_plano_dieta", PROPOSTA, ALUNO_DA_CONVERSA, SAUDE, null,
            "ALUNO_LER", "DIETA_LER", "DIETA_ALTERAR", "BIBLIOTECA_LER"),
    SUBSTITUIR_EXERCICIO_TREINO("substituir_exercicio_treino", PROPOSTA, ALUNO_DA_CONVERSA, GERAL, null,
            "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR", "BIBLIOTECA_LER"),
    ADICIONAR_EXERCICIO_TREINO("adicionar_exercicio_treino", PROPOSTA, ALUNO_DA_CONVERSA, GERAL, null,
            "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR", "BIBLIOTECA_LER"),
    REMOVER_EXERCICIO_TREINO("remover_exercicio_treino", PROPOSTA, ALUNO_DA_CONVERSA, GERAL, null,
            "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR"),
    AJUSTAR_SERIES_EXERCICIO("ajustar_series_exercicio", PROPOSTA, ALUNO_DA_CONVERSA, GERAL, null,
            "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR"),
    ALTERAR_CABECALHO_SESSAO("alterar_cabecalho_sessao", PROPOSTA, ALUNO_DA_CONVERSA, GERAL, null,
            "ALUNO_LER", "TREINO_LER", "TREINO_ALTERAR"),
    SUBSTITUIR_ITEM_REFEICAO("substituir_item_refeicao", PROPOSTA, ALUNO_DA_CONVERSA, SAUDE, null,
            "ALUNO_LER", "DIETA_LER", "DIETA_ALTERAR", "BIBLIOTECA_LER"),
    AJUSTAR_QUANTIDADE_ITEM_DIETA("ajustar_quantidade_item_dieta", PROPOSTA, ALUNO_DA_CONVERSA, SAUDE, null,
            "ALUNO_LER", "DIETA_LER", "DIETA_ALTERAR", "BIBLIOTECA_LER"),
    ADICIONAR_ITEM_REFEICAO("adicionar_item_refeicao", PROPOSTA, ALUNO_DA_CONVERSA, SAUDE, null,
            "ALUNO_LER", "DIETA_LER", "DIETA_ALTERAR", "BIBLIOTECA_LER"),
    REMOVER_ITEM_REFEICAO("remover_item_refeicao", PROPOSTA, ALUNO_DA_CONVERSA, SAUDE, null,
            "ALUNO_LER", "DIETA_LER", "DIETA_ALTERAR"),
    DEFINIR_AGUA_DIETA("definir_agua_dieta", PROPOSTA, ALUNO_DA_CONVERSA, SAUDE, null,
            "ALUNO_LER", "DIETA_LER", "DIETA_ALTERAR"),
    DEFINIR_ORIENTACAO_DIETA("definir_orientacao_dieta", PROPOSTA, ALUNO_DA_CONVERSA, SAUDE, null,
            "ALUNO_LER", "DIETA_LER", "DIETA_ALTERAR");

    /** PROPOSTA só monta prévia; nada grava sem a confirmação da pessoa. */
    public enum Tipo { CONSULTA, PROPOSTA }

    public enum Escopo { NENHUM, CONSULTORIA_COM_CARTEIRA, ALUNO_DA_CONVERSA }

    public enum Sensibilidade { GERAL, FINANCEIRO, SAUDE }

    private final String nome;
    private final Tipo tipo;
    private final Escopo escopo;
    private final Sensibilidade sensibilidade;
    private final String chave;
    private final Set<String> permissoes;

    OperacaoDoAgente(String nome, Tipo tipo, Escopo escopo, Sensibilidade sensibilidade, String chave, String... permissoes) {
        this.nome = nome;
        this.tipo = tipo;
        this.escopo = escopo;
        this.sensibilidade = sensibilidade;
        this.chave = chave;
        Set<String> todas = new LinkedHashSet<>(List.of("AGENTE_USAR"));
        todas.addAll(List.of(permissoes));
        this.permissoes = Collections.unmodifiableSet(todas);
    }

    public static Optional<OperacaoDoAgente> de(String nome) {
        return Arrays.stream(values()).filter(o -> o.nome.equals(nome)).findFirst();
    }

    /** Quem está logado tem todas as permissões da linha. */
    public boolean permitida() {
        return permissoes.stream().allMatch(AcessoAtual::pode);
    }

    /**
     * Serve à conversa? A geral não recebe as de um aluno; a mensagem que só mexe num plano ({@code TREINO} ou {@code DIETA}) não
     * recebe as propostas do outro. Só restringe o que vai ao modelo: a permissão continua em {@link #permitida}.
     */
    public boolean serveA(boolean comAluno, String soDoPlano) {
        if (!comAluno && escopo == ALUNO_DA_CONVERSA) return false;
        if (soDoPlano == null || tipo != PROPOSTA) return true;
        return !permissoes.contains(("TREINO".equals(soDoPlano) ? "DIETA" : "TREINO") + "_ALTERAR");
    }

    public String nome() {
        return nome;
    }

    public Tipo tipo() {
        return tipo;
    }

    public Escopo escopo() {
        return escopo;
    }

    public Sensibilidade sensibilidade() {
        return sensibilidade;
    }

    /** Chave de funcionalidade que a ferramenta confere; nulo quando não depende de chave. */
    public String chave() {
        return chave;
    }

    public Set<String> permissoes() {
        return permissoes;
    }
}
