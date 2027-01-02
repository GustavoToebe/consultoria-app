package br.com.treinos.api.conversas;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.conversas.ConversasDtos.CadastroRequest;
import br.com.treinos.api.conversas.ConversasDtos.ConexaoRequest;
import br.com.treinos.api.conversas.ConversasDtos.ConexaoResponse;
import br.com.treinos.api.conversas.ConversasDtos.InicioDoCadastro;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.conversas.ConversasDtos.Situacao;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.ValidacaoException;
import br.com.treinos.api.whatsapp.MetaCliente;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Consumer;
import java.util.regex.Pattern;

/**
 * A conexão do WhatsApp das conversas. Quem chama já passou por {@link ExigeConversas}, por {@code WHATSAPP_ALTERAR} e pela
 * conferência de Administrador. A Meta é consultada fora de transação; o token só entra.
 */
@Service
public class ConexaoDeConversasService {

    private static final Pattern IDENTIFICADOR = Pattern.compile("^[0-9]{5,40}$");
    private static final Pattern TOKEN = Pattern.compile("^[\\x21-\\x7E]{20,1024}$");
    private static final Duration VALIDADE_DO_CADASTRO = Duration.ofMinutes(30);

    private final ConexaoDeConversasRepository conexoes;
    private final ConversaRepository conversas;
    private final ConversasProperties propriedades;
    private final MetaCliente meta;
    private final Auditoria auditoria;
    private final TransactionTemplate transacao;
    private final CifraDasConversas cifra;
    private final ApplicationEventPublisher eventos;
    private final CadastroNaMetaRepository cadastros;

    ConexaoDeConversasService(ConexaoDeConversasRepository conexoes, ConversaRepository conversas,
                              ConversasProperties propriedades, MetaCliente meta,
                              Auditoria auditoria, PlatformTransactionManager transacoes, CifraDasConversas cifra,
                              ApplicationEventPublisher eventos, CadastroNaMetaRepository cadastros) {
        this.cadastros = cadastros;
        this.eventos = eventos;
        this.conexoes = conexoes;
        this.conversas = conversas;
        this.propriedades = propriedades;
        this.meta = meta;
        this.auditoria = auditoria;
        this.transacao = new TransactionTemplate(transacoes);
        this.cifra = cifra;
    }

    @Transactional(readOnly = true)
    public ConexaoResponse obter() {
        return resposta(conexoes.findFirstBy());
    }

    /** Conecta (ou troca) com token colado à mão: só grava o que a Meta confirmar. Quem conecta vira o dono. */
    public ConexaoResponse conectarComToken(UUID usuarioId, ConexaoRequest r) {
        if (!propriedades.tokenManual()) {
            throw ConversasException.conexaoManualDesligada();
        }
        String numero = identificador(r.phoneNumberId(), "phoneNumberId", "o número (Phone Number ID)");
        String conta = identificador(r.wabaId(), "wabaId", "a conta (WhatsApp Business Account ID)");
        String token = r.accessToken().trim();
        if (!TOKEN.matcher(token).matches()) {
            throw invalido("accessToken", "O token de acesso precisa ter de 20 a 1024 caracteres, sem espaços.");
        }
        conferirVersao(conexoes.findFirstBy(), r.versao());
        String exibicao = meta.confirmarNumeroEAssinar(token, conta, numero).orElseThrow(ConversasException::recusada);
        return gravar(usuarioId, numero, conta, token, exibicao, false, existente -> conferirVersao(existente, r.versao()));
    }

    /** O começo do cadastro pela Meta: o {@code state} volta no fim e só vale uma vez, para quem o pediu. */
    @Transactional
    public InicioDoCadastro iniciarCadastro(UUID usuarioId) {
        exigirCadastro();
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        cadastros.apagarVencidos(TenantContext.get(), agora);
        String state = OpaqueTokenGenerator.gerar();
        cadastros.save(new CadastroNaMeta(OpaqueTokenGenerator.hash(state), usuarioId, agora, agora.plus(VALIDADE_DO_CADASTRO)));
        return new InicioDoCadastro(state, propriedades.appId(), propriedades.configId());
    }

    /** O fim do cadastro: o servidor troca o código pelo token da empresa, que nunca volta. Quem conclui vira o dono. */
    public ConexaoResponse concluirCadastro(UUID usuarioId, CadastroRequest r) {
        exigirCadastro();
        String conta = identificador(r.wabaId(), "wabaId", "a conta (WhatsApp Business Account ID)");
        String informado = r.phoneNumberId() == null || r.phoneNumberId().isBlank() ? null
                : identificador(r.phoneNumberId(), "phoneNumberId", "o número (Phone Number ID)");
        // Consome antes de falar com a Meta: o mesmo state não serve duas vezes.
        Integer usados = transacao.execute(s -> cadastros.usar(TenantContext.get(), usuarioId,
                OpaqueTokenGenerator.hash(r.state()), Instant.now()));
        if (usados == null || usados != 1) {
            throw ConversasException.cadastroExpirado();
        }
        String token;
        String numero = informado;
        try {
            token = meta.trocarCodigo(propriedades.appId(), r.codigo());
            if (numero == null) {
                // A coexistência pode não dizer o número: só serve se a conta tiver um só.
                List<String> numeros = meta.numerosDaConta(token, conta);
                if (numeros.size() != 1 || !IDENTIFICADOR.matcher(numeros.getFirst()).matches()) {
                    throw ConversasException.cadastroRecusado();
                }
                numero = numeros.getFirst();
            }
        } catch (MetaCliente.FalhaNaMeta e) {
            throw ConversasException.cadastroRecusado();
        }
        if (!TOKEN.matcher(token).matches()) {
            throw ConversasException.cadastroRecusado();
        }
        String exibicao = meta.confirmarNumeroEAssinar(token, conta, numero).orElseThrow(ConversasException::cadastroRecusado);
        return gravar(usuarioId, numero, conta, token, exibicao, true, existente -> { });
    }

