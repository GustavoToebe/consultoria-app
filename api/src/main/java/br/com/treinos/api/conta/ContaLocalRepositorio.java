package br.com.treinos.api.conta;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

import br.com.treinos.api.conta.MinhaContaDto.ClienteDto;
import br.com.treinos.api.conta.MinhaContaDto.ContratacaoDto;
import br.com.treinos.api.web.Fuso;
import tools.jackson.core.type.TypeReference;

import java.sql.Date;
import java.sql.Timestamp;
import java.time.LocalDate;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/**
 * Tabelas locais da Minha conta ({@code direitos_locais}, {@code conta_comercial_local}, {@code cobranca_local}).
 * São globais (sem {@code @TenantId}, como na Central/Servirea): a integração as lê fora do contexto da consultoria.
 * Por isso toda consulta recebe e filtra {@code consultoria_id} explicitamente; SQL nativo permitido no
 * {@code ArquiteturaTest} por isso.
 */
@Component
public class ContaLocalRepositorio {

    private static final TypeReference<Map<String, Long>> LIMITES = new TypeReference<>() { };

    private final JdbcTemplate jdbc;
    private final JsonMapper json;

    public ContaLocalRepositorio(JdbcTemplate jdbc, JsonMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public boolean temDireitos(UUID consultoriaId) {
        return existe("select count(*) from direitos_locais where consultoria_id = ?", consultoriaId);
    }

    public boolean temContaComercial(UUID consultoriaId) {
        return existe("select count(*) from conta_comercial_local where consultoria_id = ?", consultoriaId);
    }

    public boolean temCobrancas(UUID consultoriaId) {
        return existe("select count(*) from cobranca_local where consultoria_id = ?", consultoriaId);
    }

    private static final String UPSERT_DIREITOS = "insert into direitos_locais(consultoria_id, contratacao_id, versao, situacao, "
            + "acesso_liberado, motivo_bloqueio, vigente_ate, plano_codigo, plano_nome, limites, funcionalidades, confirmado_em, "
            + "split_modo, split_percentual_bps, saldo_abater_centavos, meta_mensal_centavos, cobranca_central_id) "
            + "values (?, ?, ?, ?, ?, ?, ?, ?, ?, ?::jsonb, string_to_array(?, ','), ?, ?, ?, ?, ?, ?) "
            + "on conflict (consultoria_id) do update set contratacao_id = excluded.contratacao_id, "
            + "versao = excluded.versao, situacao = excluded.situacao, acesso_liberado = excluded.acesso_liberado, "
            + "motivo_bloqueio = excluded.motivo_bloqueio, vigente_ate = excluded.vigente_ate, "
            + "plano_codigo = excluded.plano_codigo, plano_nome = excluded.plano_nome, limites = excluded.limites, "
            + "funcionalidades = excluded.funcionalidades, confirmado_em = excluded.confirmado_em, "
            + "split_modo = excluded.split_modo, split_percentual_bps = excluded.split_percentual_bps, "
            + "saldo_abater_centavos = excluded.saldo_abater_centavos, meta_mensal_centavos = excluded.meta_mensal_centavos, "
            + "cobranca_central_id = excluded.cobranca_central_id, atualizado_em = now(), "
            // Saiu do teste encerrado (V371): guarda o dia, para a geração não cobrar os meses parados.
            + "cobrancas_retomadas_em = case when " + testeEncerradoNaLinha("direitos_locais") + " is true and "
            + testeEncerradoNaLinha("excluded") + " is not true then (now() at time zone '" + Fuso.ID + "')::date "
            + "else direitos_locais.cobrancas_retomadas_em end";

    /** Grava ou substitui a linha da consultoria (um snapshot por consultoria, como na Central). */
    public void gravarDireitos(DireitosLocais d) {
        gravar(UPSERT_DIREITOS, d);
    }

    /**
     * Webhook e sincronização (contrato 5.3): só uma versão <b>maior</b> que a gravada substitui o snapshot. A conferência
     * está no próprio {@code UPDATE}, então duas entregas simultâneas não deixam a menor ganhar. A linha local sem contratação
     * (teste gravado aqui antes da Central, V156) é assumida pela primeira gravação, qualquer que seja a versão dela; depois de
     * vinculada, só a mesma contratação grava (a adoção é atômica: duas contratações disputando a linha não se sobrepõem).
     * {@code true} = gravou.
     */
    public boolean aplicarSeMaisNova(DireitosLocais d) {
        return gravar(UPSERT_DIREITOS + " where (excluded.versao > direitos_locais.versao or direitos_locais.contratacao_id is null)"
                + " and (direitos_locais.contratacao_id is null or direitos_locais.contratacao_id = excluded.contratacao_id)",
                d) == 1;
    }

    /**
     * Resposta da rota de teste da Central (contrato 6.8): grava o {@code contratacaoId} só se a linha local ainda não tem
     * vínculo (o {@code UPDATE} é a conferência, atômico com o upsert do webhook e da sincronização: quem chega primeiro leva) e,
     * quando o e-mail já usou o teste, o {@code vigenteAte} de ontem que a Central informou. {@code true} = adotou.
     */
    public boolean adotarContratacaoDoTeste(UUID consultoriaId, UUID contratacaoId, LocalDate vigenteAte) {
        return jdbc.update("update direitos_locais set contratacao_id = ?, vigente_ate = coalesce(?, vigente_ate), "
                        + "confirmado_em = now(), atualizado_em = now() where consultoria_id = ? and contratacao_id is null",
                contratacaoId, vigenteAte == null ? null : Date.valueOf(vigenteAte), consultoriaId) == 1;
    }

    /**
     * A Central respondeu {@code testeJaUsado} no registro do teste (V158): marca a linha da contratação dela, adotada agora ou antes
     * (pelo webhook ou pela sincronização). Fica marcada: só importa enquanto o teste está encerrado.
     */
    public void marcarTesteJaUsado(UUID consultoriaId, UUID contratacaoId) {
        jdbc.update("update direitos_locais set teste_ja_usado = true, atualizado_em = now() where consultoria_id = ? and contratacao_id = ?",
                consultoriaId, contratacaoId);
    }

    /** A Central disse que o e-mail do cadastro já tinha usado o teste grátis; {@code false} sem linha. */
    public boolean testeJaUsado(UUID consultoriaId) {
        return Boolean.TRUE.equals(jdbc.query("select teste_ja_usado from direitos_locais where consultoria_id = ?",
                rs -> rs.next() ? rs.getBoolean(1) : null, consultoriaId));
    }

    /** A Central confirmou o estado desta consultoria agora (webhook ou presença na sincronização), mesmo com versão igual. */
    public void confirmar(UUID consultoriaId, java.time.Instant em) {
        jdbc.update("update direitos_locais set confirmado_em = ?, atualizado_em = now() where consultoria_id = ?",
                Timestamp.from(em), consultoriaId);
    }

    /**
     * Abate atomicamente {@code valorAbatidoCentavos} do saldo restante a abater da mensalidade da Central,
     * sem nunca ficar negativo ({@code GREATEST(0, saldo_abater_centavos - :valor)}).
     */
    public int reduzirSaldoAbater(UUID consultoriaId, long valorAbatidoCentavos) {
        if (valorAbatidoCentavos <= 0) {
            return 0;
        }
        return jdbc.update(
                "update direitos_locais set saldo_abater_centavos = greatest(0, saldo_abater_centavos - ?), "
                        + "atualizado_em = now() where consultoria_id = ?",
                valorAbatidoCentavos, consultoriaId);
    }

    private int gravar(String sql, DireitosLocais d) {
        return jdbc.update(sql, d.consultoriaId(), d.contratacaoId(), d.versao(), d.situacao(), d.acessoLiberado(),
                d.motivoBloqueio(), d.vigenteAte() == null ? null : Date.valueOf(d.vigenteAte()), d.planoCodigo(),
                d.planoNome(), json.writeValueAsString(d.limites()), String.join(",", d.funcionalidades()),
                Timestamp.from(d.confirmadoEm()), d.splitModo(), d.splitPercentualBps(), d.saldoAbaterCentavos(),
                d.metaMensalCentavos(), d.cobrancaCentralId());
    }

    /** {@code cliente} e {@code contratacao} no formato da seção 6.3 do contrato. */
    public void gravarContaComercial(UUID consultoriaId, Object cliente, Object contratacao) {
        jdbc.update("insert into conta_comercial_local(consultoria_id, cliente, contratacao) values (?, ?::jsonb, ?::jsonb) "
                        + "on conflict (consultoria_id) do update set cliente = excluded.cliente, "
                        + "contratacao = excluded.contratacao, atualizado_em = now()",
                consultoriaId, json.writeValueAsString(cliente), json.writeValueAsString(contratacao));
    }

    public void gravarCobranca(UUID consultoriaId, CobrancaLocal c) {
        jdbc.update("insert into cobranca_local(id, consultoria_id, competencia_inicio, competencia_fim, vencimento, "
                        + "valor, situacao, pago_em) values (?, ?, ?, ?, ?, ?, ?, ?) on conflict (id) do nothing",
                c.id(), consultoriaId, Date.valueOf(c.competenciaInicio()), Date.valueOf(c.competenciaFim()),
                Date.valueOf(c.vencimento()), c.valor(), c.situacao(),
                c.pagoEm() == null ? null : Date.valueOf(c.pagoEm()));
    }

    /**
     * A regra única de consultoria <b>suspensa</b> para o que não tem usuário entrando (página, foto e lista públicas da vitrine,
     * reengajamento), como condição SQL sobre a coluna com o id da consultoria: acesso não liberado, situação BLOQUEADA ou CANCELADA,
     * ou teste encerrado (o mesmo do {@code AcessoPorDireitos.testeEncerrado}, que já barra o login sem a Central responder). Vale com
     * {@code TREINOS_INTEGRACAO_BLOQUEIO_ATIVO} ligada ou não e ignora a tolerância de 72 h do {@code confirmado_em}: a Central fora do ar
     * não tira ninguém do ar. Sem linha de direitos, não é suspensa. A coluna vem <b>qualificada</b> ({@code vc.consultoria_id}): sem o alias, o
     * Postgres a resolve dentro da subconsulta e uma suspensa derrubaria todas.
     */
    public static String suspensaSql(String colunaDaConsultoria) {
        return "exists (select 1 from direitos_locais d where d.consultoria_id = " + colunaDaConsultoria
                + " and (not d.acesso_liberado or d.situacao in ('BLOQUEADA', 'CANCELADA')"
                + " or (d.situacao = 'TRIAL' and d.plano_codigo = 'TESTE'"
                + " and d.vigente_ate < (now() at time zone '" + Fuso.ID + "')::date)))";
    }

    /** {@link #suspensaSql} para uma consultoria. */
    public boolean suspensa(UUID consultoriaId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select " + suspensaSql("?"), Boolean.class, consultoriaId));
    }

    /**
     * Teste grátis encerrado, em SQL (o mesmo do {@code AcessoPorDireitos.testeEncerrado}), sobre a coluna qualificada com o id da
     * consultoria. Cala as cobranças automáticas dela (geração das cobranças, lembretes por e-mail e WhatsApp, pausa por atraso e
     * o aviso de atraso à equipe); o resto segue. Mais estreita que {@link #suspensaSql}: consultoria em atraso com a plataforma continua cobrando.
     */
    public static String testeEncerradoSql(String colunaDaConsultoria) {
        return "exists (select 1 from direitos_locais d where d.consultoria_id = " + colunaDaConsultoria
                + " and " + testeEncerradoNaLinha("d") + ")";
    }

    private static String testeEncerradoNaLinha(String d) {
        return "((" + d + ".situacao = 'TRIAL' and " + d + ".plano_codigo = 'TESTE'"
                + " and " + d + ".vigente_ate < (now() at time zone '" + Fuso.ID + "')::date)"
                + " or (" + d + ".situacao = 'BLOQUEADA' and " + d + ".motivo_bloqueio = 'TESTE_ENCERRADO'))";
    }

    /** {@link #testeEncerradoSql} para uma consultoria. */
    public boolean testeEncerrado(UUID consultoriaId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select " + testeEncerradoSql("?"), Boolean.class, consultoriaId));
    }

    /** O dia em que a consultoria voltou de um teste encerrado; nulo se nunca parou. */
    public LocalDate cobrancasRetomadasEm(UUID consultoriaId) {
        return jdbc.query("select cobrancas_retomadas_em from direitos_locais where consultoria_id = ?",
                rs -> rs.next() ? data(rs.getDate(1)) : null, consultoriaId);
    }

    /** Consultorias do plano {@code TESTE} que podem ter aviso do fim do teste em {@code hoje}; quem chama confere uma a uma. */
    public List<UUID> consultoriasNoFimDoTeste(LocalDate hoje) {
        return jdbc.queryForList("select consultoria_id from direitos_locais where plano_codigo = 'TESTE' "
                        + "and (vigente_ate is null or vigente_ate between ? and ?)",
                UUID.class, Date.valueOf(hoje.minusDays(1)), Date.valueOf(hoje.plusDays(1)));
    }

    public Optional<DireitosLocais> direitos(UUID consultoriaId) {
        return jdbc.query("select contratacao_id, versao, situacao, acesso_liberado, motivo_bloqueio, vigente_ate, "
                        + "plano_codigo, plano_nome, limites::text, funcionalidades, confirmado_em, "
                        + "split_modo, split_percentual_bps, saldo_abater_centavos, meta_mensal_centavos, cobranca_central_id "
                        + "from direitos_locais where consultoria_id = ?",
                (rs, n) -> new DireitosLocais(consultoriaId, rs.getObject(1, UUID.class), rs.getLong(2), rs.getString(3),
                        rs.getBoolean(4), rs.getString(5), data(rs.getDate(6)), rs.getString(7), rs.getString(8),
                        json.readValue(rs.getString(9), LIMITES),
                        Arrays.asList((String[]) rs.getArray(10).getArray()), rs.getTimestamp(11).toInstant(),
                        rs.getString(12), rs.getInt(13), rs.getLong(14), rs.getLong(15),
                        rs.getObject(16, UUID.class)),
                consultoriaId).stream().findFirst();
    }

    public Optional<ContaComercialLocal> contaComercial(UUID consultoriaId) {
        return jdbc.query("select cliente::text, contratacao::text from conta_comercial_local where consultoria_id = ?",
                (rs, n) -> new ContaComercialLocal(json.readValue(rs.getString(1), ClienteDto.class),
                        json.readValue(rs.getString(2), ContratacaoDto.class)),
                consultoriaId).stream().findFirst();
    }

    /** Da mais recente para a mais antiga, como no contrato. */
    public List<CobrancaLocal> cobrancas(UUID consultoriaId) {
        return jdbc.query("select id, competencia_inicio, competencia_fim, vencimento, valor, situacao, pago_em "
                        + "from cobranca_local where consultoria_id = ? order by competencia_inicio desc, vencimento desc",
                (rs, n) -> new CobrancaLocal(rs.getObject(1, UUID.class), data(rs.getDate(2)), data(rs.getDate(3)),
                        data(rs.getDate(4)), rs.getBigDecimal(5), rs.getString(6), data(rs.getDate(7))),
                consultoriaId);
    }

    private static LocalDate data(Date valor) {
        return valor == null ? null : valor.toLocalDate();
    }

    private boolean existe(String sql, UUID consultoriaId) {
        Integer total = jdbc.queryForObject(sql, Integer.class, consultoriaId);
        return total != null && total > 0;
    }
}
