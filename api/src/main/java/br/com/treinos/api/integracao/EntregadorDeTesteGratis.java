package br.com.treinos.api.integracao;

import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.web.Fuso;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.util.UUID;

/**
 * Entrega à Central o registro do teste grátis ({@code POST /integracao/v1/produtos/{produto}/testes}, contrato 6.8) que o cadastro
 * deixou em {@code central_saida}. A {@code Idempotency-Key} é o id da consultoria, igual em toda repetição (horário e nonce saem novos);
 * o corpo é o que foi congelado no cadastro, então a repetição de um 201 perdido devolve 200 com o mesmo resultado.
 *
 * <ul>
 *   <li><b>201 e 200</b>: adota o {@code contratacaoId} na linha local de direitos (atômico, só se ela ainda não tem vínculo) e, com
 *   {@code testeJaUsado}, grava o {@code vigenteAte} de ontem que a Central informou e marca {@code teste_ja_usado} (V158): o teste
 *   local já nasce encerrado e o administrador cai na tela de assinatura, com o aviso de teste já usado ({@code GET /eu}). Se o PUT de direitos ou a sincronização chegaram antes, já está adotado.</li>
 *   <li><b>5xx, 401, 408, 429, timeout e rede</b>: repete com espera crescente (1, 5, 15 e depois 60 min) por pelo menos 7 dias
 *   ({@link #MAXIMO_DE_TENTATIVAS}; a Central aceita {@code cadastradoEm} antigo); passado disso é falha terminal com alerta.
 *   Falha nossa (banco, JSON) também conta como tentativa: nunca reenvia para sempre.</li>
 *   <li><b>422 SLUG_EM_USO</b>: repete já com o slug da instância acrescido de {@code -2}, {@code -3} até {@code -5} (decisão da
 *   Coordenação, 14/12/2026; só o slug enviado à Central muda, o endereço local da consultoria não); esgotados, falha terminal.</li>
 *   <li><b>Os demais 4xx</b>: terminais. Falha terminal = linha {@code FALHOU} (sem dado pessoal) e {@link AlertaDeOperacao}: a
 *   consultoria existe aqui, com o teste local valendo até o dia 8, e quem opera precisa corrigir o vínculo. Nunca em silêncio.</li>
 * </ul>
 *
 * Nome, e-mail e slug nunca em log: só o id da consultoria e códigos curtos. A chamada HTTP roda fora de transação.
 */
@Component
@ConditionalOnProperty(name = "treinos.integracao.ativa", havingValue = "true")
public class EntregadorDeTesteGratis {

    private static final Logger LOG = LoggerFactory.getLogger(EntregadorDeTesteGratis.class);

    /** 3 esperas curtas (1, 5 e 15 min) mais 168 de 1 h: pouco mais de 7 dias até desistir. */
    static final int MAXIMO_DE_TENTATIVAS = 172;
    private static final int POR_RODADA = 10;
    private static final int ULTIMO_SLUG = 5;
    /** Espera depois da 1ª, 2ª e 3ª tentativa; da 4ª em diante, 1 h. */
    private static final long[] ESPERA_EM_SEGUNDOS = {60, 300, 900, 3600};

    private final CentralClient central;
    private final IntegracaoRepositorio repositorio;
    private final ContaLocalRepositorio contas;
    private final AlertaDeOperacao alertas;
    private final RelatorioDeErros relatorio;
    private final JsonMapper json;
    private final TransactionTemplate transacao;
    private final String caminho;
    private final boolean agendado;

    public EntregadorDeTesteGratis(CentralClient central, IntegracaoRepositorio repositorio, ContaLocalRepositorio contas,
                                   AlertaDeOperacao alertas, RelatorioDeErros relatorio, JsonMapper json,
                                   IntegracaoProperties propriedades,
                                   PlatformTransactionManager transacoes,
                                   @Value("${treinos.integracao.saida-agendada:true}") boolean agendado) {
        this.central = central;
        this.repositorio = repositorio;
        this.contas = contas;
        this.alertas = alertas;
        this.relatorio = relatorio;
        this.json = json;
        this.transacao = new TransactionTemplate(transacoes);
        this.caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/testes";
        this.agendado = agendado;
    }

