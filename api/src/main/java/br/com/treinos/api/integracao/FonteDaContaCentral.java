package br.com.treinos.api.integracao;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.conta.AssinaturaDto.AssinaturaResposta;
import br.com.treinos.api.conta.AssinaturaDto.PedidoDeAssinatura;
import br.com.treinos.api.conta.AssinaturaDto.PlanoAssinavel;
import br.com.treinos.api.conta.ContaNaoEncontradaException;
import br.com.treinos.api.conta.DadosCobrancaDto.DadosCobrancaEnvio;
import br.com.treinos.api.conta.FonteDaConta;
import br.com.treinos.api.conta.MinhaContaDto;
import br.com.treinos.api.conta.PagamentoIndisponivelException;
import br.com.treinos.api.conta.PagamentoTransparenteDto.GerarPixAsaasRequest;
import br.com.treinos.api.conta.PagamentoTransparenteDto.PixAsaasResposta;
import br.com.treinos.api.conta.PagamentoTransparenteDto.SituacaoCobrancaResposta;
import br.com.treinos.api.conta.SituacaoComercial;
import br.com.treinos.api.web.NaoEncontradoException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.json.JsonMapper;

import java.io.IOException;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Minha conta com os dados reais da Central (contrato 6.3): {@code GET /integracao/v1/produtos/{produto}/instancias/
 * {idExterno}/minha-conta}, assinado, corpo vazio. {@code idExterno} é o id da consultoria (o {@code tenantId} que o
 * provisionamento devolveu). 404 = conta inexistente; qualquer outra falha (rede, 5xx, 401/403, corpo ilegível) vira
 * {@code 502 CENTRAL_INDISPONIVEL}. Sem a integração ativa a fonte é a local ({@code FonteDaContaLocal}).
 */
@Component
@ConditionalOnProperty(name = "treinos.integracao.ativa", havingValue = "true")
public class FonteDaContaCentral implements FonteDaConta {

    private static final Logger LOG = LoggerFactory.getLogger(FonteDaContaCentral.class);

    private static final Duration INTERVALO_DA_SINCRONIZACAO = Duration.ofMinutes(1);

    /** Última sincronização disparada pela Minha conta, por consultoria. */
    private final Map<UUID, Instant> ultimasSincronizacoes = new ConcurrentHashMap<>();
    private final CentralClient central;
    private final IntegracaoProperties propriedades;
    private final JsonMapper json;
    private final AcessoPorDireitos acesso;
    private final SincronizacaoDireitosService sincronizacao;

    public FonteDaContaCentral(CentralClient central, IntegracaoProperties propriedades, JsonMapper json,
                               AcessoPorDireitos acesso, SincronizacaoDireitosService sincronizacao) {
        this.central = central;
        this.propriedades = propriedades;
        this.json = json;
        this.acesso = acesso;
        this.sincronizacao = sincronizacao;
    }

    @Override
    public Optional<MinhaContaDto> minhaConta(UUID consultoriaId) {
        String caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/instancias/" + consultoriaId + "/minha-conta";
        CentralClient.Resposta resposta;
        try {
            resposta = central.get(caminho);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw IntegracaoException.centralIndisponivel();
        } catch (IOException e) {
            LOG.warn("Minha conta: a central não respondeu ({}).", e.getClass().getSimpleName());
            throw IntegracaoException.centralIndisponivel();
        }
        if (resposta.status() == 404) {
            return Optional.empty();
        }
        if (!resposta.sucesso()) {
            LOG.warn("Minha conta: a central respondeu {}.", resposta.status());
            throw IntegracaoException.centralIndisponivel();
        }
        MinhaContaDto conta;
        try {
            conta = json.readValue(resposta.corpo(), MinhaContaDto.class);
        } catch (JacksonException e) {
            LOG.warn("Minha conta: resposta da central ilegível.");
            throw IntegracaoException.centralIndisponivel();
        }
        liberarSeJaPagou(consultoriaId, conta);
        return Optional.of(conta);
    }

    /**
     * A Central já a tem como ativa e aqui segue bloqueada (pagou e o webhook falhou): sincroniza agora, sem esperar a rodada de
     * 8 h. O app recarrega a Minha conta depois do pagamento. A sincronização lê o produto inteiro na Central, por isso sai no
     * máximo uma vez por minuto por consultoria. Ela nunca lança.
     */
    private void liberarSeJaPagou(UUID consultoriaId, MinhaContaDto conta) {
        if (conta.contratacao() != null && conta.contratacao().situacaoComercial() == SituacaoComercial.ATIVA
                && !acesso.decidir(consultoriaId).liberado() && podeSincronizar(consultoriaId)) {
            sincronizacao.executar();
        }
    }

