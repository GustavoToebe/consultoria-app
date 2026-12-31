package br.com.treinos.api.auth;

import br.com.plataforma.comum.auth.Autenticador;
import br.com.plataforma.comum.auth.TokenOpaco;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.UUID;

/**
 * Encerra as sessões de quem teve o usuário trocado. Quem perdeu o acesso (desativado ou excluído) tem os refreshes
 * <b>marcados</b> em vez de apagados: o aparelho que apresentar um deles recebe {@code ACESSO_RETIRADO} e apaga o que guardou.
 * O sujeito marcado não é um UUID, então o módulo nunca o renova, nem com o acesso reativado; a linha vence com o token. Só quem
 * tem o próprio refresh recebe o código: para os demais a resposta é a de sempre.
 */
@Component
public class AcessoRetirado {

    private static final String MARCA = "retirado:";

    private final JdbcTemplate jdbc;
    private final UsuarioRepository usuarios;
    private final Autenticador autenticador;

    public AcessoRetirado(JdbcTemplate jdbc, UsuarioRepository usuarios, Autenticador autenticador) {
        this.jdbc = jdbc;
        this.usuarios = usuarios;
        this.autenticador = autenticador;
    }

    /**
     * Chame depois de mudar o usuário. Inativo: marca na transação de quem chama. Ativo (e-mail ou perfil trocado): apaga na
     * hora, como sempre. Nunca os dois para o mesmo usuário na mesma transação: o apagar roda em outra e esperaria esta.
     */
    public void encerrarSessoes(Usuario usuario) {
        if (usuario.isAtivo()) {
            autenticador.encerrarSessoes(usuario.getId().toString());
        } else {
            jdbc.update("update plataforma.refresh_token set sujeito = ?, ip = null where sujeito = ?",
                    MARCA + usuario.getId(), usuario.getId().toString());
        }
    }

    /**
     * O refresh é de quem perdeu o acesso e continua sem ele. A marca não é filtro: uma rotação concorrente com a
     * desativação grava o refresh novo sem ela.
     */
    public boolean foiRetirado(String refreshBruto) {
        return jdbc.queryForList("select sujeito from plataforma.refresh_token where token_hash = ?",
                        String.class, TokenOpaco.hash(refreshBruto))
                .stream().findFirst()
                .map(sujeito -> UUID.fromString(sujeito.startsWith(MARCA) ? sujeito.substring(MARCA.length()) : sujeito))
                .filter(id -> usuarios.findById(id).filter(Usuario::isAtivo).isEmpty())
                .isPresent();
    }
}
