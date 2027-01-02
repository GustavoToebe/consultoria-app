package br.com.treinos.api.privacidade;

import br.com.treinos.api.agente.fontes.LimpezaDaFonte;
import br.com.treinos.api.agente.identidade.MemoriaDoAgente;
import br.com.treinos.api.web.Buscas;
import org.springframework.jdbc.core.JdbcTemplate;
import tools.jackson.databind.json.JsonMapper;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.function.UnaryOperator;

/**
 * SQL nativo da anonimização, permitido no {@code ArquiteturaTest}: o que se limpa aqui é imutável pela JPA
 * ({@code ExecucaoSerie} é {@code @Immutable}; títulos de versão publicada têm {@code updatable = false}), e o
 * {@code @TenantId} não protege SQL nativo. Todo método filtra {@code consultoria_id} e {@code aluno_id} à mão.
 */
@Component
class AnonimizacaoRepositorio {

    static final String TITULO_DO_PLANO = "Plano anonimizado";
    static final String TITULO_DA_PASTA = "Pasta anonimizada";
    static final String LEITURA_CANCELADA = "A leitura foi cancelada porque um aluno foi anonimizado. Envie o arquivo de novo.";

    private final JdbcTemplate jdbc;
    private final JsonMapper json;

    AnonimizacaoRepositorio(JdbcTemplate jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    /** As tags do aluno (V093): só a ligação sai, a tag da consultoria fica para os outros alunos. O aluno não é apagado, então o cascade da FK não roda. */
    void apagarTagsDoAluno(UUID consultoriaId, UUID alunoId) {
        jdbc.update("delete from aluno_tag where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
    }

    /**
     * Assistente de IA (V175): texto da conversa e rascunho de antes de cada alteração citam o aluno. Sai inteira toda conversa que o
     * teve em foco (agora ou em alguma mensagem), que alterou um plano dele, que propôs uma ação sensível sobre ele ou em que uma
     * ferramenta o citou, como aluno ou pela inscrição de quando era interessado; mensagens e alterações em cascata. Rodar antes de
     * apagar a inscrição.
     */
    void apagarAssistenteDoAluno(UUID consultoriaId, UUID alunoId) {
        // Tabela sem entidade, a apagar num deploy posterior. Ela pode ser a única ligação entre a conversa e o aluno. Este comando
        // precisa sair num deploy ANTERIOR ao do DROP: no blue-green a versão antiga atende enquanto a migration roda.
        jdbc.update("delete from agente_conversa c where c.consultoria_id = ? and exists (select 1 from agente_mensagem m"
                        + " join agente_proposta p on p.consultoria_id = m.consultoria_id and p.mensagem_id = m.id"
                        + " where m.consultoria_id = c.consultoria_id and m.conversa_id = c.id and p.aluno_id = ?)",
                consultoriaId, alunoId);
        jdbc.update("delete from agente_conversa c where c.consultoria_id = ? and (c.aluno_contexto_id = ? or exists ("
                        + "select 1 from agente_mensagem m"
                        + " left join agente_alteracao a on a.consultoria_id = m.consultoria_id and a.mensagem_id = m.id"
                        + " where m.consultoria_id = c.consultoria_id and m.conversa_id = c.id and (m.aluno_id = ? or a.aluno_id = ?"
                        + " or jsonb_exists(m.alunos_citados, ?) or exists (select 1 from inscricao i"
                        + " where i.consultoria_id = m.consultoria_id and i.aluno_id = ? and jsonb_exists(m.alunos_citados, i.id::text)))))",
                consultoriaId, alunoId, alunoId, alunoId, alunoId.toString(), alunoId);
    }

    /** O sino do usuário-aluno (V173): os avisos e as marcas de leitura de comunicado saem. O usuário fica anonimizado (não é apagado), então o cascade da FK não roda. */
    void apagarNotificacoesDoUsuario(UUID consultoriaId, UUID usuarioId) {
        jdbc.update("delete from notificacao where consultoria_id = ? and usuario_id = ?", consultoriaId, usuarioId);
        jdbc.update("delete from comunicado_leitura where consultoria_id = ? and usuario_id = ?", consultoriaId, usuarioId);
    }

    /**
     * Fontes do Over (V360, V361): o material do treinador pode citar o aluno (cadastrado depois do envio). O nome completo sai do
     * texto, do nome, do resumo e das perguntas, e o primeiro nome sai da lista a conferir. Roda antes de o nome do aluno mudar.
     * A versão sobe, para uma correção aberta antes não devolver o nome. Imagem e PDF escaneado ainda por ler falham e os bytes
     * saem: a transcrição viria depois de o nome sumir da lista da limpeza. A leitura em curso perde a reserva e não grava.
     */
    void apagarNomeDasFontes(UUID consultoriaId, String nome) {
        jdbc.update("delete from agente_fonte_arquivo where consultoria_id = ?", consultoriaId);
        jdbc.update("update agente_fonte set situacao = 'FALHOU', motivo = ?, tarefa = null, reserva_id = null, reservada_ate = null, "
                + "versao = versao + 1 where consultoria_id = ? and situacao = 'LENDO'", LEITURA_CANCELADA, consultoriaId);
        UnaryOperator<String> semNome = LimpezaDaFonte.semONome(nome);
        Set<UUID> mudadas = new HashSet<>();
        var trechos = jdbc.query("select id, fonte_id, titulo, texto from agente_fonte_trecho where consultoria_id = ?",
                (rs, n) -> new String[] {rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4)}, consultoriaId);
        for (String[] t : trechos) {
            String titulo = curto(semNome.apply(t[2]), 200);
            String texto = semNome.apply(t[3]);
            if (Objects.equals(titulo, t[2]) && texto.equals(t[3])) continue;
            jdbc.update("update agente_fonte_trecho set titulo = ?, texto = ?, busca = ?, versao = versao + 1 "
                            + "where consultoria_id = ? and id = ?::uuid",
                    titulo, texto, Buscas.semAcento(titulo == null ? texto : titulo + " " + texto), consultoriaId, t[0]);
            mudadas.add(UUID.fromString(t[1]));
        }
        // combinado (V177, V364) e sugestão (V365) são frases curtas: a que traz o nome completo ou o primeiro nome sai inteira
        Optional<String> protegido = MemoriaDoAgente.primeiroNome(nome);
        for (String tabela : new String[] {"agente_sugestao", "agente_preferencia"}) {
            var frases = jdbc.query("select id, texto from " + tabela + " where consultoria_id = ?",
                    (rs, n) -> new String[] {rs.getString(1), rs.getString(2)}, consultoriaId);
            for (String[] f : frases) {
                if (!semNome.apply(f[1]).equals(f[1]) || protegido.filter(p -> MemoriaDoAgente.palavras(f[1]).anyMatch(p::equals)).isPresent()) {
                    jdbc.update("delete from " + tabela + " where consultoria_id = ? and id = ?::uuid", consultoriaId, f[0]);
                }
            }
        }
        String primeiro = Buscas.semAcento(nome).split(" ")[0];
        var fontes = jdbc.query("select id, nome, resumo, perguntas::text, nomes_a_conferir::text from agente_fonte where consultoria_id = ?",
                (rs, n) -> new String[] {rs.getString(1), rs.getString(2), rs.getString(3), rs.getString(4), rs.getString(5)},
                consultoriaId);
        for (String[] f : fontes) {
            String novoNome = curto(semNome.apply(f[1]), 120);
            String resumo = curto(semNome.apply(f[2]), 800);
            List<String> perguntas = new ArrayList<>();
            json.readTree(f[3]).forEach(p -> perguntas.add(semNome.apply(p.asString())));
            List<String> aConferir = new ArrayList<>();
            json.readTree(f[4]).forEach(p -> {
                if (!Buscas.semAcento(p.asString()).equals(primeiro)) aConferir.add(p.asString());
            });
            String novasPerguntas = json.writeValueAsString(perguntas);
            String novosNomes = json.writeValueAsString(aConferir);
            if (!mudadas.contains(UUID.fromString(f[0])) && novoNome.equals(f[1]) && Objects.equals(resumo, f[2])
                    && json.readTree(novasPerguntas).equals(json.readTree(f[3]))
                    && json.readTree(novosNomes).equals(json.readTree(f[4]))) {
                continue;
            }
            jdbc.update("update agente_fonte set nome = ?, resumo = ?, perguntas = ?::jsonb, nomes_a_conferir = ?::jsonb, "
                            + "versao = versao + 1 where consultoria_id = ? and id = ?::uuid",
                    novoNome, resumo, novasPerguntas, novosNomes, consultoriaId, f[0]);
        }
    }

    /** O marcador pode ser maior que o nome: não passa do tamanho da coluna. */
    private static String curto(String texto, int maximo) {
        return texto == null || texto.length() <= maximo ? texto : texto.substring(0, maximo);
    }

    /** Gamificação (V229/V230): extrato de XP, total, escolhas e emblemas saem. A família Diário diz o que o aluno registrava. */
    void apagarGamificacao(UUID consultoriaId, UUID alunoId) {
        jdbc.update("delete from xp_lancamento where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
        jdbc.update("delete from temporada_aluno where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
        jdbc.update("delete from gamificacao_aluno where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
        jdbc.update("delete from conquista_aluno where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
    }

    /** O último sinal do "Treinando agora" (V300), quando o aluno treinou com o app aberto, e a escolha dele (V301). */
    void apagarTreinoAoVivo(UUID consultoriaId, UUID alunoId) {
        jdbc.update("delete from treino_ao_vivo where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
        jdbc.update("update aluno set treino_ao_vivo_desligado_em = null where consultoria_id = ? and id = ?", consultoriaId, alunoId);
    }

    /** A observação da série e os nomes da montagem são texto livre do aluno (dado sensível); carga, repetições e datas ficam. */
    void apagarObservacoesDasExecucoes(UUID consultoriaId, UUID alunoId) {
        jdbc.update("update execucao_serie set observacao = null, montagem = null where consultoria_id = ? and aluno_id = ?",
                consultoriaId, alunoId);
    }

    /**
     * Ligações de exercício (item 52): o nome é texto do treinador sobre o treino deste aluno, as linhas saem. Os registros
     * ficam com o exercício da biblioteca (um id), só sem a marca da ligação.
     */
    void apagarLigacoesDeExercicio(UUID consultoriaId, UUID alunoId) {
        for (String tabela : new String[] {"execucao_serie", "registro_cardio", "nota_de_exercicio"}) {
            jdbc.update("update " + tabela + " set ligacao_id = null where consultoria_id = ? and aluno_id = ?",
                    consultoriaId, alunoId);
        }
        jdbc.update("delete from ligacao_de_exercicio where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
    }

    /** Cardio (V368): batimento, calorias e esforço são dado de saúde; tempo, distância e data ficam, como carga e repetições. */
    void apagarDadosDeSaudeDosCardios(UUID consultoriaId, UUID alunoId) {
        jdbc.update("update registro_cardio set batimento_medio = null, calorias = null, esforco = null "
                + "where consultoria_id = ? and aluno_id = ?", consultoriaId, alunoId);
    }

    /**
     * O comentário que o aluno escreveu ao concluir um treino é texto livre (dado sensível). A linha fica (feito, resultado,
     * duração e data não identificam ninguém e alimentam as contagens); só o texto sai. Roda com a chave do retorno ligada ou não.
     */
    void apagarComentariosDasSessoesConcluidas(UUID consultoriaId, UUID alunoId) {
        // O nome do treino (V199) deixou de ser restrito na leitura da equipe, mas é texto livre do aluno: sai igual. O esforço é
        // restrito como o comentário (decisão de 30/11) e sai junto. No mais, a linha fica.
        jdbc.update("update sessao_concluida set comentario = null, nome = null, esforco = null where aluno_id = ? and consultoria_id = ?",
                alunoId, consultoriaId);
        // As notas dos exercícios (V199): só o texto sai; a linha (dia, exercício) não identifica ninguém.
        jdbc.update("update nota_de_exercicio set texto = null where aluno_id = ? and consultoria_id = ?",
                alunoId, consultoriaId);
        // O push pendente de nota leva o nome do aluno em `corpo` (referencia = aluno): sai junto, o aviso sai genérico.
        jdbc.update("update push_envio set corpo = null where consultoria_id = ? and tipo = 'NOTA_NO_TREINO' and referencia = ?",
                consultoriaId, alunoId);
    }

    /**
     * Indicação de alunos (V081): as inscrições que este aluno indicou perdem o vínculo (a FK com {@code SET NULL} só age em DELETE
     * e a anonimização não apaga a linha) e o código do link dele é trocado por outro aleatório, então o link antigo que circula em
     * WhatsApp deixa de valer. As duas linhas saem sempre de {@code consultoria_id}; nada disso vai a log nem à auditoria.
     */
    void desfazerIndicacoes(UUID consultoriaId, UUID alunoId) {
        jdbc.update("update inscricao set indicado_por_aluno_id = null where consultoria_id = ? and indicado_por_aluno_id = ?",
                consultoriaId, alunoId);
        jdbc.update("update aluno set codigo_indicacao = gen_random_uuid() where consultoria_id = ? and id = ?",
                consultoriaId, alunoId);
    }

    /**
     * Comunidade (V065): o que o usuário do aluno escreveu sai do ar. Posts e comentários perdem texto, vídeo, busca, foto e nome
     * (o nome civil ficava gravado em {@code autor_nome}) e ficam ocultos; as reações e os votos de enquete dele são apagados. Uma linha vazia e oculta
     * preserva as contagens dos outros e a FK. As linhas saem de {@code consultoria_id} e do usuário do aluno
     * ({@code autor_id}/{@code usuario_id}, é o que a tabela guarda, não o {@code aluno_id}).
     */
    void anonimizarComunidade(UUID consultoriaId, UUID usuarioId, String nomeAnonimizado) {
        jdbc.update("update comunidade_mural_post set autor_nome = ?, autor_foto_url = null, texto = '', video_url = null, texto_busca = '', "
                + "oculto = true where consultoria_id = ? and autor_id = ?", nomeAnonimizado, consultoriaId, usuarioId);
        jdbc.update("update comunidade_mural_comentario set autor_nome = ?, autor_foto_url = null, texto = '', oculto = true "
                + "where consultoria_id = ? and autor_id = ?", nomeAnonimizado, consultoriaId, usuarioId);
        jdbc.update("update comunidade_aula_comentario set autor_nome = ?, autor_foto_url = null, texto = '', oculto = true "
                + "where consultoria_id = ? and autor_id = ?", nomeAnonimizado, consultoriaId, usuarioId);
        jdbc.update("delete from comunidade_mural_reacao where consultoria_id = ? and usuario_id = ?", consultoriaId, usuarioId);
        // Os votos identificados em enquetes (V072) saem junto: a opção e o horário dizem o que ele escolheu e quando.
        jdbc.update("delete from comunidade_enquete_voto where consultoria_id = ? and usuario_id = ?", consultoriaId, usuarioId);
        // Fotos que ele enviou (de post ou pendentes) e denúncias que ele fez saem do banco (V071); sempre com a consultoria.
        jdbc.update("delete from comunidade_mural_foto where consultoria_id = ? and autor_id = ?", consultoriaId, usuarioId);
        jdbc.update("delete from comunidade_mural_denuncia where consultoria_id = ? and usuario_id = ?", consultoriaId, usuarioId);
    }

    /**
     * O app sugere "Treino de nome" como título, então o nome da pessoa fica gravado nos títulos de planos, versões e
     * pastas. O conteúdo dos treinos (exercícios) e as datas ficam, para as contagens.
     */
    void apagarNomesDosTitulos(UUID consultoriaId, UUID alunoId) {
        jdbc.update("update plano_treino_versao set titulo = ? where consultoria_id = ? and plano_id in "
                + "(select id from plano_treino where consultoria_id = ? and aluno_id = ?)",
                TITULO_DO_PLANO, consultoriaId, consultoriaId, alunoId);
        jdbc.update("update plano_treino set titulo = ? where consultoria_id = ? and aluno_id = ?",
                TITULO_DO_PLANO, consultoriaId, alunoId);
        jdbc.update("update plano_mobilidade_versao set titulo = ? where consultoria_id = ? and plano_id in "
                + "(select id from plano_mobilidade where consultoria_id = ? and aluno_id = ?)",
                TITULO_DO_PLANO, consultoriaId, consultoriaId, alunoId);
        jdbc.update("update plano_mobilidade set titulo = ? where consultoria_id = ? and aluno_id = ?",
                TITULO_DO_PLANO, consultoriaId, alunoId);
        jdbc.update("update pasta_plano set titulo = ? where consultoria_id = ? and aluno_id = ?",
                TITULO_DA_PASTA, consultoriaId, alunoId);
    }

    /**
     * Texto livre dentro dos planos de treino e de mobilidade do aluno, no rascunho e em toda versão publicada
     * ({@link TextoLivreDosPlanos}). O conteúdo é JSON e a versão é imutável pela JPA, então a limpeza é aqui; as linhas
     * saem sempre de {@code consultoria_id} e {@code aluno_id} (a versão, pelo plano do aluno).
     */
    void apagarTextoLivreDosPlanos(UUID consultoriaId, UUID alunoId) {
        for (String plano : new String[] {"plano_treino", "plano_mobilidade"}) {
            limparConteudo("select id, rascunho::text from " + plano + " where consultoria_id = ? and aluno_id = ?",
                    "update " + plano + " set rascunho = ?::jsonb where consultoria_id = ? and id = ?", consultoriaId, alunoId);
            limparConteudo("select id, conteudo::text from " + plano + "_versao where consultoria_id = ? and plano_id in "
                            + "(select id from " + plano + " where consultoria_id = ? and aluno_id = ?)",
                    "update " + plano + "_versao set conteudo = ?::jsonb where consultoria_id = ? and id = ?",
                    consultoriaId, consultoriaId, alunoId);
        }
    }

    private void limparConteudo(String consulta, String atualizacao, Object... parametros) {
        UUID consultoriaId = (UUID) parametros[0];
        var linhas = jdbc.query(consulta, (rs, n) -> new Object[] {rs.getObject(1, UUID.class), rs.getString(2)}, parametros);
        for (Object[] linha : linhas) {
            String limpo = json.writeValueAsString(TextoLivreDosPlanos.limpar(json.readTree((String) linha[1])));
            jdbc.update(atualizacao, limpo, consultoriaId, linha[0]);
        }
    }
}