    private boolean podeSincronizar(UUID consultoriaId) {
        Instant agora = Instant.now();
        Instant anterior = ultimasSincronizacoes.get(consultoriaId);
        if (anterior == null) {
            return ultimasSincronizacoes.putIfAbsent(consultoriaId, agora) == null;
        }
        // `replace` só deixa passar um dos pedidos simultâneos.
        return !agora.isBefore(anterior.plus(INTERVALO_DA_SINCRONIZACAO))
                && ultimasSincronizacoes.replace(consultoriaId, anterior, agora);
    }

    /**
     * Contrato 6.4: a Central cria (ou reaproveita) o checkout do Mercado Pago da cobrança. A resposta só é aceita se a
     * URL for {@code https} do próprio Mercado Pago: o app abre esse endereço fora dele, e nada de outro domínio passa.
     */
    @Override
    public String linkDePagamento(UUID consultoriaId, UUID cobrancaId) {
        String caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/instancias/" + consultoriaId + "/cobrancas/"
                + cobrancaId + "/link-de-pagamento";
        CentralClient.Resposta resposta;
        try {
            resposta = central.post(caminho);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw IntegracaoException.centralIndisponivel();
        } catch (IOException e) {
            LOG.warn("Link de pagamento: a central não respondeu ({}).", e.getClass().getSimpleName());
            throw IntegracaoException.centralIndisponivel();
        }
        switch (resposta.status()) {
            case 404 -> throw new NaoEncontradoException("Cobrança não encontrada.");
            case 409 -> throw new ConflictException("Esta cobrança não está em aberto.", "COBRANCA_NAO_ABERTA");
            case 503 -> throw new PagamentoIndisponivelException();
            default -> {
                if (!resposta.sucesso()) {
                    LOG.warn("Link de pagamento: a central respondeu {}.", resposta.status());
                    throw IntegracaoException.centralIndisponivel();
                }
            }
        }
        String url;
        try {
            url = json.readTree(resposta.corpo()).path("url").asString("");
        } catch (JacksonException e) {
            LOG.warn("Link de pagamento: resposta da central ilegível.");
            throw IntegracaoException.centralIndisponivel();
        }
        if (!urlDeCheckout(url)) {
            LOG.warn("Link de pagamento: a central devolveu um endereço fora dos checkouts conhecidos.");
            throw IntegracaoException.centralIndisponivel();
        }
        return url;
    }

    @Override
    public PixAsaasResposta gerarPixAsaas(UUID consultoriaId, UUID cobrancaId, GerarPixAsaasRequest request) {
        String caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/instancias/" + consultoriaId
                + "/cobrancas/" + cobrancaId + "/asaas/pix";
        byte[] corpo = json.writeValueAsBytes(request == null ? new GerarPixAsaasRequest(null) : request);
        CentralClient.Resposta resposta = enviarPostJson("Pix Asaas", caminho, corpo);
        validarStatusPagamento("Pix Asaas", resposta, "Não foi possível gerar o Pix para esta cobrança.");
        return desserializar("Pix Asaas", resposta.corpo(), PixAsaasResposta.class);
    }

    @Override
    public SituacaoCobrancaResposta consultarSituacaoCobranca(UUID consultoriaId, UUID cobrancaId) {
        String caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/instancias/" + consultoriaId
                + "/cobrancas/" + cobrancaId + "/situacao";
        CentralClient.Resposta resposta;
        try {
            resposta = central.get(caminho);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw IntegracaoException.centralIndisponivel();
        } catch (IOException e) {
            LOG.warn("Situação da cobrança: a central não respondeu ({}).", e.getClass().getSimpleName());
            throw IntegracaoException.centralIndisponivel();
        }
        switch (resposta.status()) {
            case 404 -> throw new NaoEncontradoException("Cobrança não encontrada.");
            case 503 -> throw new PagamentoIndisponivelException();
            default -> {
                if (!resposta.sucesso()) {
                    LOG.warn("Situação da cobrança: a central respondeu {}.", resposta.status());
                    throw IntegracaoException.centralIndisponivel();
                }
            }
        }
        return desserializar("Situação da cobrança", resposta.corpo(), SituacaoCobrancaResposta.class);
    }

    /** Contrato 6.7: só o produto da chave; a lista vem como está (preço nunca no código do app). */
    @Override
    public List<PlanoAssinavel> planos() {
        String caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/planos";
        CentralClient.Resposta resposta;
        try {
            resposta = central.get(caminho);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw IntegracaoException.centralIndisponivel();
        } catch (IOException e) {
            LOG.warn("Planos: a central não respondeu ({}).", e.getClass().getSimpleName());
            throw IntegracaoException.centralIndisponivel();
        }
        if (!resposta.sucesso()) {
            LOG.warn("Planos: a central respondeu {}.", resposta.status());
            throw IntegracaoException.centralIndisponivel();
        }
        return List.of(desserializar("Planos", resposta.corpo(), PlanoAssinavel[].class));
    }

