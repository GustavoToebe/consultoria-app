package br.com.treinos.api.fotos;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.List;
import java.util.UUID;

/**
 * SQL nativo da manutenção das fotos, permitido no {@code ArquiteturaTest}: a fila de remoção é global (só os UUIDs da foto e da
 * consultoria, sem aluno) e a limpeza das pendentes (da atualização, do mural e as capas de vídeo da comunidade) vê todas as consultorias de uma vez, no job, sem
 * {@code TenantContext}.
 * O {@code @TenantId} não protege SQL nativo, por isso aqui nada devolve dado de pessoa: só ids de objeto e de consultoria (e o sim ou
 * não de {@link #ehIdDeFotoDeAtualizacao}, que atravessa consultorias de propósito). Quem remove foto de
 * um aluno específico usa a JPA (com o tenant) e só chama {@link #enfileirar}.
 */
@Component
class FotoRemocaoRepositorio {

    /** Espera após a n-ésima tentativa: 60 s × 2^n, no máximo 6 h. */
    private static final String ESPERA = "least(60 * power(2, r.tentativas), 21600)";

    private final JdbcTemplate jdbc;

    FotoRemocaoRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static OffsetDateTime em(Instant instante) {
        return OffsetDateTime.ofInstant(instante, ZoneOffset.UTC);
    }

    void enfileirar(Collection<ObjetoDeFoto> objetos) {
        for (ObjetoDeFoto objeto : objetos) {
            jdbc.update("insert into foto_remocao (objeto, consultoria_id) values (?, ?) on conflict (objeto) do nothing",
                    objeto.fotoId(), objeto.consultoriaId());
        }
    }

    /** Há mídia do treino não apagada com este id (reenviado depois de um descarte): o objeto do treino é dela e não sai. */
    boolean ehDeMidiaViva(ObjetoDeFoto objeto) {
        return Boolean.TRUE.equals(jdbc.queryForObject(
                "select exists (select 1 from sessao_midia where id = ? and consultoria_id = ? and apagada_em is null)",
                Boolean.class, objeto.fotoId(), objeto.consultoriaId()));
    }

    /**
     * Remoção marcada ANTES de o objeto ir ao bucket: se o processo cair entre o envio e o registro, a fila o apaga depois de
     * {@code quando}. Quem registra o arquivo desmarca com {@link #concluir}, na mesma transação. Item que já existe fica para a data
     * mais distante das duas.
     */
    void agendar(ObjetoDeFoto objeto, Instant quando) {
        jdbc.update("insert into foto_remocao (objeto, consultoria_id, proxima_tentativa) values (?, ?, ?) "
                + "on conflict (objeto) do update set proxima_tentativa = greatest(foto_remocao.proxima_tentativa, excluded.proxima_tentativa)",
                objeto.fotoId(), objeto.consultoriaId(), em(quando));
    }

    /**
     * Pendentes que nenhum envio (atualização ou anamnese) ligou dentro do prazo: marca como removidas e enfileira o objeto, na mesma
     * transação. Devolve quantas.
     */
    int removerPendentesAntigas(Instant limite, Instant agora) {
        return jdbc.update("with p as (update atualizacao_foto set removida_em = ? where pergunta_id is null "
                + "and removida_em is null and criada_em < ? returning id, consultoria_id) "
                + "insert into foto_remocao (objeto, consultoria_id) select id, consultoria_id from p on conflict (objeto) do nothing", em(agora), em(limite));
    }

    /** Fotos de coleta que o aluno não enviou dentro do prazo: saem do banco e entram na fila, na mesma transação. */
    int removerDeColetasParadas(Instant limite) {
        return jdbc.update("with p as (delete from avaliacao_foto f using avaliacao_coleta c where c.id = f.coleta_id "
                + "and c.consultoria_id = f.consultoria_id and c.situacao = 'PEDIDA' and f.avaliacao_id is null "
                + "and f.criada_em < ? returning f.id, f.consultoria_id) "
                + "insert into foto_remocao (objeto, consultoria_id) select id, consultoria_id from p on conflict (objeto) do nothing", em(limite));
    }

