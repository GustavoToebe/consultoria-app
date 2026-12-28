package br.com.treinos.api.integracao;

import br.com.plataforma.comum.web.ConflictException;
import br.com.plataforma.comum.web.ResourceNotFoundException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.conta.ContaLocalRepositorio;
import br.com.treinos.api.conta.DireitosLocais;
import br.com.treinos.api.conta.RecursosDoApp;
import br.com.treinos.api.termos.Termos;
import br.com.treinos.api.web.Fuso;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.time.LocalDate;
import java.time.temporal.ChronoUnit;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Teste grátis de 7 dias do cadastro de treinador (contrato 6.8 da Central; plano {@code docs/planos/assinatura-e-teste-encerrado-app.md}).
 * Na mesma transação que cria a consultoria grava (1) os direitos locais de teste, versão 0, sem contratação (V156), e (2) o
 * pedido {@code TESTE_REGISTRAR} na saída durável; o {@link EntregadorDeTesteGratis} o envia depois e adota o {@code contratacaoId}.
 * O teste local vale mesmo com a Central fora do ar: vence sozinho no dia 8 ({@link AcessoPorDireitos}).
 *
 * <p>Só age com a integração ligada ({@code treinos.integracao.ativa}): sem Central ninguém adotaria a linha nem venderia o plano, e
 * o corte do teste trancaria o administrador sem saída. Com ela desligada o cadastro é o de antes (sem linha, sem limite).</p>
 */
@Service
public class TesteGratisNoCadastro {

    public static final String TIPO = "TESTE_REGISTRAR";
    static final String PLANO_CODIGO = "TESTE";
    static final String PLANO_NOME = "Teste de 7 dias";
    /** Os mesmos limites do plano TESTE no catálogo da Central: nada muda para o administrador quando a versão 1 chegar. */
    static final long LIMITE_DE_ALUNOS = 10;
    static final long LIMITE_DA_EQUIPE = 10;
    /** O dia do cadastro mais 6: o último dia do teste, inclusive (o acesso fecha no dia 8). */
    static final int DIAS_ATE_O_ULTIMO_DIA = 6;

    private final IntegracaoProperties propriedades;
    private final ContaLocalRepositorio contas;
    private final IntegracaoRepositorio repositorio;
    private final JsonMapper json;
    private final Auditoria auditoria;

    public TesteGratisNoCadastro(IntegracaoProperties propriedades, ContaLocalRepositorio contas, IntegracaoRepositorio repositorio,
                                 JsonMapper json, Auditoria auditoria) {
        this.propriedades = propriedades;
        this.contas = contas;
        this.repositorio = repositorio;
        this.json = json;
        this.auditoria = auditoria;
    }

    /**
     * Os campos opcionais do 6.8 estendido, já validados e normalizados no pedido de cadastro: WhatsApp formatado como o telefone do
     * contato, {@code tipoPessoa} {@code PF}|{@code PJ}, documento só com letras e dígitos, {@code nomeCobranca} (razão social ou o
     * nome), CEP {@code 85800-000} e UF em maiúsculas; {@code complemento} pode ser nulo. Dado pessoal: {@code toString} sem nada.
     */
    public record DadosDeCobranca(String whatsapp, String tipoPessoa, String documento, String nomeCobranca, String cep,
                                  String logradouro, String numero, String complemento, String bairro, String cidade, String uf) {
        @Override
        public String toString() {
            return "DadosDeCobranca[***]";
        }
    }

