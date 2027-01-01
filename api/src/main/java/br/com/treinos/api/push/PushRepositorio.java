package br.com.treinos.api.push;

import br.com.treinos.api.web.Fuso;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * SQL nativo do push ({@code push_token} e {@code push_envio}), permitido no {@code ArquiteturaTest}: o job reserva e envia de
 * todas as consultorias de uma vez, sem {@code TenantContext}. Toda escrita leva {@code consultoria_id} explícito e, depois da
 * reserva, confere a posse ({@code reservado_por}). Duas são globais de propósito: {@link #registrar} apaga o mesmo token de
 * qualquer outra conta ou consultoria (o token é único no banco) e {@link #limpar} apaga o token vencido e a fila antiga de
 * todas. O valor do token só sai daqui para o envio ({@link #tokens}); nada daqui lê texto ou compromisso, e o único nome lido é o
 * do aluno do aviso de atenção ({@link #nomesDaAtencao}) e o do aviso de nota ({@link #nomeDoAluno}, só o primeiro entra no
 * corpo), que vão só ao corpo do push do responsável.
 */
@Component
class PushRepositorio {

    /** Um envio arrendado pelo job. {@code referencia}: o aluno (nota, acesso pausado) ou a cobrança e o marco (pagamento atrasado); zero nos demais tipos. */
    record Reservado(UUID id, UUID consultoriaId, UUID usuarioId, int tentativas, TipoDePush tipo, UUID referencia) {

        static final UUID SEM_REFERENCIA = new UUID(0L, 0L);

        Reservado(UUID id, UUID consultoriaId, UUID usuarioId, int tentativas, TipoDePush tipo) {
            this(id, consultoriaId, usuarioId, tentativas, tipo, SEM_REFERENCIA);
        }

        Reservado(UUID id, UUID consultoriaId, UUID usuarioId, int tentativas) {
            this(id, consultoriaId, usuarioId, tentativas, TipoDePush.COMPROMISSO);
        }
    }

    static final int DIAS_DE_VALIDADE_DO_TOKEN = 30;

    private final JdbcTemplate jdbc;

    PushRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ---- token ----

    /**
     * Registra (ou renova) o token do usuário e guarda só os {@code maximo} mais novos. O aparelho é de quem entrou por último:
     * o mesmo token em QUALQUER outra conta ou consultoria é apagado (a única consulta global daqui, de propósito: o token é
     * único no banco e o dono antigo nunca pode avisar um aparelho que já não é dele). O {@code on conflict (token)} só cobre
     * a corrida entre dois registros do mesmo aparelho.
     */
    void registrar(UUID consultoriaId, UUID usuarioId, String token, String plataforma, int maximo) {
        jdbc.update("delete from push_token where token = ? and not (consultoria_id = ? and usuario_id = ?)",
                token, consultoriaId, usuarioId);
        jdbc.update("insert into push_token (id, consultoria_id, usuario_id, token, plataforma) values (?, ?, ?, ?, ?) "
                + "on conflict (token) do update set consultoria_id = excluded.consultoria_id, usuario_id = excluded.usuario_id, "
                + "plataforma = excluded.plataforma, atualizado_em = now()",
                UUID.randomUUID(), consultoriaId, usuarioId, token, plataforma);
        jdbc.update("delete from push_token where id in (select id from push_token where consultoria_id = ? and usuario_id = ? "
                + "order by atualizado_em desc, id offset ?)", consultoriaId, usuarioId, maximo);
    }

    void removerToken(UUID consultoriaId, UUID usuarioId, String token) {
        jdbc.update("delete from push_token where consultoria_id = ? and usuario_id = ? and token = ?", consultoriaId, usuarioId, token);
    }

    void apagarDoUsuario(UUID consultoriaId, UUID usuarioId) {
        jdbc.update("delete from push_token where consultoria_id = ? and usuario_id = ?", consultoriaId, usuarioId);
    }

    /** Token que o Expo disse não existir mais ({@code DeviceNotRegistered}). */
    void apagarTokenInvalido(UUID consultoriaId, String token) {
        jdbc.update("delete from push_token where consultoria_id = ? and token = ?", consultoriaId, token);
    }

    // ---- fila ----

    /**
     * Enfileira um aviso para cada aluno ATIVO e com acesso que já tem token; quem já tem um PENDENTE fica como está. Roda na
     * transação de quem muda o compromisso (mesma conexão).
     */
    void enfileirar(UUID consultoriaId, Collection<UUID> alunoIds, TipoDePush tipo) {
        for (UUID alunoId : alunoIds) {
            jdbc.update("insert into push_envio (id, consultoria_id, usuario_id, tipo) "
                    + "select ?, a.consultoria_id, a.usuario_id, ? from aluno a where a.consultoria_id = ? and a.id = ? "
                    + "and a.ativo and a.anonimizado_em is null and a.usuario_id is not null "
                    + "and exists (select 1 from push_token t where t.consultoria_id = a.consultoria_id and t.usuario_id = a.usuario_id) "
                    + "on conflict (consultoria_id, usuario_id, tipo, referencia) where situacao = 'PENDENTE' and reservado_por is null do nothing",
                    UUID.randomUUID(), tipo.name(), consultoriaId, alunoId);
        }
    }

    /** O responsável do aluno (o critério de "Meus alunos"), ou nulo. */
    UUID responsavelDoAluno(UUID consultoriaId, UUID alunoId) {
        return jdbc.query("select responsavel_id from aluno where consultoria_id = ? and id = ?",
                rs -> rs.next() ? rs.getObject(1, UUID.class) : null, consultoriaId, alunoId);
    }

    /**
     * Enfileira o aviso de atenção para o membro ATIVO da equipe, com a preferência ligada e com token; quem já tem um PENDENTE do
     * tipo fica como está (o aviso junta os alunos). As permissões já foram conferidas em Java ({@code PermissoesDoUsuario}: o
     * Administrador não guarda linhas em {@code perfil_permissao}). Roda na transação de quem chama (mesma conexão), depois de os
     * fatos do envio serem gravados: o {@code criado_em} do envio é o dos fatos deste aluno (o mesmo relógio, o da API), e é dele
     * que {@link #nomesDaAtencao} conta os alunos do aviso.
     */
    /** Como {@link #enfileirar}, com o corpo guardado; o pendente que ainda não saiu passa a levar a contagem nova. */
    void enfileirarEmblemas(UUID consultoriaId, UUID alunoId, String corpo) {
        jdbc.update("insert into push_envio (id, consultoria_id, usuario_id, tipo, corpo) "
                + "select ?, a.consultoria_id, a.usuario_id, 'EMBLEMAS', ? from aluno a where a.consultoria_id = ? and a.id = ? "
                + "and a.ativo and a.anonimizado_em is null and a.usuario_id is not null "
                + "and exists (select 1 from push_token t where t.consultoria_id = a.consultoria_id and t.usuario_id = a.usuario_id) "
                + "on conflict (consultoria_id, usuario_id, tipo, referencia) where situacao = 'PENDENTE' and reservado_por is null "
                + "do update set corpo = excluded.corpo", UUID.randomUUID(), corpo, consultoriaId, alunoId);
    }

    void enfileirarAtencao(UUID consultoriaId, UUID usuarioId, UUID alunoId) {
        jdbc.update("insert into push_envio (id, consultoria_id, usuario_id, tipo, criado_em) "
                + "select ?, u.consultoria_id, u.id, ?, coalesce((select max(f.criado_em) from atualizacao_atencao f "
                + "join atualizacao t on t.consultoria_id = f.consultoria_id and t.id = f.atualizacao_id "
                + "where f.consultoria_id = u.consultoria_id and t.aluno_id = ?), now()) "
                + "from usuario u where u.consultoria_id = ? and u.id = ? "
                + "and u.ativo and u.papel = 'TREINADOR' and u.push_atencao "
                + "and exists (select 1 from push_token t where t.consultoria_id = u.consultoria_id and t.usuario_id = u.id) "
                + "on conflict (consultoria_id, usuario_id, tipo, referencia) where situacao = 'PENDENTE' and reservado_por is null do nothing",
                UUID.randomUUID(), TipoDePush.ATUALIZACAO_ATENCAO.name(), alunoId, consultoriaId, usuarioId);
    }

    /**
     * Enfileira o aviso de nota no treino para o membro ATIVO da equipe, com a preferência ligada e token. {@code corpo} é a frase do
     * aviso individual ({@link TipoDePush#corpoDaNota}: primeiro nome do aluno e exercício, nunca a nota), guardada só enquanto o
     * envio está PENDENTE (sai em {@link #enviado}, {@link #cancelar}, {@link #falhou} e {@link #limpar}). A {@code referencia} é o
     * aluno: o {@code ux_push_envio_pendente} só junta os avisos repetidos do MESMO aluno; alunos diferentes do mesmo responsável
     * ficam em linhas próprias e o job os manda num push só ({@link PushDoExpo}). Não há limite por hora: quem chama decide
     * quando avisar. Roda na transação de quem chama.
     */
    void enfileirarNotaNoTreino(UUID consultoriaId, UUID usuarioId, UUID alunoId, String corpo) {
        enfileirarAoMembro(consultoriaId, usuarioId, TipoDePush.NOTA_NO_TREINO, corpo, alunoId);
    }

    /**
     * Enfileira um aviso com corpo guardado ({@link TipoDePush#juntaPorDestino}) para o membro ATIVO da equipe, com a preferência
     * ligada e token; o pendente repetido da mesma {@code referencia} fica como está. As permissões já foram conferidas em Java.
     * Devolve se a linha entrou. Roda na transação de quem chama.
     */
    boolean enfileirarAoMembro(UUID consultoriaId, UUID usuarioId, TipoDePush tipo, String corpo, UUID referencia) {
        return jdbc.update("insert into push_envio (id, consultoria_id, usuario_id, tipo, corpo, referencia) "
                + "select ?, u.consultoria_id, u.id, ?, ?, ? from usuario u where u.consultoria_id = ? and u.id = ? "
                + "and u.ativo and u.papel = 'TREINADOR' and u.push_atencao "
                + "and exists (select 1 from push_token t where t.consultoria_id = u.consultoria_id and t.usuario_id = u.id) "
                + "on conflict (consultoria_id, usuario_id, tipo, referencia) where situacao = 'PENDENTE' and reservado_por is null do nothing",
                UUID.randomUUID(), tipo.name(), corpo, referencia, consultoriaId, usuarioId) > 0;
    }

    /**
     * Aviso de interessados (V411) para o membro ATIVO com token; as permissões e a preferência já foram conferidas em Java, e o job
     * confere de novo. A primeira sai na hora; a que chega menos de {@code minutos} depois de um envio espera o fim da janela, e
     * as que esperam juntas saem num push só, com a quantidade. Roda na transação de quem chama.
     */
    void enfileirarDeInteressados(UUID consultoriaId, UUID usuarioId, TipoDePush tipo, UUID referencia, int minutos) {
        jdbc.update("insert into push_envio (id, consultoria_id, usuario_id, tipo, referencia, proxima_tentativa) "
                + "select ?, u.consultoria_id, u.id, ?, ?, greatest(now(), (select max(e.enviado_em) from push_envio e "
                + "where e.consultoria_id = u.consultoria_id and e.usuario_id = u.id and e.tipo = ?) + make_interval(mins => ?)) "
                + "from usuario u where u.consultoria_id = ? and u.id = ? and u.ativo and u.papel = 'TREINADOR' "
                + "and exists (select 1 from push_token t where t.consultoria_id = u.consultoria_id and t.usuario_id = u.id) "
                + "on conflict (consultoria_id, usuario_id, tipo, referencia) where situacao = 'PENDENTE' and reservado_por is null do nothing",
                UUID.randomUUID(), tipo.name(), referencia, tipo.name(), minutos, consultoriaId, usuarioId);
    }

    /** Retornos de hoje ou atrasados, não concluídos, de inscrição em atendimento (parâmetros: consultoria e o dia). */
    private static final String RETORNOS_ATE = "from inscricao_retorno r join inscricao i on i.consultoria_id = r.consultoria_id "
            + "and i.id = r.inscricao_id where r.consultoria_id = ? and r.concluido_em is null and r.data <= ? "
            + "and i.situacao in ('NOVA', 'EM_CONTATO', 'EM_NEGOCIACAO') ";

    /**
     * De quem é o retorno no resumo: o responsável dele. O antigo, sem um, vai a quem tem a trava "só os próprios alunos" pela
     * regra de {@code InscricaoRetorno#dono} (o da inscrição e, sem este, quem marcou), a mesma da leitura dessa pessoa.
     */
    private static final String DONO = "coalesce(r.responsavel_id, (select u.id from usuario u join perfil p "
            + "on p.consultoria_id = u.consultoria_id and p.id = u.perfil_id where u.consultoria_id = r.consultoria_id "
            + "and u.id = coalesce(i.responsavel_id, r.criado_por) and p.so_proprios_alunos and not p.acesso_total))";

    /** Quantos retornos até {@code hoje} cada responsável tem; a ordem fixa evita que duas instâncias se travem. */
    Map<UUID, Integer> retornosPorResponsavel(UUID consultoriaId, LocalDate hoje) {
        Map<UUID, Integer> porMembro = new LinkedHashMap<>();
        jdbc.query("select " + DONO + " as dono, count(*) " + RETORNOS_ATE + "and " + DONO + " is not null "
                + "group by 1 order by 1",
                rs -> { porMembro.put(rs.getObject(1, UUID.class), rs.getInt(2)); }, consultoriaId, hoje);
        return porMembro;
    }

    /** O mesmo, de um membro só: reconferido na hora do envio. */
    int retornosPendentes(UUID consultoriaId, UUID usuarioId, LocalDate hoje) {
        Integer n = jdbc.queryForObject("select count(*) " + RETORNOS_ATE + "and " + DONO + " = ?", Integer.class,
                consultoriaId, hoje, usuarioId);
        return n == null ? 0 : n;
    }

    /** O nome do aluno (para o corpo do aviso de nota, que só leva o primeiro), ou nulo. */
    String nomeDoAluno(UUID consultoriaId, UUID alunoId) {
        return jdbc.query("select nome from aluno where consultoria_id = ? and id = ?",
                rs -> rs.next() ? rs.getString(1) : null, consultoriaId, alunoId);
    }

    /** O corpo guardado do envio (só os que {@link TipoDePush#juntaPorDestino} têm), ou nulo. */
    String corpoGuardado(UUID consultoriaId, UUID envioId) {
        return jdbc.query("select corpo from push_envio where consultoria_id = ? and id = ?",
                rs -> rs.next() ? rs.getString(1) : null, consultoriaId, envioId);
    }

    /**
     * Os nomes dos alunos (no máximo 2: só importa se é um só) com pontos de atenção gravados desde que o envio nasceu, ainda
     * ativos, não anonimizados e que ainda têm o membro do envio como responsável. Quem deixou de ser o responsável não vê o nome.
     */
    List<String> nomesDaAtencao(UUID consultoriaId, UUID envioId) {
        return jdbc.queryForList("select a.nome from push_envio p "
                + "join atualizacao_atencao f on f.consultoria_id = p.consultoria_id and f.criado_em >= p.criado_em "
                + "join atualizacao t on t.consultoria_id = f.consultoria_id and t.id = f.atualizacao_id "
                + "join aluno a on a.consultoria_id = t.consultoria_id and a.id = t.aluno_id "
                + "where p.consultoria_id = ? and p.id = ? and a.responsavel_id = p.usuario_id and a.ativo and a.anonimizado_em is null "
                + "group by a.id, a.nome limit 2", String.class, consultoriaId, envioId);
    }

    /** Arrenda um lote de pendentes vencidos num comando só ({@code skip locked}); quem não concluir devolve à fila sozinho. */
    List<Reservado> reservar(UUID dono, int limite, int segundos) {
        return jdbc.query("update push_envio p set reservado_por = ?, reserva_ate = now() + make_interval(secs => ?) "
                + "where p.id in (select id from push_envio where situacao = 'PENDENTE' and proxima_tentativa <= now() "
                + "and (reservado_por is null or reserva_ate < now()) order by proxima_tentativa limit ? for update skip locked) "
                + "returning p.id, p.consultoria_id, p.usuario_id, p.tentativas, p.tipo, p.referencia",
                (rs, n) -> new Reservado(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                        rs.getInt(4), TipoDePush.valueOf(rs.getString(5)), rs.getObject(6, UUID.class)),
                dono, (double) segundos, limite);
    }

    /**
     * Tipos do aluno ({@code COMPROMISSO}, {@code PLANO_LIBERADO}): o usuário ainda é um aluno ativo, não anonimizado, com a conta
     * ativa? Senão o push não vai e os tokens saem. O membro da equipe ({@code ATUALIZACAO_ATENCAO}) é conferido em
     * {@link PushService#situacaoDoMembro}.
     */
    boolean elegivel(UUID consultoriaId, UUID usuarioId) {
        Integer n = jdbc.queryForObject("select count(*) from usuario u join aluno a on a.consultoria_id = u.consultoria_id "
                + "and a.usuario_id = u.id where u.consultoria_id = ? and u.id = ? and u.ativo and a.ativo "
                + "and a.anonimizado_em is null", Integer.class, consultoriaId, usuarioId);
        return n != null && n > 0;
    }

    // ---- lembrete diário (V214) ----

    /**
     * Quem ainda deve receber o lembrete em {@code data} (parâmetros: consultoria e data): aluna ativa, com acesso e conta ativos,
     * que ligou o lembrete, tem o acompanhamento ativo e não registrou o dia. Vale para enfileirar e para reconferir no envio.
     */
    private static final String QUEM_LEMBRAR = "from aluno a join usuario u on u.consultoria_id = a.consultoria_id "
            + "and u.id = a.usuario_id where a.consultoria_id = ? and a.ativo and a.anonimizado_em is null "
            + "and a.acesso_desativado_em is null and a.sexo = 'FEMININO' and a.ciclo_ativado_em is not null "
            + "and not (" + br.com.treinos.api.alunos.PoliticaDeAcesso.PRAZO_VALE
            + " and a.acesso_ate < (now() at time zone 'America/Sao_Paulo')::date) "
            + "and u.ativo and u.push_lembrete_diario and not exists (select 1 from ciclo_dia d "
            + "where d.consultoria_id = a.consultoria_id and d.aluno_id = a.id and d.data = ?) ";

    /**
     * Um envio por aluna e por dia de Brasília, devolvendo quantos entraram. A trava por consultoria põe em fila duas rodadas ao
     * mesmo tempo (instâncias sobrepostas no deploy): a segunda já vê o que a primeira gravou. O índice do PENDENTE não basta, porque
     * o job passa a linha a ENVIADO em segundos. Exige transação aberta.
     */
    int enfileirarLembretes(UUID consultoriaId, LocalDate hoje) {
        jdbc.query("select pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> null, "lembrete-diario:" + consultoriaId);
        return jdbc.update("insert into push_envio (id, consultoria_id, usuario_id, tipo) "
                + "select gen_random_uuid(), a.consultoria_id, a.usuario_id, 'LEMBRETE_DIARIO' " + QUEM_LEMBRAR
                + "and exists (select 1 from push_token t where t.consultoria_id = a.consultoria_id and t.usuario_id = a.usuario_id) "
                + "and not exists (select 1 from push_envio p where p.consultoria_id = a.consultoria_id "
                + "and p.usuario_id = a.usuario_id and p.tipo = 'LEMBRETE_DIARIO' and p.criado_em >= ? and p.criado_em < ?) "
                + "on conflict (consultoria_id, usuario_id, tipo, referencia) where situacao = 'PENDENTE' and reservado_por is null do nothing",
                consultoriaId, hoje, inicioDoDia(hoje), inicioDoDia(hoje.plusDays(1)));
    }

    /**
     * Na hora do envio: o envio é de {@code hoje} (o lembrete de um dia só vale nele; a fila atrasada não passa da meia-noite
     * de Brasília) e ela não registrou o dia, não desligou o lembrete nem o acompanhamento depois de entrar na fila?
     */
    boolean lembreteAindaVale(UUID consultoriaId, UUID usuarioId, UUID envioId, LocalDate hoje) {
        Integer n = jdbc.queryForObject("select count(*) " + QUEM_LEMBRAR + "and a.usuario_id = ? and exists (select 1 "
                + "from push_envio p where p.consultoria_id = a.consultoria_id and p.id = ? and p.criado_em >= ? "
                + "and p.criado_em < ?)", Integer.class, consultoriaId, hoje, usuarioId, envioId, inicioDoDia(hoje),
                inicioDoDia(hoje.plusDays(1)));
        return n != null && n > 0;
    }

    private static OffsetDateTime inicioDoDia(LocalDate dia) {
        return dia.atStartOfDay(Fuso.BRASILIA).toOffsetDateTime();
    }

    List<String> tokens(UUID consultoriaId, UUID usuarioId) {
        return jdbc.queryForList("select token from push_token where consultoria_id = ? and usuario_id = ? order by criado_em, id",
                String.class, consultoriaId, usuarioId);
    }

    /** Só os aparelhos Android: o aviso de APK antigo não vai ao iPhone da mesma pessoa. */
    List<String> tokensDeAndroid(UUID consultoriaId, UUID usuarioId) {
        return jdbc.queryForList("select token from push_token where consultoria_id = ? and usuario_id = ? and plataforma = 'ANDROID' "
                + "order by criado_em, id", String.class, consultoriaId, usuarioId);
    }

    void enviado(UUID consultoriaId, UUID id, UUID dono) {
        jdbc.update("update push_envio set situacao = 'ENVIADO', tentativas = tentativas + 1, enviado_em = now(), "
                + "erro = null, corpo = null, atualizado_em = now(), reservado_por = null, reserva_ate = null "
                + "where id = ? and consultoria_id = ? and situacao = 'PENDENTE' and reservado_por = ?", id, consultoriaId, dono);
    }

    void cancelar(UUID consultoriaId, UUID id, UUID dono, String motivo) {
        jdbc.update("update push_envio set situacao = 'CANCELADO', motivo = ?, corpo = null, atualizado_em = now(), "
                + "reservado_por = null, reserva_ate = null "
                + "where id = ? and consultoria_id = ? and situacao = 'PENDENTE' and reservado_por = ?",
                motivo, id, consultoriaId, dono);
    }

    /** O envio falhou: conta a tentativa e guarda só a classe do erro. Na {@code maximo}-ésima vira FALHOU; antes, volta à fila. */
    void falhou(UUID consultoriaId, UUID id, UUID dono, String classeDoErro, int maximo, long segundos) {
        // O índice só admite um PENDENTE sem reserva por (consultoria, usuário, tipo, referência). Se um aviso novo já nasceu enquanto
        // esta linha estava reservada, ela não volta à fila: é cancelada ("SUBSTITUIDO") e o aviso novo cobre o mesmo destinatário.
        // Antes, o aviso novo herda o criado_em mais antigo: o de atenção conta os alunos com ponto desde o criado_em do envio, e a
        // linha que sai não pode deixar o aluno dela de fora do texto. Na última tentativa (FALHOU) nada disso vale.
        jdbc.update("update push_envio o set criado_em = p.criado_em, atualizado_em = now() from push_envio p "
                + "where p.id = ? and p.consultoria_id = ? and p.situacao = 'PENDENTE' and p.reservado_por = ? and p.tentativas + 1 < ? "
                + "and o.consultoria_id = p.consultoria_id and o.usuario_id = p.usuario_id and o.tipo = p.tipo "
                + "and o.referencia = p.referencia and o.id <> p.id and o.situacao = 'PENDENTE' and o.reservado_por is null "
                + "and o.criado_em > p.criado_em", id, consultoriaId, dono, maximo);
        jdbc.update("update push_envio p set tentativas = tentativas + 1, erro = ?, "
                + "situacao = case when p.tentativas + 1 >= ? then 'FALHOU' when " + OUTRA_SEM_RESERVA + " then 'CANCELADO' "
                + "else 'PENDENTE' end, "
                + "motivo = case when p.tentativas + 1 < ? and " + OUTRA_SEM_RESERVA + " then 'SUBSTITUIDO' else p.motivo end, "
                + "corpo = case when p.tentativas + 1 >= ? or " + OUTRA_SEM_RESERVA + " then null else p.corpo end, "
                + "proxima_tentativa = now() + make_interval(secs => ?), atualizado_em = now(), "
                + "reservado_por = null, reserva_ate = null "
                + "where p.id = ? and p.consultoria_id = ? and p.situacao = 'PENDENTE' and p.reservado_por = ?",
                classeDoErro, maximo, maximo, maximo, (double) segundos, id, consultoriaId, dono);
    }

    /** Já existe outro PENDENTE sem reserva com a mesma chave da linha {@code p} (a que o {@code ux_push_envio_pendente} protege). */
    private static final String OUTRA_SEM_RESERVA = "exists (select 1 from push_envio o where o.consultoria_id = p.consultoria_id "
            + "and o.usuario_id = p.usuario_id and o.tipo = p.tipo and o.referencia = p.referencia and o.id <> p.id "
            + "and o.situacao = 'PENDENTE' and o.reservado_por is null)";

    /**
     * Limpeza global: pendente velho demais não faz mais sentido ("Compromisso atualizado" horas depois), o concluído some em 7
     * dias e o token que o app não renova há {@value #DIAS_DE_VALIDADE_DO_TOKEN} dias some também (o app registra de novo a
     * cada abertura da área do aluno; sem abrir o app por um mês, o aparelho foi trocado, apagado ou esquecido).
     */
    void limpar(int horasDePendente) {
        jdbc.update("delete from push_token where atualizado_em < now() - make_interval(days => ?)", DIAS_DE_VALIDADE_DO_TOKEN);
        jdbc.update("update push_envio set situacao = 'CANCELADO', motivo = 'EXPIRADO', corpo = null, atualizado_em = now(), "
                + "reservado_por = null, reserva_ate = null where situacao = 'PENDENTE' "
                + "and criado_em < now() - make_interval(hours => ?) and (reservado_por is null or reserva_ate < now())", horasDePendente);
        jdbc.update("delete from push_envio where situacao <> 'PENDENTE' and atualizado_em < now() - interval '7 days'");
    }
}