    /** A rotina; os testes a desligam ({@code treinos.integracao.saida-agendada=false}) e chamam {@link #entregar()} à mão. */
    @Scheduled(fixedDelay = 15_000L, initialDelay = 30_000L)
    public void rotina() {
        if (agendado) {
            entregar();
        }
    }

    @Scheduled(fixedDelay = 86_400_000L, initialDelay = 300_000L)
    public void rotinaDasFalhas() {
        if (agendado) {
            reanunciarFalhas();
        }
    }

    /**
     * É pela linha da tela "Logs" da Central que o operador reenvia, e o relatório de erros descarta o lote que não chegou (Central
     * fora ou chave errada: justo o que esgota as tentativas). Repete as falhas por resolver com o id do item: a Central grava uma só vez.
     */
    public void reanunciarFalhas() {
        for (var falha : repositorio.saidasFalhadas()) {
            relatorio.registrar(new RelatorioDeErros.Erro(falha.id(), falha.em(), falha.consultoriaId(), null, "JOB", falha.tipo(),
                    500, falha.codigo(), null, null));
        }
    }

    /** Uma rodada: reserva até {@value #POR_RODADA} pedidos vencidos e tenta cada um. Nunca lança. Devolve quantos tentou. */
    public int entregar() {
        var itens = repositorio.reservarSaidas(POR_RODADA);
        for (var item : itens) {
            try {
                if (TesteGratisNoCadastro.TIPO.equals(item.tipo())) {
                    entregar(item);
                }
            } catch (InterruptedException e) {
                Thread.currentThread().interrupt();
                break;
            } catch (RuntimeException e) {
                // Falha nossa (banco, JSON): conta a tentativa e respeita o teto; só a classe vai ao log.
                LOG.warn("Entrega do teste grátis falhou ({}).", e.getClass().getSimpleName());
                try {
                    repetir(item, "ERRO_" + e.getClass().getSimpleName());
                } catch (RuntimeException ignorada) {
                    // Nem isso gravou (banco fora): a reserva de 5 min expira e o item volta à fila.
                }
            }
        }
        return itens.size();
    }

    private void entregar(IntegracaoRepositorio.SaidaReservada item) throws InterruptedException {
        CentralClient.Resposta resposta;
        try {
            resposta = central.postJson(caminho, item.corpo().getBytes(StandardCharsets.UTF_8), item.consultoriaId().toString());
        } catch (IOException | RuntimeException e) {
            // Rede, timeout, chave de saída não configurada: tudo repetível. Só a classe: a mensagem de rede pode trazer a URL.
            repetir(item, "REDE_" + e.getClass().getSimpleName());
            return;
        }
        int status = resposta.status();
        if (status == 200 || status == 201) {
            adotar(item, resposta);
        } else if (status == 422 && "SLUG_EM_USO".equals(codigoDoErro(resposta))) {
            outroSlug(item);
        } else if (status >= 400 && status < 500 && status != 401 && status != 408 && status != 429) {
            String codigo = codigoDoErro(resposta);
            terminal(item, codigo.isEmpty() ? "HTTP_" + status : codigo);
        } else {
            repetir(item, "HTTP_" + status);
        }
    }