    /**
     * Dentro da transação do cadastro (a consultoria já foi gravada). {@code adminNome}, {@code adminEmail} e {@code cobranca} vão
     * só para o corpo guardado em {@code central_saida}, que o entregador apaga ao terminar; nada disso vai a log. {@code cobranca}
     * nula (pedido gravado antes deles existirem) manda o corpo sem os opcionais, que a Central aceita.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void registrar(UUID consultoriaId, String adminNome, String adminEmail, Instant cadastro, DadosDeCobranca cobranca) {
        if (!propriedades.ativa()) {
            return;
        }
        Instant cadastradoEm = cadastro.truncatedTo(ChronoUnit.SECONDS);
        var consultoria = repositorio.consultoria(consultoriaId).orElseThrow();
        LocalDate ultimoDia = LocalDate.ofInstant(cadastradoEm, Fuso.BRASILIA).plusDays(DIAS_ATE_O_ULTIMO_DIA);
        contas.gravarDireitos(new DireitosLocais(consultoriaId, null, 0, "TRIAL", true, null, ultimoDia, PLANO_CODIGO, PLANO_NOME,
                Map.of(RecursosDoApp.LIMITE_ALUNOS_ATIVOS, LIMITE_DE_ALUNOS, RecursosDoApp.LIMITE_MEMBROS_EQUIPE, LIMITE_DA_EQUIPE),
                RecursosDoApp.FUNCIONALIDADES, cadastradoEm));
        // A conta só nasce com o aceite marcado na confirmação: o instante do cadastro é o do aceite.
        repositorio.inserirSaida(consultoriaId, TIPO, corpo(consultoriaId, consultoria, adminNome, adminEmail, cadastradoEm,
                new IntegracaoRepositorio.Aceite(Termos.VERSAO, cadastradoEm),
                cobranca == null ? null : cobranca.whatsapp(), cobranca), consultoria.slug());
    }

    /**
     * Devolve à fila o pedido {@code FALHOU} (rota da Central, operador). O corpo foi apagado na falha, então é remontado com o que
     * a consultoria ainda tem: dos opcionais só o WhatsApp (o telefone do fundador); documento e endereço só existiam no corpo e
     * o app volta a mandar na assinatura.
     * Os direitos locais não mudam: o teste não recomeça. A mesma {@code Idempotency-Key}; se a Central já tinha gravado o primeiro
     * pedido, o corpo diferente vira {@code IDEMPOTENCY_KEY_CONFLITO} e o item volta a {@code FALHOU}.
     */
    @Transactional
    public void reenviar(UUID consultoriaId) {
        if (!propriedades.ativa()) {
            throw IntegracaoException.naoConfigurada();
        }
        Instant criadoEm = repositorio.travarSaidaFalhada(consultoriaId, TIPO)
                .orElseThrow(() -> new ResourceNotFoundException("Não há registro de teste com falha para reenviar.",
                        "TESTE_SEM_FALHA"));
        if (contas.direitos(consultoriaId).map(DireitosLocais::contratacaoId).isPresent()) {
            throw new ConflictException("Esta consultoria já tem contratação na Central.", "TESTE_JA_VINCULADO");
        }
        var consultoria = repositorio.consultoria(consultoriaId).orElseThrow();
        var fundador = repositorio.fundador(consultoriaId).orElseThrow();
        Instant cadastradoEm = criadoEm.truncatedTo(ChronoUnit.SECONDS);
        // Vale o que foi aceito no cadastro (versão e instante de aceite_termo), não a versão vigente. A folga cobre o
        // criado_em do banco, que é o início da transação. Sem aceite do cadastro (conta anterior a ele): a vigente, no cadastro.
        var aceite = repositorio.aceiteDoFundador(consultoriaId, criadoEm.plus(1, ChronoUnit.MINUTES))
                .orElseGet(() -> new IntegracaoRepositorio.Aceite(Termos.VERSAO, cadastradoEm));
        repositorio.reabrirSaida(consultoriaId, TIPO, corpo(consultoriaId, consultoria, fundador.nome(), fundador.email(),
                cadastradoEm, aceite, fundador.telefone(), null), consultoria.slug());
        auditoria.registrarDoSistema(consultoriaId, "TESTE_GRATIS_REENVIADO", "CONSULTORIA", consultoriaId,
                "Central pediu o reenvio do registro do teste grátis.");
    }

    private String corpo(UUID consultoriaId, IntegracaoRepositorio.ConsultoriaResumo consultoria, String adminNome, String adminEmail,
                         Instant cadastradoEm, IntegracaoRepositorio.Aceite aceite, String whatsapp, DadosDeCobranca cobranca) {
        // O corpo do 6.8 e nada além dele. A ordem e os instantes ficam congelados aqui: a repetição sai idêntica.
        Map<String, Object> corpo = new LinkedHashMap<>();
        corpo.put("idExterno", consultoriaId.toString());
        corpo.put("adminNome", adminNome);
        corpo.put("adminEmail", adminEmail);
        corpo.put("nomeInstancia", consultoria.nome());
        corpo.put("slugInstancia", consultoria.slug());
        corpo.put("cadastradoEm", cadastradoEm.toString());
        corpo.put("termosVersao", aceite.versao());
        corpo.put("termosAceitosEm", aceite.em().toString());
        if (whatsapp != null) {
            corpo.put("whatsapp", whatsapp);
        }
        if (cobranca != null) {
            corpo.put("tipoPessoa", cobranca.tipoPessoa());
            corpo.put("documento", cobranca.documento());
            corpo.put("nomeCobranca", cobranca.nomeCobranca());
            corpo.put("cep", cobranca.cep());
            corpo.put("logradouro", cobranca.logradouro());
            corpo.put("numero", cobranca.numero());
            if (cobranca.complemento() != null) {
                corpo.put("complemento", cobranca.complemento());
            }
            corpo.put("bairro", cobranca.bairro());
            corpo.put("cidade", cobranca.cidade());
            corpo.put("uf", cobranca.uf());
        }
        return json.writeValueAsString(corpo);
    }
}