    /**
     * Contrato 6.7: assinatura da própria instância, com a {@code Idempotency-Key} do cliente sem alteração (201 nova, 200
     * repetida, mesma resposta). Os erros de regra voltam com o mesmo status e código e uma mensagem fixa daqui: a da Central
     * não é repassada, e nenhum log leva o corpo (o documento).
     */
    @Override
    public AssinaturaResposta assinar(UUID consultoriaId, String idempotencyKey, PedidoDeAssinatura pedido) {
        String caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/instancias/" + consultoriaId + "/assinatura";
        CentralClient.Resposta resposta;
        try {
            resposta = central.postJson(caminho, json.writeValueAsBytes(pedido), idempotencyKey);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw IntegracaoException.centralIndisponivel();
        } catch (IOException e) {
            LOG.warn("Assinatura: a central não respondeu ({}).", e.getClass().getSimpleName());
            throw IntegracaoException.centralIndisponivel();
        }
        if (resposta.sucesso()) {
            return desserializar("Assinatura", resposta.corpo(), AssinaturaResposta.class);
        }
        String codigo = codigoDoErro(resposta.corpo());
        String mensagem = MENSAGENS_DA_ASSINATURA.get(codigo);
        if (mensagem != null && (resposta.status() == 409 || resposta.status() == 422)) {
            throw new IntegracaoException(HttpStatus.valueOf(resposta.status()), mensagem, codigo);
        }
        switch (resposta.status()) {
            case 400 -> throw new BadRequestException("Dados inválidos para a assinatura.", "DADOS_INVALIDOS");
            case 404 -> throw new ContaNaoEncontradaException();
            case 503 -> throw new PagamentoIndisponivelException();
            default -> {
                LOG.warn("Assinatura: a central respondeu {} ({}).", resposta.status(), codigo.isEmpty() ? "sem código" : codigo);
                throw IntegracaoException.centralIndisponivel();
            }
        }
    }

    /**
     * Atualiza os dados de cobrança/contato da instância na Central ({@code PUT /integracao/v1/produtos/{produto}/instancias/{idExterno}/dados-cobranca}).
     * Erros de regra ({@code 409 DOCUMENTO_EM_USO}, {@code 400}/{@code 422}) voltam com mensagem amigável fixa e sem repetir o valor em log nem resposta.
     */
    @Override
    public void atualizarDadosCobranca(UUID consultoriaId, DadosCobrancaEnvio dados) {
        String caminho = "/integracao/v1/produtos/" + propriedades.produto() + "/instancias/" + consultoriaId + "/dados-cobranca";
        CentralClient.Resposta resposta;
        try {
            resposta = central.putJson(caminho, json.writeValueAsBytes(dados));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw IntegracaoException.centralIndisponivel();
        } catch (IOException e) {
            LOG.warn("Dados de cobrança: a central não respondeu ({}).", e.getClass().getSimpleName());
            throw IntegracaoException.centralIndisponivel();
        }
        if (resposta.sucesso()) {
            return;
        }
        String codigo = codigoDoErro(resposta.corpo());
        switch (resposta.status()) {
            case 409 -> {
                if ("DOCUMENTO_EM_USO".equals(codigo)) {
                    throw new ConflictException("Este CPF ou CNPJ já está vinculado a outra conta.", "DOCUMENTO_EM_USO");
                }
                throw new ConflictException(mensagemErro(resposta.corpo(), "Não foi possível salvar os dados de cobrança."),
                        codigo.isEmpty() ? "CONFLITO" : codigo);
            }
            case 400 -> throw new BadRequestException(mensagemErro(resposta.corpo(), "Confira os dados informados."),
                    codigo.isEmpty() ? "DADOS_INVALIDOS" : codigo);
            case 422 -> throw new IntegracaoException(HttpStatus.UNPROCESSABLE_ENTITY,
                    mensagemErro(resposta.corpo(), "Confira os dados informados."),
                    codigo.isEmpty() ? "DADOS_INVALIDOS" : codigo);
            case 404 -> throw new ContaNaoEncontradaException();
            default -> {
                LOG.warn("Dados de cobrança: a central respondeu {} ({}).", resposta.status(), codigo.isEmpty() ? "sem código" : codigo);
                throw IntegracaoException.centralIndisponivel();
            }
        }
    }