    private void adotar(IntegracaoRepositorio.SaidaReservada item, CentralClient.Resposta resposta) {
        UUID contratacaoId;
        boolean jaUsado;
        LocalDate vigenteAte;
        try {
            JsonNode corpo = json.readTree(resposta.corpo());
            contratacaoId = UUID.fromString(corpo.path("contratacaoId").asString(""));
            jaUsado = corpo.path("testeJaUsado").asBoolean(false);
            String data = corpo.path("vigenteAte").asString("");
            vigenteAte = data.isEmpty() ? null : LocalDate.parse(data);
        } catch (RuntimeException e) {
            // 2xx sem contratacaoId ou com data ilegível: não se adota nada; repete até esgotar (e alerta).
            repetir(item, "RESPOSTA_INVALIDA");
            return;
        }
        // Teste já usado: a linha local fica com o vigenteAte de ontem que a Central informou (ou o de ontem daqui, se não veio).
        LocalDate encerradoEm = !jaUsado ? null : vigenteAte != null ? vigenteAte : LocalDate.now(Fuso.BRASILIA).minusDays(1);
        Boolean divergente = transacao.execute(status -> {
            if (!contas.adotarContratacaoDoTeste(item.consultoriaId(), contratacaoId, encerradoEm)) {
                // Já tinha vínculo: o PUT de direitos ou a sincronização chegaram antes. Só é problema se for OUTRA contratação.
                var atual = contas.direitos(item.consultoriaId()).orElse(null);
                if (atual != null && atual.contratacaoId() != null && !contratacaoId.equals(atual.contratacaoId())) {
                    // Falso se outra instância já encerrou o item: sem alerta duplicado nem FALHOU sobre ENTREGUE.
                    return repositorio.falharSaida(item.id(), item.consultoriaId(), "CONTRATACAO_DIVERGENTE");
                }
            }
            if (jaUsado) {
                // Também quando o vínculo chegou antes pelo webhook: o aviso "teste já usado" do app só vem desta resposta.
                contas.marcarTesteJaUsado(item.consultoriaId(), contratacaoId);
            }
            repositorio.concluirSaida(item.id(), item.consultoriaId());
            return false;
        });
        if (Boolean.TRUE.equals(divergente)) {
            alertas.registrar("TESTE_REGISTRAR", "CONTRATACAO_DIVERGENTE", item.consultoriaId());
        } else {
            LOG.info("Teste grátis registrado na Central (consultoria {}, já usado: {}).", item.consultoriaId(), jaUsado);
        }
    }

    /** SLUG_EM_USO: o próximo sufixo, sempre a partir do slug original; passado do {@code -5}, falha terminal. */
    private void outroSlug(IntegracaoRepositorio.SaidaReservada item) {
        int proximo = item.slugN() + 1;
        if (proximo > ULTIMO_SLUG || item.slugBase() == null) {
            terminal(item, "SLUG_EM_USO");
            return;
        }
        ObjectNode corpo = (ObjectNode) json.readTree(item.corpo());
        corpo.put("slugInstancia", item.slugBase() + "-" + proximo);
        repositorio.trocarSlugDaSaida(item.id(), item.consultoriaId(), json.writeValueAsString(corpo), proximo);
    }

    private void repetir(IntegracaoRepositorio.SaidaReservada item, String codigo) {
        int feitas = item.tentativas() + 1;
        if (feitas >= MAXIMO_DE_TENTATIVAS) {
            terminal(item, "ENTREGA_ESGOTADA");
            return;
        }
        long espera = ESPERA_EM_SEGUNDOS[Math.min(feitas, ESPERA_EM_SEGUNDOS.length) - 1];
        repositorio.reagendarSaida(item.id(), item.consultoriaId(), codigo, espera);
        LOG.warn("Teste grátis não registrado na Central ({}); nova tentativa em {} s.", codigo, espera);
    }

    private void terminal(IntegracaoRepositorio.SaidaReservada item, String codigo) {
        String curto = codigo.length() > 60 ? codigo.substring(0, 60) : codigo;
        if (repositorio.falharSaida(item.id(), item.consultoriaId(), curto)) {
            alertas.registrar("TESTE_REGISTRAR", curto, item.consultoriaId());
        }
    }

    /** O {@code codigo} do erro da Central (maiúsculas, dígitos e sublinhado); qualquer outra coisa vira vazio: nada livre vai a log. */
    private String codigoDoErro(CentralClient.Resposta resposta) {
        try {
            String codigo = json.readTree(resposta.corpo()).path("codigo").asString("");
            return codigo.matches("[A-Z0-9_]{1,50}") ? codigo : "";
        } catch (RuntimeException e) {
            return "";
        }
    }
}
