package br.com.treinos.api.pagamentos;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.UUID;

/**
 * SQL nativo da fila durável de cancelamento no Asaas ({@code cancelamento_asaas_pendente}), permitido no
 * {@code ArquiteturaTest}: a varredura do worker é global, sem tenant; toda escrita leva {@code consultoria_id} ou o id da
 * linha reservada. Guarda só ids (cobrança nossa e cobrança do Asaas), nunca valor, nome nem segredo. Linha resolvida é
 * apagada: enquanto existir, a cobrança do Asaas ainda pode ser paga.
 */
@Component
class FilaDeCancelamentoAsaas {

    record Pendente(UUID id, UUID consultoriaId, UUID cobrancaId, String asaasCobrancaId, int tentativas) {
        @Override
        public String toString() {
            return "Pendente[...]";
        }
    }

    private final JdbcTemplate jdbc;

    FilaDeCancelamentoAsaas(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Roda na transação de quem chama: a linha nasce e morre junto com a operação do treinador. Repetir o id não duplica. */
    void enfileirar(UUID consultoriaId, UUID cobrancaId, String asaasCobrancaId) {
        jdbc.update("insert into cancelamento_asaas_pendente (id, consultoria_id, cobranca_id, asaas_cobranca_id) "
                + "values (?, ?, ?, ?) on conflict (consultoria_id, asaas_cobranca_id) do nothing",
                UUID.randomUUID(), consultoriaId, cobrancaId, asaasCobrancaId);
    }

    /**
     * Ainda há algo desta consultoria em andamento no Asaas (sem a subconta, a chave que resolve não existe mais): cobrança na
     * fila ou aviso de pagamento por conciliar. Um comando só: o worker troca a linha da fila pelo aviso
     * numa transação, e duas consultas poderiam não ver nenhum dos dois.
     */
    boolean temAndamento(UUID consultoriaId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from cancelamento_asaas_pendente "
                + "where consultoria_id = ?) or exists (select 1 from aviso_de_pagamento where consultoria_id = ? "
                + "and provedor = 'ASAAS' and situacao = 'PENDENTE')", Boolean.class, consultoriaId, consultoriaId));
    }

    /** Há cobrança do Asaas desta cobrança nossa na fila, ou aviso de pagamento dela por conciliar. Um comando só, como acima. */
    boolean temDaCobranca(UUID consultoriaId, UUID cobrancaId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("select exists (select 1 from cancelamento_asaas_pendente "
                + "where consultoria_id = ? and cobranca_id = ?) or exists (select 1 from aviso_de_pagamento "
                + "where consultoria_id = ? and provedor = 'ASAAS' and situacao = 'PENDENTE' and lower(referencia) = ?)",
                Boolean.class, consultoriaId, cobrancaId, consultoriaId, cobrancaId.toString()));
    }

    /** Arrenda até {@code limite} pedidos vencidos (a próxima tentativa vai {@code reservaEmSegundos} para frente). */
    List<Pendente> reservar(int limite, int reservaEmSegundos) {
        return jdbc.query("update cancelamento_asaas_pendente set proxima_tentativa = now() + ? * interval '1 second' "
                + "where id in (select id from cancelamento_asaas_pendente where situacao = 'PENDENTE' "
                + "and proxima_tentativa <= now() order by proxima_tentativa limit ? for update skip locked) "
                + "returning id, consultoria_id, cobranca_id, asaas_cobranca_id, tentativas",
                (rs, n) -> new Pendente(rs.getObject(1, UUID.class), rs.getObject(2, UUID.class), rs.getObject(3, UUID.class),
                        rs.getString(4), rs.getInt(5)),
                reservaEmSegundos, limite);
    }

    void concluir(UUID id) {
        jdbc.update("delete from cancelamento_asaas_pendente where id = ?", id);
    }

    /** Conclui a linha só com o aviso do pagamento gravado (o teto de avisos por referência pode tê-lo recusado). */
    boolean concluirSeAvisado(UUID id, UUID consultoriaId, String asaasCobrancaId) {
        return jdbc.update("delete from cancelamento_asaas_pendente where id = ? and consultoria_id = ? and exists "
                + "(select 1 from aviso_de_pagamento where consultoria_id = ? and provedor = 'ASAAS' and transacao = ?)",
                id, consultoriaId, consultoriaId, asaasCobrancaId) > 0;
    }

    void reagendar(UUID id, long esperaEmSegundos) {
        jdbc.update("update cancelamento_asaas_pendente set tentativas = tentativas + 1, "
                + "proxima_tentativa = now() + ? * interval '1 second' where id = ?", esperaEmSegundos, id);
    }
}
