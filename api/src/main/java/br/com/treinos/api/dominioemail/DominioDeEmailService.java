package br.com.treinos.api.dominioemail;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.dominioemail.DominioDeEmail.Situacao;
import br.com.treinos.api.dominioemail.ProvedorDeDominios.DominioNoProvedor;
import br.com.treinos.api.dominioemail.ProvedorDeDominios.Falha;
import br.com.treinos.api.dominioemail.ProvedorDeDominios.FalhaNoProvedor;
import br.com.treinos.api.dominioemail.ProvedorDeDominios.RegistroDns;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.MuitasRequisicoesException;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.time.Duration;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.function.Supplier;

/**
 * Cadastro e verificação do domínio. O provedor é chamado sempre fora de transação; se a gravação falhar depois de criar o
 * domínio lá, ele é apagado, para não sobrar pela metade. Nada do domínio vai à auditoria (resumo fixo).
 */
@Service
public class DominioDeEmailService {

    private static final Logger LOG = LoggerFactory.getLogger(DominioDeEmailService.class);
    /** A conta do provedor tem um limite de chamadas que o envio de e-mail divide: "Verificar" não se repete sem parar. */
    static final Duration INTERVALO_DA_VERIFICACAO = Duration.ofSeconds(10);
    private static final String ENTIDADE = "DOMINIO_DE_EMAIL";

    public record DominioRequest(String dominio, String endereco, Long versao) {
    }

    /** Sem domínio, só {@code configurado=false}. */
    public record DominioResponse(boolean configurado, String dominio, String endereco, String situacao,
                                  Instant verificacaoPedidaEm, List<RegistroDns> registros, Long versao) {
    }

    private final DominioDeEmailRepository dominios;
    private final DominioDeEmailRepositorio consultas;
    private final ProvedorDeDominios provedor;
    private final Auditoria auditoria;
    private final LimiteTentativas limite;
    private final TransactionTemplate transacao;
    private final Set<String> daPlataforma;
    private final JsonMapper json = new JsonMapper();

    DominioDeEmailService(DominioDeEmailRepository dominios, DominioDeEmailRepositorio consultas, ProvedorDeDominios provedor,
                          Auditoria auditoria, LimiteTentativas limite, PlatformTransactionManager transacoes,
                          @Value("${plataforma.auth.email.remetente:}") String remetente,
                          @Value("${treinos.app-url:}") String urlDoApp) {
        this.dominios = dominios;
        this.consultas = consultas;
        this.provedor = provedor;
        this.auditoria = auditoria;
        this.limite = limite;
        this.transacao = new TransactionTemplate(transacoes);
        this.daPlataforma = NomeDeDominio.daPlataforma(remetente, urlDoApp);
    }

    public DominioResponse obter() {
        return dominios.findFirstBy().map(this::resposta)
                .orElseGet(() -> new DominioResponse(false, null, null, null, null, List.of(), null));
    }

    /**
     * Sem domínio, cria no provedor e grava. Com domínio, só o endereço (antes do {@code @}) muda, com a versão lida; outro
     * domínio exige remover o atual antes.
     */
    public DominioResponse salvar(DominioRequest r) {
        String dominio = NomeDeDominio.normalizar(r.dominio());
        String endereco = NomeDeDominio.normalizar(r.endereco());
        if (!NomeDeDominio.valido(dominio)) {
            throw invalido("dominio", "Informe um domínio seu, como suamarca.com.br (sem http, sem @ e sem provedor de e-mail).");
        }
        if (NomeDeDominio.reservado(dominio, daPlataforma)) {
            throw invalido("dominio", "Este domínio é da plataforma. Use um domínio da sua consultoria.");
        }
        if (!NomeDeDominio.enderecoValido(endereco)) {
            throw invalido("endereco", "Use só a parte antes do @: letras sem acento, números, ponto, hífen ou sublinhado.");
        }
        var existente = dominios.findFirstBy();
        if (existente.isPresent()) {
            DominioDeEmail d = existente.get();
            if (r.versao() == null || !r.versao().equals(d.getVersao())) {
                throw conflito();
            }
            if (!d.getDominio().equals(dominio)) {
                throw new ConflictException("Remova o domínio atual antes de cadastrar outro.", "DOMINIO_JA_CONFIGURADO");
            }
            if (d.getEndereco().equals(endereco)) {
                return resposta(d);
            }
            return resposta(transacao.execute(s -> {
                d.trocarEndereco(endereco, agora());
                DominioDeEmail gravado = dominios.saveAndFlush(d);
                auditar("DOMINIO_DE_EMAIL_CONFIGURADO", gravado.getId(), "Configurou o domínio de e-mail próprio.");
                return gravado;
            }));
        }
        if (r.versao() != null) {
            throw conflito();
        }
        if (consultas.deOutraConsultoria(consultoriaAtual(), dominio)) {
            throw emUso();
        }
        limite.dominioDeEmail(consultoriaAtual());
        DominioNoProvedor criado = noProvedor(() -> provedor.criar(dominio));
        try {
            return resposta(transacao.execute(s -> {
                DominioDeEmail gravado = dominios.saveAndFlush(new DominioDeEmail(dominio, endereco, criado.id(),
                        criado.situacao(), json.writeValueAsString(criado.registros()), agora()));
                auditar("DOMINIO_DE_EMAIL_CONFIGURADO", gravado.getId(), "Configurou o domínio de e-mail próprio.");
                return gravado;
            }));
        } catch (RuntimeException e) {
            desfazerNoProvedor(criado.id());
            if (e instanceof DataIntegrityViolationException violacao) {
                String causa = String.valueOf(violacao.getMostSpecificCause().getMessage());
                throw causa.contains("ux_dominio_email_dominio") ? emUso() : conflito();
            }
            throw e;
        }
    }

