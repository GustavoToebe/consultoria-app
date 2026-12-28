package br.com.treinos.api.pagamentos;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import br.com.treinos.api.pagamentos.provedor.ConsultaDeCobranca;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

/**
 * SQL nativo da caixa de entrada dos avisos de pagamento ({@code aviso_de_pagamento}), permitido no {@code ArquiteturaTest}:
 * a fila do conciliador e a limpeza são globais (vêm de todas as consultorias, sem {@code TenantContext}) e a busca do token
 * do webhook roda antes de se saber a consultoria. Todo o resto leva {@code consultoria_id} explícito, e nada daqui guarda
 * ou devolve o corpo do aviso: só identificadores, o hash e o andamento. O nome do aluno só sai em {@link #conferencias}, que
 * quem chama protege com a permissão de ver alunos.
 */
@Component
class AvisoDePagamentoRepositorio {

    /** Transações distintas que o webhook pode gravar por referência; acima disso nada mais é gravado. */
    static final int MAXIMO_DE_AVISOS = 20;
    /** O mesmo, só para o retorno do navegador: conta à parte e nunca ocupa o teto do webhook. */
    static final int MAXIMO_DE_RETORNOS = 5;
    /** Intervalo mínimo para o retorno do navegador pedir outra consulta de uma transação já resolvida. */
    static final int INTERVALO_DO_RETORNO_EM_SEGUNDOS = 3600;
    /** Origem do aviso da InfinitePay, em {@code evento_tipo}: o webhook dela informou a transação e o pedido juntos. */
    static final String ORIGEM_WEBHOOK = "WEBHOOK";
    /** Só o retorno do navegador citou a transação; o webhook, quando chega, assume o aviso. */
    static final String ORIGEM_NAVEGADOR = "NAVEGADOR";
    private static final String SO_DO_NAVEGADOR = "aviso_de_pagamento.evento_tipo = '" + ORIGEM_NAVEGADOR + "'";
    /** Motivo da conferência de uma transação aplicada que o provedor diz ter sido estornada. */
    static final String ESTORNO_INFORMADO = "ESTORNO_INFORMADO";
    /** Pelo motivo ou pela marca do evento: o aviso que já estava em conferência por outro motivo só ganha a marca. */
    private static final String TEM_ESTORNO = "(a.estorno_avisado_em is not null or coalesce(a.motivo, '') = '" + ESTORNO_INFORMADO + "')";

    /** Um aviso arrendado pelo conciliador. {@code revisao} é a lida na reserva: se mudar até o fim, o aviso foi rearmado. */
    record Reservado(UUID id, UUID consultoriaId, String referencia, String transacao, String slug, int revisao,
                     String eventoTipo) {

        @Override
        public String toString() {
            return "Reservado[...]";
        }
    }

    /** A linha do aviso lida sob trava, para concluir. {@code estornoAvisado} = a marca permanente do evento {@code refunded}. */
    record Travado(String situacao, int revisao, int tentativas, UUID reservadoPor, boolean estornoAvisado) {
    }

    /**
     * O que o pagamento confirmado deixa de informação no aviso: o meio como o provedor o nomeou, as parcelas e o valor
     * bruto pago (pode incluir juros repassados). Só informação, nunca taxa nem líquido; campo ausente = nulo.
     */
    record DadosDoPagamento(String formaCapturada, Integer parcelas, Long valorBrutoCentavos) {

        static final DadosDoPagamento NENHUM = new DadosDoPagamento(null, null, null);

        static DadosDoPagamento de(ConsultaDeCobranca consulta) {
            Long bruto = consulta.valorPagoCentavos() != null && consulta.valorPagoCentavos() > 0
                    ? consulta.valorPagoCentavos() : null;
            return new DadosDoPagamento(consulta.formaCapturada(), consulta.parcelas(), bruto);
        }
    }

