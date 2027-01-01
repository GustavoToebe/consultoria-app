package br.com.treinos.api.fotos;

import java.time.Duration;
import java.time.Instant;
import java.util.Map;
import java.util.OptionalLong;

/**
 * Bucket privado das fotos. A chave do objeto é {@code consultorias/<consultoriaId>/fotos/<fotoId>.jpg} ({@link ChaveDeFoto}).
 * Existe como bean apenas com as fotos ligadas ({@code treinos.fotos.habilitado=true}); o resto do app recebe um
 * {@code ObjectProvider} e trata a ausência.
 *
 * <p>Os quatro últimos métodos são da mídia do treino (vídeo por URL pré-assinada, D6): têm implementação padrão que recusa, para
 * não obrigar implementações de teste só de fotos a conhecê-los; o {@code ArmazenamentoS3} os sobrescreve.
 */
public interface ArmazenamentoDeFotos {

    /** URL pré-assinada, os cabeçalhos que o cliente precisa mandar iguais e quando ela vence. Nunca vai a log. */
    record LinkAssinado(String url, Map<String, String> cabecalhos, Instant expiraEm) { }

    void gravar(String chave, byte[] jpeg);

    /** O que não é sempre JPEG (comprovante do financeiro): o tipo acompanha o objeto, para o link abrir certo. */
    default void gravar(String chave, byte[] bytes, String contentType) {
        gravar(chave, bytes);
    }

    /** GET pré-assinado que o navegador salva com {@code nome} (só letras, números, ponto e hífen) em vez de abrir. */
    default LinkAssinado urlParaBaixar(String chave, String nome, Duration validade) {
        throw new UnsupportedOperationException();
    }

    /** @throws br.com.treinos.api.web.NaoEncontradoException se o objeto não existe no bucket */
    byte[] ler(String chave);

    /** Apagar o que já não existe não é erro (a remoção é repetida até dar certo). */
    void apagar(String chave);

    /** PUT pré-assinado com o tipo e o tamanho assinados: o cliente não consegue mandar outro tipo nem outro tamanho. */
    default LinkAssinado urlParaGravar(String chave, String contentType, long tamanho, Duration validade) {
        throw new UnsupportedOperationException();
    }

    /** GET pré-assinado de leitura curta. */
    default LinkAssinado urlParaLer(String chave, Duration validade) {
        throw new UnsupportedOperationException();
    }

    /** Tamanho do objeto (HEAD); vazio se ele não existe. */
    default OptionalLong tamanhoDoObjeto(String chave) {
        throw new UnsupportedOperationException();
    }

    /** Os primeiros {@code quantidade} bytes do objeto (leitura por faixa), sem baixá-lo inteiro. */
    default byte[] lerInicio(String chave, int quantidade) {
        throw new UnsupportedOperationException();
    }
}