    /**
     * Fotos pendentes do mural (sem post) criadas antes de {@code limite}. Os bytes moram no banco, então não há fila nem bucket:
     * sai a linha. Varre todas as consultorias de uma vez (é a manutenção, sem {@code TenantContext}) e devolve só a contagem.
     */
    int apagarPendentesDoMural(Instant limite) {
        return jdbc.update("delete from comunidade_mural_foto where post_id is null and criado_em < ?", em(limite));
    }

    /**
     * Capas de vídeo da comunidade pendentes (sem aulão nem post) criadas antes de {@code limite}: bytes no banco, sai a linha.
     * Mesma varredura global do mural; a capa ligada a aulão ou post nunca entra ({@code aula_id}/{@code post_id} preenchidos).
     */
    int apagarCapasPendentesDaComunidade(Instant limite) {
        return jdbc.update("delete from comunidade_capa where aula_id is null and post_id is null and criado_em < ?", em(limite));
    }

    /** Linhas removidas há tempo suficiente para o limite diário já não depender delas. */
    int apagarRemovidasAntigas(Instant limite) {
        return jdbc.update("delete from atualizacao_foto where removida_em is not null and removida_em < ? and criada_em < ?",
                em(limite), em(limite));
    }

    /**
     * Arrenda um lote vencido: num só comando, empurra a próxima tentativa para frente (espera crescente) e devolve os objetos.
     * O HTTP de apagar roda depois, fora da transação; se der certo, {@link #concluir}; se falhar ou o processo cair, o objeto
     * volta sozinho quando o prazo vencer. {@code skip locked} evita dois processos com o mesmo lote.
     */
    List<ObjetoDeFoto> arrendarVencidas(Instant agora, int limite) {
        return jdbc.query("update foto_remocao r set tentativas = r.tentativas + 1, proxima_tentativa = ?::timestamptz + "
                + "make_interval(secs => " + ESPERA + ") where r.objeto in (select objeto from foto_remocao "
                + "where proxima_tentativa <= ? order by proxima_tentativa limit ? for update skip locked) returning r.objeto, r.consultoria_id",
                (rs, n) -> new ObjetoDeFoto(rs.getObject("consultoria_id", UUID.class), rs.getObject("objeto", UUID.class)),
                em(agora), em(agora), limite);
    }

    void concluir(ObjetoDeFoto objeto) {
        jdbc.update("delete from foto_remocao where objeto = ?", objeto.fotoId());
    }

    /**
     * O id já é de uma foto de atualização, de anamnese ou antiga (histórica), de QUALQUER consultoria (por isso nativo: o {@code @TenantId} esconderia as
     * de outra). A fila guarda só o id e apaga {@code fotos/<id>.jpg} e {@code treino/<id>.*}, e o id da mídia do treino vem do
     * aparelho: aceitar o id de uma foto deixaria quem o conhece apagar a foto de evolução pela fila (e dividiria a linha da fila,
     * que é única por id). Devolve só sim ou não.
     */
    boolean ehIdDeFotoDeAtualizacao(UUID id) {
        // Inclui o id de uma foto antiga, o de um arquivo de exame, o de uma liberação médica e o nome do vídeo de uma tentativa de campeonato ou de um exercício
        // (visíveis na URL de quem assiste): tudo sai pela fila e o id da mídia vem do aparelho.
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from atualizacao_foto where id = ?) "
                + "or exists (select 1 from foto_historica where id = ?) or exists (select 1 from exame_arquivo where id = ?) "
                + "or exists (select 1 from campeonato_tentativa where video_id = ?) "
                + "or exists (select 1 from avaliacao_foto where id = ?) or exists (select 1 from exercicio_video where id = ?) "
                + "or exists (select 1 from liberacao_medica where id = ?)",
                Boolean.class, id, id, id, id, id, id, id));
    }

    long naFila() {
        Long n = jdbc.queryForObject("select count(*) from foto_remocao", Long.class);
        return n == null ? 0 : n;
    }
}