    /** {@code interessadoNome} só no link pré-aceite ainda sem aluno. */
    record Conferencia(UUID id, UUID alunoId, String alunoNome, String interessadoNome, UUID cobrancaId, LocalDate competencia,
                       Long valorCobrancaCentavos, Long valorPagoCentavos, String motivo, Instant recebidoEm, String provedor,
                       String idExterno) {

        @Override
        public String toString() {
            return "Conferencia[" + id + "]";
        }
    }

    private final JdbcTemplate jdbc;

    AvisoDePagamentoRepositorio(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** A consultoria dona do token do webhook (vai no caminho da rota pública); nada é gravado por esta leitura. */
    Optional<UUID> consultoriaDoToken(String provedor, String token) {
        return jdbc.query("select consultoria_id from credencial_pagamento where provedor = ? and token_aviso = ?",
                (rs, n) -> rs.getObject(1, UUID.class), provedor, token).stream().findFirst();
    }

    /** A consultoria dona do token do caminho do webhook da Kiwify (rota pública, antes de saber a consultoria). */
    Optional<UUID> consultoriaDoTokenDaKiwify(String token) {
        return jdbc.query("select consultoria_id from credencial_kiwify where token_caminho = ?",
                (rs, n) -> rs.getObject(1, UUID.class), token).stream().findFirst();
    }

    /** A consultoria dona do token do caminho do webhook do Asaas (rota pública, antes de saber a consultoria). */
    Optional<UUID> consultoriaDoTokenDoAsaas(String tokenCaminho) {
        return jdbc.query("select consultoria_id from subconta_asaas where token_caminho = ?",
                (rs, n) -> rs.getObject(1, UUID.class), tokenCaminho).stream().findFirst();
    }

    /**
     * O aviso da Kiwify: {@code referencia} = {@code order_id} e {@code transacao} = {@code order_id:evento}, então o mesmo
     * pedido e evento repetidos só rearmam a consulta (mesmo upsert e mesmo teto de {@link #registrar}). Depois de gravar ou
     * rearmar, guarda só o tipo do evento e a assinatura. Nunca o corpo nem o e-mail do comprador.
     */
    boolean registrarDaKiwify(UUID consultoriaId, String orderId, String evento, String assinaturaId, String hashCorpo) {
        String transacao = orderId + ":" + evento;
        boolean gravou = registrar(consultoriaId, KiwifyConfiguracaoService.PROVEDOR, orderId, transacao, null, hashCorpo, null);
        if (gravou) {
            jdbc.update("update aviso_de_pagamento set evento_tipo = ?, assinatura_id = ? "
                    + "where consultoria_id = ? and provedor = ? and transacao = ?",
                    evento, assinaturaId, consultoriaId, KiwifyConfiguracaoService.PROVEDOR, transacao);
        }
        return gravou;
    }

    /**
     * A conta (InfiniteTag) que gerou um link desta referência (o {@code order_nsu}: cobrança do aluno ou link pré-aceite). Fica
     * mesmo depois de a consultoria trocar a conta ou o link ser esquecido: é com ela que o pagamento de um link antigo é
     * conferido. Só vem daqui, nunca do aviso.
     */
    void registrarContaDoLink(UUID consultoriaId, UUID referencia, String conta) {
        jdbc.update("insert into link_infinitepay (consultoria_id, referencia, conta) values (?, ?, ?) "
                + "on conflict (consultoria_id, referencia, conta) do update set criado_em = now()", consultoriaId, referencia, conta);
    }

    /** As contas que geraram links desta referência, da mais nova para a mais antiga. */
    List<String> contasDoLink(UUID consultoriaId, UUID referencia) {
        return jdbc.queryForList("select conta from link_infinitepay where consultoria_id = ? and referencia = ? "
                + "order by criado_em desc, conta", String.class, consultoriaId, referencia);
    }

    /**
     * Grava o aviso ou rearma a consulta de um que já existe (mesma transação do provedor): {@code revisao + 1}, PENDENTE,
     * já. APLICADO e IGNORADO também rearmam (é assim que se descobre um estorno); CONFERIR e CONFERIDO não mudam, para
     * não reabrir o que o treinador já resolveu nem multiplicar a fila de conferência. A reserva de quem consulta não é
     * tocada: ele vê a revisão nova ao concluir. A {@code referencia} gravada primeiro é a que vale, menos no aviso que só o
     * retorno do navegador criou ({@link #ORIGEM_NAVEGADOR}): este assume a referência, o slug e a {@code origem} do webhook e
     * volta à fila mesmo em CONFERIR (ou CONFERIDO, se a referência era outra ou se a cobrança segue ABERTA). Este upsert nunca escreve
     * {@code estorno_avisado_em}: a marca do {@code refunded} (ver {@link #registrarEstorno}) sobrevive a qualquer repetição.
     *
     * <p>Teto de {@value #MAXIMO_DE_AVISOS} transações distintas por (consultoria, provedor, referência): cada transação nova
     * vira uma consulta ao provedor. Conta-se linhas, não repetições: repetir uma transação que já existe só a rearma e nunca
     * gasta o teto; a 21ª transação distinta não é gravada, e as do retorno do navegador não entram nesta conta. A conferência é
     * feita no mesmo comando que grava, sem corrida. Devolve se gravou ou rearmou algo.
     *
     * <p>{@code origem}: {@link #ORIGEM_WEBHOOK} na InfinitePay; nula nos outros provedores.
     */
    boolean registrar(UUID consultoriaId, String provedor, String referencia, String transacao, String slug, String hashCorpo,
                      String origem) {
        return jdbc.update("insert into aviso_de_pagamento (id, consultoria_id, provedor, referencia, transacao, slug, hash_corpo, "
                + "recebido_em, revisao, proxima_tentativa, situacao, evento_tipo) select ?::uuid, ?::uuid, ?::varchar, ?::varchar, "
                + "?::varchar, ?::varchar, ?::char(64), now(), 1, now(), 'PENDENTE', ?::varchar where ((select count(*) "
                + "from aviso_de_pagamento where consultoria_id = ?::uuid and provedor = ?::varchar and referencia = ?::varchar "
                + "and evento_tipo is distinct from '" + ORIGEM_NAVEGADOR + "') < ? "
                + "or exists (select 1 from aviso_de_pagamento where consultoria_id = ?::uuid and provedor = ?::varchar "
                + "and transacao = ?::varchar)) "
                + "on conflict (consultoria_id, provedor, transacao) do update set revisao = aviso_de_pagamento.revisao + 1, "
                + "situacao = 'PENDENTE', motivo = null, tentativas = 0, proxima_tentativa = now(), recebido_em = now(), "
                + "hash_corpo = excluded.hash_corpo, conferido_por = null, conferido_em = null, "
                + "slug = case when " + SO_DO_NAVEGADOR + " then excluded.slug "
                + "else coalesce(excluded.slug, aviso_de_pagamento.slug) end, "
                + "referencia = case when " + SO_DO_NAVEGADOR + " then excluded.referencia else aviso_de_pagamento.referencia end, "
                + "cobranca_id = case when " + SO_DO_NAVEGADOR + " then null else aviso_de_pagamento.cobranca_id end, "
                + "evento_tipo = case when " + SO_DO_NAVEGADOR + " or aviso_de_pagamento.referencia = excluded.referencia "
                + "then coalesce(excluded.evento_tipo, aviso_de_pagamento.evento_tipo) else aviso_de_pagamento.evento_tipo end "
                + "where aviso_de_pagamento.situacao in ('PENDENTE', 'APLICADO', 'IGNORADO') or (" + SO_DO_NAVEGADOR + " and "
                + "(aviso_de_pagamento.situacao = 'CONFERIR' or aviso_de_pagamento.referencia <> excluded.referencia "
                + "or exists (select 1 from cobranca_aluno c where c.consultoria_id = aviso_de_pagamento.consultoria_id "
                + "and c.id::text = aviso_de_pagamento.referencia and c.situacao = 'ABERTA')))",
                UUID.randomUUID(), consultoriaId, provedor, referencia, transacao, slug, hashCorpo, origem, consultoriaId,
                provedor, referencia, MAXIMO_DE_AVISOS, consultoriaId, provedor, transacao) > 0;
    }

    /**
     * O retorno do navegador do aluno: cria o aviso ({@link #ORIGEM_NAVEGADOR}) ou pede outra consulta do que já foi
     * resolvido (APLICADO ou IGNORADO), da mesma referência e no máximo uma vez a cada
     * {@value #INTERVALO_DO_RETORNO_EM_SEGUNDOS} s. O PENDENTE já está na fila: mexer nele só recomeçaria a espera. Nunca muda a
     * referência, o slug nem a origem de um aviso que existe. Teto próprio de {@value #MAXIMO_DE_RETORNOS} por referência. O {@code slug} só serve à
     * consulta ao provedor, e o do webhook o substitui.
     */
    boolean registrarRetorno(UUID consultoriaId, String provedor, String referencia, String transacao, String slug,
                             String hashCorpo) {
        return jdbc.update("insert into aviso_de_pagamento (id, consultoria_id, provedor, referencia, transacao, slug, hash_corpo, "
                + "recebido_em, revisao, proxima_tentativa, situacao, evento_tipo) select ?::uuid, ?::uuid, ?::varchar, ?::varchar, "
                + "?::varchar, ?::varchar, ?::char(64), now(), 1, now(), 'PENDENTE', '" + ORIGEM_NAVEGADOR + "' where (select count(*) "
                + "from aviso_de_pagamento where consultoria_id = ?::uuid and provedor = ?::varchar and referencia = ?::varchar "
                + "and evento_tipo = '" + ORIGEM_NAVEGADOR + "') < ? "
                + "on conflict (consultoria_id, provedor, transacao) do update set revisao = aviso_de_pagamento.revisao + 1, "
                + "situacao = 'PENDENTE', motivo = null, tentativas = 0, proxima_tentativa = now(), recebido_em = now(), "
                + "hash_corpo = excluded.hash_corpo where aviso_de_pagamento.situacao in ('APLICADO', 'IGNORADO') "
                + "and aviso_de_pagamento.referencia = excluded.referencia "
                + "and aviso_de_pagamento.recebido_em < now() - make_interval(secs => ?)",
                UUID.randomUUID(), consultoriaId, provedor, referencia, transacao, slug, hashCorpo, consultoriaId, provedor,
                referencia, MAXIMO_DE_RETORNOS, (double) INTERVALO_DO_RETORNO_EM_SEGUNDOS) > 0;
    }

    /** O aviso depois de um evento {@code refunded}: o id e se este evento o levou para a conferência agora. */
    record EstornoRegistrado(UUID id, boolean foiParaConferir) {
    }

    /**
     * O provedor mandou o evento {@code refunded} desta transação. Grava a marca permanente {@code estorno_avisado_em} (a
     * primeira vez que veio; nenhum aviso posterior a zera ou muda, porque nenhum outro comando do repositório a escreve) e
     * mexe na situação pela regra do dono, sem nova consulta e sem tocar na cobrança nem na baixa:
     * <ul>
     * <li>marca nova e aviso PENDENTE, APLICADO, IGNORADO ou CONFERIDO: vai para CONFERIR/{@value #ESTORNO_INFORMADO}. Reabre o
     * CONFERIDO porque o estorno é um fato novo que o treinador ainda não viu; o que o aviso já guardava (valor, forma) fica;</li>
     * <li>marca nova e aviso já em CONFERIR por outro motivo: o motivo atual fica, só a marca é gravada;</li>
     * <li>marca que já existia: nada muda (não reabre o CONFERIDO de um estorno que o treinador já viu);</li>
     * <li>aviso que ainda não existe: nasce PENDENTE já com a marca (o conciliador a vê ao concluir e manda para a conferência
     * mesmo que a consulta diga "pago"), respeitando o mesmo teto de {@value #MAXIMO_DE_AVISOS} transações distintas;</li>
     * <li>aviso que só o retorno do navegador criou: assume antes a referência e o slug do webhook, como em {@link #registrar}.</li>
     * </ul>
     * Lê a linha com {@code for update}: roda na transação de quem chama. Vazio = aviso novo acima do teto, nada gravado.
     */
    Optional<EstornoRegistrado> registrarEstorno(UUID consultoriaId, String provedor, String referencia, String transacao,
                                                 String slug, String hashCorpo) {
        // Duas voltas: o INSERT pode perder a corrida para outro aviso da mesma transação, que então já está visível.
        for (int volta = 0; volta < 2; volta++) {
            Optional<LinhaDoEstorno> existente = jdbc.query("select id, situacao, estorno_avisado_em is not null, "
                    + "coalesce(" + SO_DO_NAVEGADOR + ", false) "
                    + "from aviso_de_pagamento where consultoria_id = ? and provedor = ? and transacao = ? for update",
                    (rs, n) -> new LinhaDoEstorno(rs.getObject(1, UUID.class), rs.getString(2), rs.getBoolean(3),
                            rs.getBoolean(4)),
                    consultoriaId, provedor, transacao).stream().findFirst();
            if (existente.isPresent()) {
                LinhaDoEstorno linha = existente.get();
                if (linha.soDoNavegador()) {
                    jdbc.update("update aviso_de_pagamento set referencia = ?, slug = ?, cobranca_id = null, situacao = 'PENDENTE', "
                            + "evento_tipo = '" + ORIGEM_WEBHOOK + "' where id = ? and consultoria_id = ?",
                            referencia, slug, linha.id(), consultoriaId);
                    linha = new LinhaDoEstorno(linha.id(), "PENDENTE", linha.jaTinhaMarca(), false);
                }
                return Optional.of(marcarNoExistente(consultoriaId, linha));
            }
            UUID novo = UUID.randomUUID();
            int gravou = jdbc.update("insert into aviso_de_pagamento (id, consultoria_id, provedor, referencia, transacao, slug, "
                    + "hash_corpo, recebido_em, revisao, proxima_tentativa, situacao, estorno_avisado_em) select ?::uuid, ?::uuid, "
                    + "?::varchar, ?::varchar, ?::varchar, ?::varchar, ?::char(64), now(), 1, now(), 'PENDENTE', now() "
                    + "where (select count(*) from aviso_de_pagamento where consultoria_id = ?::uuid and provedor = ?::varchar "
                    + "and referencia = ?::varchar and evento_tipo is distinct from '" + ORIGEM_NAVEGADOR + "') < ? "
                    + "on conflict (consultoria_id, provedor, transacao) do nothing",
                    novo, consultoriaId, provedor, referencia, transacao, slug, hashCorpo, consultoriaId, provedor, referencia,
                    MAXIMO_DE_AVISOS);
            if (gravou > 0) {
                return Optional.of(new EstornoRegistrado(novo, false));
            }
        }
        return Optional.empty();
    }

    private record LinhaDoEstorno(UUID id, String situacao, boolean jaTinhaMarca, boolean soDoNavegador) {
    }

    private EstornoRegistrado marcarNoExistente(UUID consultoriaId, LinhaDoEstorno linha) {
        if (linha.jaTinhaMarca()) {
            return new EstornoRegistrado(linha.id(), false);
        }
        if ("CONFERIR".equals(linha.situacao())) {
            // Já em conferência por outro motivo: o motivo fica, só a marca é gravada.
            jdbc.update("update aviso_de_pagamento set estorno_avisado_em = now() where id = ? and consultoria_id = ?",
                    linha.id(), consultoriaId);
            return new EstornoRegistrado(linha.id(), false);
        }
        // O valor, a forma e os demais dados do pagamento que o aviso já guardava ficam; a cobrança só entra se faltava a
        // ligação (a referência gravada é o id dela; no link pré-aceite, a cobrança que ele virou é a baixada por esta
        // transação), para a conferência mostrar de quem é. Reabrir o CONFERIDO limpa quem o conferiu.
        jdbc.update("update aviso_de_pagamento set estorno_avisado_em = now(), situacao = 'CONFERIR', motivo = '"
                + ESTORNO_INFORMADO + "', recebido_em = now(), reservado_por = null, reserva_ate = null, conferido_por = null, "
                + "conferido_em = null, cobranca_id = coalesce(cobranca_id, (select c.id from cobranca_aluno c "
                + "where c.consultoria_id = aviso_de_pagamento.consultoria_id and (c.id::text = aviso_de_pagamento.referencia "
                + "or (c.provedor = aviso_de_pagamento.provedor and c.id_externo = aviso_de_pagamento.transacao)) limit 1)) "
                + "where id = ? and consultoria_id = ?",
                linha.id(), consultoriaId);
        return new EstornoRegistrado(linha.id(), true);
    }

    /**
     * Arrenda um lote vencido num só comando (molde de {@code FotoRemocaoRepositorio.arrendarVencidas}): {@code skip locked}
     * evita dois conciliadores com o mesmo aviso, e quem não terminar em {@code segundos} o devolve à fila sozinho.
     */
    List<Reservado> reservar(UUID dono, int limite, int segundos, String provedor) {
        return jdbc.query("update aviso_de_pagamento a set reservado_por = ?, reserva_ate = now() + make_interval(secs => ?) "
                + "where a.id in (select id from aviso_de_pagamento where situacao = 'PENDENTE' and provedor = ? "
                + "and proxima_tentativa <= now() "
                + "and (reservado_por is null or reserva_ate < now()) order by proxima_tentativa limit ? for update skip locked) "
                + "returning a.id, a.consultoria_id, a.referencia, a.transacao, a.slug, a.revisao, a.evento_tipo",
                (rs, n) -> new Reservado(rs.getObject("id", UUID.class), rs.getObject("consultoria_id", UUID.class),
                        rs.getString("referencia"), rs.getString("transacao"), rs.getString("slug"), rs.getInt("revisao"),
                        rs.getString("evento_tipo")),
                dono, (double) segundos, provedor, limite);
    }

    /** Trava a linha do aviso (a primeira trava do concluir: nunca se trava o aviso depois da cobrança). */
    Optional<Travado> travar(UUID consultoriaId, UUID id) {
        return jdbc.query("select situacao, revisao, tentativas, reservado_por, estorno_avisado_em is not null as estorno_avisado "
                + "from aviso_de_pagamento where id = ? and consultoria_id = ? for update",
                (rs, n) -> new Travado(rs.getString("situacao"), rs.getInt("revisao"), rs.getInt("tentativas"),
                        rs.getObject("reservado_por", UUID.class), rs.getBoolean("estorno_avisado")), id, consultoriaId)
                .stream().findFirst();
    }

    /** Devolve o aviso à fila como está (foi rearmado no meio, ou não há o que fazer agora). */
    void liberar(UUID consultoriaId, UUID id) {
        jdbc.update("update aviso_de_pagamento set reservado_por = null, reserva_ate = null where id = ? and consultoria_id = ?",
                id, consultoriaId);
    }

    /** Nova tentativa daqui a {@code segundos}, contando uma tentativa. */
    void reagendar(UUID consultoriaId, UUID id, long segundos) {
        jdbc.update("update aviso_de_pagamento set tentativas = tentativas + 1, "
                + "proxima_tentativa = now() + make_interval(secs => ?), reservado_por = null, reserva_ate = null "
                + "where id = ? and consultoria_id = ?", (double) segundos, id, consultoriaId);
    }

    /** Fecha o aviso nesta rodada (APLICADO, IGNORADO ou CONFERIR) e libera a reserva. */
    void encerrar(UUID consultoriaId, UUID id, String situacao, String motivo, Long valorPagoCentavos, UUID cobrancaId,
                  DadosDoPagamento dados) {
        jdbc.update("update aviso_de_pagamento set situacao = ?, motivo = ?, valor_pago_centavos = ?, cobranca_id = ?, "
                + "forma_capturada = ?, parcelas = ?, valor_bruto_pago_centavos = ?, reservado_por = null, reserva_ate = null "
                + "where id = ? and consultoria_id = ?",
                situacao, motivo, valorPagoCentavos, cobrancaId, dados.formaCapturada(), dados.parcelas(),
                dados.valorBrutoCentavos(), id, consultoriaId);
    }

    /**
     * Fecha como CONFERIR/{@value #ESTORNO_INFORMADO} o aviso de uma transação já aplicada que a consulta não vê mais paga.
     * Não usa {@link #encerrar}: o valor, a cobrança e os dados do pagamento que o aviso já guardava ficam como estão.
     */
    void conferirEstorno(UUID consultoriaId, UUID id, UUID cobrancaId, long valorPagoCentavos) {
        jdbc.update("update aviso_de_pagamento set situacao = 'CONFERIR', motivo = '" + ESTORNO_INFORMADO
                + "', cobranca_id = coalesce(cobranca_id, ?), valor_pago_centavos = coalesce(valor_pago_centavos, ?), "
                + "reservado_por = null, reserva_ate = null where id = ? and consultoria_id = ?",
                cobrancaId, valorPagoCentavos, id, consultoriaId);
    }

    /**
     * Apaga o que já foi resolvido e é velho. Global, sem dado de pessoa. Devolve quantos. O estorno do pagamento de um link
     * pré-aceite ainda sem aluno fica: é ele que impede a aprovação ({@link #estornoInformado}).
     */
    int limpar(int dias) {
        return jdbc.update("delete from aviso_de_pagamento a where a.situacao in ('APLICADO', 'IGNORADO', 'CONFERIDO') "
                + "and a.recebido_em < now() - make_interval(days => ?) and not (" + TEM_ESTORNO + " and exists (select 1 "
                + "from inscricao_cobranca p where p.consultoria_id = a.consultoria_id and p.provedor = a.provedor "
                + "and p.transacao = a.transacao and p.cobranca_aluno_id is null))", dias);
    }

    /** O provedor já informou o estorno desta transação, tenha o treinador conferido ou não. */
    boolean estornoInformado(UUID consultoriaId, String provedor, String transacao) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from aviso_de_pagamento a "
                + "where a.consultoria_id = ? and a.provedor = ? and a.transacao = ? and " + TEM_ESTORNO + ")", Boolean.class,
                consultoriaId, provedor, transacao));
    }

    /**
     * Os avisos para conferir da consultoria, mais recentes primeiro, com cobrança e aluno numa consulta só. A cobrança e o
     * aluno entram pela mesma consultoria do aviso; sem cobrança (ou sem aluno) esses campos voltam nulos.
     */
    List<Conferencia> conferencias(UUID consultoriaId, int limite) {
        return jdbc.query("select a.id, c.aluno_id, al.nome, i.nome as interessado, a.cobranca_id, c.competencia, c.valor_centavos, "
                + "a.valor_pago_centavos, a.motivo, a.recebido_em, a.provedor, "
                + "case when a.provedor = 'KIWIFY' then a.referencia else a.transacao end as id_externo "
                + "from aviso_de_pagamento a "
                + "left join cobranca_aluno c on c.consultoria_id = a.consultoria_id and c.id = a.cobranca_id "
                + "left join aluno al on al.consultoria_id = c.consultoria_id and al.id = c.aluno_id "
                + "left join inscricao_cobranca p on p.consultoria_id = a.consultoria_id and p.id::text = a.referencia "
                + "left join inscricao i on i.consultoria_id = p.consultoria_id and i.id = p.inscricao_id and c.id is null "
                + "where a.consultoria_id = ? and a.situacao = 'CONFERIR' order by a.recebido_em desc, a.id desc limit ?",
                (rs, n) -> new Conferencia(rs.getObject("id", UUID.class), rs.getObject("aluno_id", UUID.class),
                        rs.getString("nome"), rs.getString("interessado"), rs.getObject("cobranca_id", UUID.class),
                        rs.getObject("competencia", LocalDate.class), rs.getObject("valor_centavos", Long.class),
                        rs.getObject("valor_pago_centavos", Long.class), rs.getString("motivo"),
                        rs.getObject("recebido_em", OffsetDateTime.class).toInstant(), rs.getString("provedor"),
                        rs.getString("id_externo")), consultoriaId, limite);
    }

    /** Algum pagamento dos links desta inscrição (o atual ou um já cancelado) espera a conferência do treinador. */
    boolean temConferenciaDaInscricao(UUID consultoriaId, UUID inscricaoId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from inscricao_cobranca p "
                + "join aviso_de_pagamento a on a.consultoria_id = p.consultoria_id and a.referencia = p.id::text "
                + "where p.consultoria_id = ? and p.inscricao_id = ? and a.situacao = 'CONFERIR')", Boolean.class,
                consultoriaId, inscricaoId));
    }

    /** As inscrições com algum pagamento em conferência (a limpeza das encerradas não as apaga). */
    List<UUID> inscricoesEmConferencia(UUID consultoriaId) {
        return jdbc.query("select distinct p.inscricao_id from inscricao_cobranca p "
                + "join aviso_de_pagamento a on a.consultoria_id = p.consultoria_id and a.referencia = p.id::text "
                + "where p.consultoria_id = ? and a.situacao = 'CONFERIR'", (rs, n) -> rs.getObject(1, UUID.class), consultoriaId);
    }

    /** A situação do aviso da consultoria, já com a linha travada (o "conferido" não concorre com o conciliador). */
    Optional<String> situacaoTravada(UUID consultoriaId, UUID id) {
        return jdbc.query("select situacao from aviso_de_pagamento where id = ? and consultoria_id = ? for update",
                (rs, n) -> rs.getString(1), id, consultoriaId).stream().findFirst();
    }

    void marcarConferido(UUID consultoriaId, UUID id, UUID usuarioId) {
        jdbc.update("update aviso_de_pagamento set situacao = 'CONFERIDO', conferido_por = ?, conferido_em = now() "
                + "where id = ? and consultoria_id = ?", usuarioId, id, consultoriaId);
    }

    /**
     * O slug do aviso é o do link do pagador: sai junto com o da cobrança quando o aluno é anonimizado. As cobranças do
     * aluno são achadas pelo {@code order_nsu} (o id delas), que o aviso guarda mesmo sem ligação; a que nasceu de um link
     * pré-aceite, pela transação que a pagou. O aviso do link pré-aceite que não virou cobrança (cancelado e pago mesmo
     * assim) só se liga ao aluno pela inscrição: chamar antes de ela ser apagada, que leva os links em cascata.
     */
    void limparSlugsDoAluno(UUID consultoriaId, UUID alunoId) {
        jdbc.update("update aviso_de_pagamento set slug = null where consultoria_id = ? and slug is not null "
                + "and (referencia in (select id::text from cobranca_aluno where consultoria_id = ? and aluno_id = ?) "
                + "or (provedor, transacao) in (select provedor, id_externo from cobranca_aluno where consultoria_id = ? "
                + "and aluno_id = ?) "
                + "or referencia in (select p.id::text from inscricao i join inscricao_cobranca p "
                + "on p.consultoria_id = i.consultoria_id and p.inscricao_id = i.id where i.consultoria_id = ? and i.aluno_id = ?))",
                consultoriaId, consultoriaId, alunoId, consultoriaId, alunoId, consultoriaId, alunoId);
    }
}