    private void exigirCadastro() {
        if (!propriedades.cadastroDisponivel()) {
            throw ConversasException.cadastroIndisponivel();
        }
    }

    private ConexaoResponse gravar(UUID usuarioId, String numero, String conta, String token, String exibicao,
                                   boolean coexistencia, Consumer<Optional<ConexaoDeConversas>> conferir) {
        String cifrado = cifra.cifrar(TenantContext.get(), token);
        Instant agora = Instant.now().truncatedTo(ChronoUnit.MICROS);
        try {
            return transacao.execute(s -> {
                Optional<ConexaoDeConversas> existente = conexoes.findFirstBy();
                conferir.accept(existente);
                ConexaoDeConversas c = existente.orElseGet(() -> ConexaoDeConversas.nova(agora));
                c.conectar(usuarioId, numero, conta, exibicao.isBlank() || exibicao.length() > 40 ? null : exibicao, cifrado, agora);
                c = conexoes.saveAndFlush(c);
                auditoria.registrarEvento("WHATSAPP_CONVERSAS_CONECTADO", "WHATSAPP_CONVERSAS", c.getId(),
                        "Conectou o WhatsApp das conversas.");
                // D13: sem isto, a conversa sem cadastro de um dono desativado não seria vista por ninguém.
                if (conversas.passarDeDonoDesativado(TenantContext.get(), numero, usuarioId) > 0) {
                    auditoria.registrarEvento("WHATSAPP_CONVERSAS_DONO_ALTERADO", "WHATSAPP_CONVERSAS", c.getId(),
                            "Passou as conversas do administrador desativado a quem reconectou o número.");
                }
                eventos.publishEvent(new ConversasConectadas(TenantContext.get(), numero, coexistencia));
                return resposta(Optional.of(c));
            });
        } catch (DataIntegrityViolationException e) {
            String causa = String.valueOf(e.getMostSpecificCause().getMessage());
            if (causa.contains("ux_whatsapp_conversas_conexao_numero")) {
                throw ConversasException.numeroEmUso();
            }
            if (causa.contains("ux_whatsapp_conversas_conexao_consultoria")) {
                throw conflito();
            }
            throw e;
        }
    }

    /** Apaga o token e para de receber; as conversas ficam. Sem conexão com token, não faz nada. */
    @Transactional
    public void desconectar(Long versao) {
        conexoes.findFirstBy().filter(ConexaoDeConversas::temToken).ifPresent(c -> {
            if (versao != null && !versao.equals(c.getVersao())) {
                throw conflito();
            }
            c.desconectar("PELO_APP", Instant.now());
            conexoes.flush();
            auditoria.registrarEvento("WHATSAPP_CONVERSAS_REMOVIDO", "WHATSAPP_CONVERSAS", c.getId(),
                    "Desconectou o WhatsApp das conversas.");
        });
    }

    /**
     * Membro desativado: se era o dono do número (é o WhatsApp pessoal dele), o token é apagado na mesma transação. As conversas
     * ficam; as sem cadastro só passam a outro quando um Administrador reconecta o mesmo número. Vale com a chave desligada.
     */
    @Transactional
    public void desconectarDoDono(UUID usuarioId) {
        conexoes.findFirstBy().filter(ConexaoDeConversas::temToken).filter(c -> c.getUsuarioId().equals(usuarioId)).ifPresent(c -> {
            c.desconectar("DONO_DESATIVADO", Instant.now());
            conexoes.flush();
            auditoria.registrarEvento("WHATSAPP_CONVERSAS_REMOVIDO", "WHATSAPP_CONVERSAS", c.getId(),
                    "Desconectou o WhatsApp das conversas.");
        });
    }

    private ConexaoResponse resposta(Optional<ConexaoDeConversas> conexao) {
        return conexao.map(c -> new ConexaoResponse(c.getSituacao(), c.getMotivo(), c.getNumeroExibicao(), c.getConectadaEm(),
                        c.getDesconectadaEm(), c.getVersao(), propriedades.tokenManual(), propriedades.cadastroDisponivel()))
                .orElseGet(() -> new ConexaoResponse(Situacao.NAO_CONECTADA, null, null, null, null, null,
                        propriedades.tokenManual(), propriedades.cadastroDisponivel()));
    }

    /** Sem conexão, {@code versao} preenchida é 409; com conexão, ela é obrigatória e conferida. */
    private static void conferirVersao(Optional<ConexaoDeConversas> existente, Long versao) {
        Long atual = existente.map(ConexaoDeConversas::getVersao).orElse(null);
        if (!java.util.Objects.equals(atual, versao)) {
            throw conflito();
        }
    }

    private static String identificador(String texto, String campo, String descricao) {
        String valor = texto.trim();
        if (!IDENTIFICADOR.matcher(valor).matches()) {
            throw invalido(campo, "Informe " + descricao + ": só números, de 5 a 40 dígitos.");
        }
        return valor;
    }

    private static ConflictException conflito() {
        return new ConflictException("Outra pessoa ou aba alterou a conexão. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira os dados do WhatsApp.", "WHATSAPP_INVALIDO",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
