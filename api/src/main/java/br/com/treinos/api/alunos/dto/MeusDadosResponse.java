package br.com.treinos.api.alunos.dto;

import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.alunos.dto.AlunoDtos.Endereco;
import br.com.treinos.api.auth.Usuario;

import java.time.LocalDate;

/**
 * O cadastro do próprio aluno. {@code nome}, {@code email} (do cadastro) e {@code emailDeAcesso} só se leem (quem muda é o
 * treinador). {@code telefone}, {@code cpf}, {@code endereco} e {@code sexo} saem nulos quando não há valor; {@code sexo} é o
 * nome do enum. {@code apelido} (da comunidade) só se lê aqui: troca-se em {@code PUT /aluno/comunidade/apelido}. {@code mostrarRedesNaComunidade}: se outro aluno vê as redes no perfil da Comunidade (V129). {@code metaDoPesoKg}: a meta que o treinador
 * definiu (só leitura; nula = sem), para o Histórico mostrá-la antes do primeiro peso. Dado pessoal: o {@code toString} não mostra nada.
 */
public record MeusDadosResponse(String nome, String email, String emailDeAcesso, String telefone, String cpf,
                                Endereco endereco, String sexo, String apelido, String instagram, String tiktok,
                                String youtube, String facebook, String linkedin, String telegram, long versao,
                                boolean mostrarRedesNaComunidade, LocalDate dataNascimento, java.math.BigDecimal metaDoPesoKg,
                                String profissao) {

    /** {@code usuario} é o do aluno (telefone e e-mail de acesso moram nele); nulo se ainda não existe. */
    public static MeusDadosResponse de(Aluno a, Usuario usuario) {
        return new MeusDadosResponse(a.getNome(), a.getEmail(),
                usuario == null || a.isAnonimizado() ? null : usuario.getEmail(),
                usuario == null ? null : usuario.getTelefone(), a.getCpf(), a.endereco(),
                a.getSexo() == null ? null : a.getSexo().name(), a.getApelido(), a.getInstagram(), a.getTiktok(),
                a.getYoutube(), a.getFacebook(), a.getLinkedin(), a.getTelegram(), a.getVersao(),
                a.isRedesNaComunidade(), a.getDataNascimento(), a.getMetaDoPesoKg(), a.getProfissao());
    }

    @Override
    public String toString() {
        return "MeusDadosResponse[...]";
    }
}