    /** Manda o provedor conferir o DNS (se ainda não está verificado) e grava o que ele diz. */
    public DominioResponse verificar() {
        DominioDeEmail d = dominios.findFirstBy().orElseThrow(DominioDeEmailService::semDominio);
        Instant pedida = d.getVerificacaoPedidaEm();
        if (pedida != null && pedida.plus(INTERVALO_DA_VERIFICACAO).isAfter(Instant.now())) {
            throw new MuitasRequisicoesException(INTERVALO_DA_VERIFICACAO.toSeconds(),
                    "Aguarde alguns segundos antes de verificar de novo.", "VERIFICACAO_LIMITADA");
        }
        DominioNoProvedor remoto = noProvedor(() -> conferir(d.getResendId()));
        return resposta(transacao.execute(s -> {
            DominioDeEmail atual = dominios.findById(d.getId()).orElseThrow(DominioDeEmailService::semDominio);
            boolean acabouDeVerificar = atual.getSituacao() != Situacao.VERIFICADO && remoto.situacao() == Situacao.VERIFICADO;
            atual.conferido(remoto.situacao(), json.writeValueAsString(remoto.registros()), agora());
            DominioDeEmail gravado = dominios.saveAndFlush(atual);
            if (acabouDeVerificar) {
                auditar("DOMINIO_DE_EMAIL_VERIFICADO", gravado.getId(), "Verificou o domínio de e-mail próprio.");
            }
            return gravado;
        }));
    }

    /** Apaga no provedor e depois aqui; se o provedor não responder, nada muda. Sem domínio, não faz nada. */
    public void remover(Long versao) {
        dominios.findFirstBy().ifPresent(d -> {
            if (versao != null && !versao.equals(d.getVersao())) {
                throw conflito();
            }
            limite.dominioDeEmail(consultoriaAtual());
            noProvedor(() -> {
                provedor.apagar(d.getResendId());
                return null;
            });
            transacao.executeWithoutResult(s -> {
                dominios.deleteById(d.getId());
                auditar("DOMINIO_DE_EMAIL_REMOVIDO", d.getId(), "Removeu o domínio de e-mail próprio.");
            });
        });
    }

    private DominioNoProvedor conferir(String id) {
        try {
            DominioNoProvedor atual = provedor.obter(id);
            if (atual.situacao() == Situacao.VERIFICADO) {
                return atual;
            }
            provedor.verificar(id);
            return provedor.obter(id);
        } catch (FalhaNoProvedor e) {
            if (e.falha() != Falha.NAO_ENCONTRADO) {
                throw e;
            }
            // Sumiu do provedor: falhou, e o caminho é remover e cadastrar de novo.
            return new DominioNoProvedor(id, Situacao.FALHOU, List.of());
        }
    }

    private void auditar(String acao, UUID id, String resumo) {
        auditoria.registrarEvento(acao, ENTIDADE, id, resumo);
    }

    private void desfazerNoProvedor(String id) {
        try {
            provedor.apagar(id);
        } catch (FalhaNoProvedor e) {
            LOG.warn("Domínio criado no provedor e não gravado aqui; apague pelo painel do provedor ({}).", e.getMessage());
        }
    }

    private static <T> T noProvedor(Supplier<T> chamada) {
        try {
            return chamada.get();
        } catch (FalhaNoProvedor e) {
            LOG.warn("Provedor de domínios de e-mail: {} ({}).", e.falha(), e.getMessage());
            if (e.falha() == Falha.JA_REGISTRADO) {
                throw emUso();
            }
            if (e.falha() == Falha.RECUSADO) {
                throw invalido("dominio", "O provedor de e-mail não aceitou este domínio. Confira se foi digitado certo.");
            }
            throw DominioDeEmailException.provedorFora();
        }
    }

    private DominioResponse resposta(DominioDeEmail d) {
        return new DominioResponse(true, d.getDominio(), d.getEndereco(), d.getSituacao().name(), d.getVerificacaoPedidaEm(),
                json.readValue(d.getRegistros(), new TypeReference<List<RegistroDns>>() {
                }), d.getVersao());
    }

    private static Instant agora() {
        return Instant.now().truncatedTo(ChronoUnit.MICROS);
    }

    private static UUID consultoriaAtual() {
        UUID consultoria = TenantContext.get();
        if (consultoria == null) {
            throw new IllegalStateException("Sem consultoria na requisição.");
        }
        return consultoria;
    }

    private static NaoEncontradoException semDominio() {
        return new NaoEncontradoException("Domínio de e-mail não cadastrado.");
    }

    private static ConflictException emUso() {
        return new ConflictException("Este domínio já está em uso. Se ele é seu, fale com o suporte.", "DOMINIO_EM_USO");
    }

    private static ConflictException conflito() {
        return new ConflictException("Outra pessoa ou aba alterou o domínio. Recarregue para ver a versão atual.",
                "CONFLITO_EDICAO");
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return new ValidacaoException("Confira o domínio de e-mail.", "DOMINIO_INVALIDO",
                List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
