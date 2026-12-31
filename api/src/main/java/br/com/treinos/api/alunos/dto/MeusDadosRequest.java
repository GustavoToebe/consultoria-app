package br.com.treinos.api.alunos.dto;

import br.com.treinos.api.alunos.dto.AlunoDtos.Endereco;
import jakarta.validation.constraints.Size;
import tools.jackson.databind.JsonNode;

/**
 * "Meus dados": o aluno corrige o próprio cadastro. Sempre o aluno da sessão (nunca id no corpo).
 * {@code telefone}, {@code endereco}, {@code sexo}, {@code instagram}, {@code tiktok}, {@code youtube}, {@code facebook}, {@code linkedin} e {@code telegram} <b>substituem</b> o gravado: telefone e as redes em branco ou nulos apagam, endereço nulo ou
 * vazio apaga, sexo nulo ou em branco é "não informado". {@code cpf} nulo ou em branco não tem efeito; só preenche se o
 * cadastro está sem CPF. {@code versao} é obrigatória (lock otimista, 409 {@code CONFLITO_EDICAO}).
 * {@code dataNascimento} ({@code AAAA-MM-DD}) segue o CPF: em branco não tem efeito e só preenche o cadastro vazio.
 * {@code mostrarRedesNaComunidade} (V129) é a exceção ao "substitui": {@code JsonNode} para distinguir AUSENTE (mantém a escolha)
 * de {@code null} explícito (volta a {@code false}); só aceita booleano (texto ou número = 422 {@code ALUNO_INVALIDO} no campo).
 * Tudo é dado pessoal: o {@code toString} não mostra nada.
 */
public record MeusDadosRequest(
        @Size(max = 25) String telefone,
        @Size(max = 20) String cpf,
        Endereco endereco,
        @Size(max = 10) String sexo,
        @Size(max = 200) String instagram,
        @Size(max = 200) String tiktok,
        @Size(max = 200) String youtube,
        @Size(max = 200) String facebook,
        @Size(max = 200) String linkedin,
        @Size(max = 200) String telegram,
        Long versao,
        JsonNode mostrarRedesNaComunidade,
        @Size(max = 20) String dataNascimento,
        /** Até 80 (V401). Também não substitui: nulo (ausente) mantém; em branco apaga. */
        @Size(max = 80) String profissao) {

    @Override
    public String toString() {
        return "MeusDadosRequest[...]";
    }
}