    /** Erros de regra da assinatura (contrato 6.7), com o texto para quem assina; nenhum repete o documento. */
    static final Map<String, String> MENSAGENS_DA_ASSINATURA = Map.ofEntries(
            Map.entry("PLANO_NAO_ASSINAVEL", "Este plano não está disponível para assinatura."),
            Map.entry("ANUAL_INDISPONIVEL", "A assinatura anual ainda não está disponível pelo app. Escolha a mensal."),
            Map.entry("PERIODICIDADE_INDISPONIVEL", "Escolha a assinatura mensal."),
            Map.entry("DOCUMENTO_OBRIGATORIO", "Informe o CPF ou CNPJ."),
            Map.entry("DOCUMENTO_INVALIDO", "CPF ou CNPJ inválido. Confira os números."),
            Map.entry("DOCUMENTO_DIVERGENTE", "O CPF ou CNPJ é diferente do que está no seu cadastro. Fale com o suporte."),
            Map.entry("DOCUMENTO_EM_USO", "Este CPF ou CNPJ já está em outra conta. Fale com o suporte."),
            Map.entry("IDEMPOTENCY_KEY_CONFLITO", "Este pedido já foi enviado com outros dados. Recarregue e tente de novo."),
            Map.entry("ASSINATURA_PENDENTE", "Você já tem uma assinatura aguardando pagamento."),
            Map.entry("CONTRATACAO_NAO_EM_TESTE", "Sua conta não está em período de teste. Para trocar de plano, fale com o suporte."),
            Map.entry("TROCA_IMEDIATA_PENDENTE", "Há uma troca de plano aguardando pagamento."),
            Map.entry("PERIODO_JA_COBRADO", "Este período já foi cobrado. Para assinar, fale com o suporte."));

    private String codigoDoErro(byte[] corpo) {
        if (corpo == null || corpo.length == 0) {
            return "";
        }
        try {
            return json.readTree(corpo).path("codigo").asString("");
        } catch (JacksonException e) {
            return "";
        }
    }

    private CentralClient.Resposta enviarPostJson(String operacao, String caminho, byte[] corpo) {
        try {
            return central.postJson(caminho, corpo);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw IntegracaoException.centralIndisponivel();
        } catch (IOException e) {
            LOG.warn("{}: a central não respondeu ({}).", operacao, e.getClass().getSimpleName());
            throw IntegracaoException.centralIndisponivel();
        }
    }

    private void validarStatusPagamento(String operacao, CentralClient.Resposta resposta, String mensagem422) {
        switch (resposta.status()) {
            case 400 -> throw new BadRequestException(mensagemErro(resposta.corpo(), "Dados inválidos para o pagamento."));
            case 404 -> throw new NaoEncontradoException("Cobrança não encontrada.");
            case 409 -> throw new ConflictException("Esta cobrança não está em aberto.", "COBRANCA_NAO_ABERTA");
            case 422 -> throw new IntegracaoException(HttpStatus.UNPROCESSABLE_ENTITY,
                    mensagemErro(resposta.corpo(), mensagem422), "PAGAMENTO_RECUSADO");
            case 503 -> throw new PagamentoIndisponivelException();
            default -> {
                if (!resposta.sucesso()) {
                    LOG.warn("{}: a central respondeu {}.", operacao, resposta.status());
                    throw IntegracaoException.centralIndisponivel();
                }
            }
        }
    }

    private <T> T desserializar(String operacao, byte[] corpo, Class<T> tipo) {
        try {
            return json.readValue(corpo, tipo);
        } catch (JacksonException e) {
            LOG.warn("{}: resposta da central ilegível.", operacao);
            throw IntegracaoException.centralIndisponivel();
        }
    }

    private String mensagemErro(byte[] corpo, String padrao) {
        if (corpo == null || corpo.length == 0) {
            return padrao;
        }
        try {
            String msg = json.readTree(corpo).path("message").asString("");
            return msg.isBlank() ? padrao : msg;
        } catch (JacksonException e) {
            return padrao;
        }
    }

    /**
     * Hosts dos checkouts que a Central pode devolver (contrato 6.4: o provedor é escolhido pela Central, por
     * {@code CENTRAL_PAGAMENTO_PROVEDOR}). Lista fechada e comparação exata do host: os da InfinitePay são os mesmos que a
     * Central aceita do {@code /links} ({@code InfinitePayHttp.HOSTS_DO_LINK}). Antes de 28/10/2026 só o Mercado Pago passava,
     * e a troca de provedor na Central derrubaria o "Pagar" da Minha conta com {@code CENTRAL_INDISPONIVEL}.
     */
    static final Set<String> HOSTS_DE_CHECKOUT = Set.of("www.mercadopago.com.br", "www.mercadopago.com",
            "checkout.infinitepay.com.br", "checkout.infinitepay.io",
            "www.asaas.com", "sandbox.asaas.com");

    static boolean urlDeCheckout(String url) {
        try {
            URI uri = URI.create(url);
            return "https".equals(uri.getScheme()) && uri.getUserInfo() == null && uri.getPort() == -1
                    && HOSTS_DE_CHECKOUT.contains(uri.getHost());
        } catch (IllegalArgumentException e) {
            return false;
        }
    }

    @Override
    public boolean previa() {
        return false;
    }
}
