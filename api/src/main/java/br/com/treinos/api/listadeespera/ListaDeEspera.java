package br.com.treinos.api.listadeespera;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.web.Emails;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import tools.jackson.databind.JsonNode;

import java.util.LinkedHashMap;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Regras da lista de espera da landing: valida e normaliza o envio, grava (um registro por e-mail), avisa o dono do produto de
 * cadastro novo e manda à pessoa a confirmação com o link do grupo de avisos no WhatsApp ({@link ConfirmacaoDaListaDeEspera}),
 * os dois pelo e-mail do app. Nome, e-mail e WhatsApp nunca vão para log. Os dados ficam 12 meses desde a última
 * atualização (decisão de 04/12/2026); a limpeza diária apaga o resto.
 */
@Service
public class ListaDeEspera {

    /**
     * Versão do texto de consentimento da landing (o parágrafo ao lado do botão); mudou o texto, mude a versão. 05/12: além do aviso
     * da abertura do cadastro, mandamos por e-mail o link do grupo de avisos no WhatsApp.
     */
    static final String VERSAO_CONSENTIMENTO = "landing-2026-12-05";
    static final String PREFIXO_COMUNIDADE = "https://chat.whatsapp.com/";

    private static final Logger LOG = LoggerFactory.getLogger(ListaDeEspera.class);
    private static final Pattern EMAIL = Pattern.compile("^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$");
    private static final String[] UTMS = {"utm_source", "utm_medium", "utm_campaign", "utm_content"};

    private final ListaDeEsperaRepositorio repositorio;
    private final ObjectProvider<EnviadorDeEmail> emails;
    private final String avisoPara;
    private final LimiteTentativas limite;
    private final String comunidadeUrl;

    public ListaDeEspera(ListaDeEsperaRepositorio repositorio, ObjectProvider<EnviadorDeEmail> emails,
                         @Value("${treinos.lista-de-espera.aviso-para:}") String avisoPara, LimiteTentativas limite,
                         @Value("${treinos.lista-de-espera.comunidade-url:}") String comunidadeUrl) {
        this.repositorio = repositorio;
        this.emails = emails;
        this.limite = limite;
        this.avisoPara = avisoPara == null ? "" : avisoPara.strip();
        this.comunidadeUrl = comunidade(comunidadeUrl);
    }

    /**
     * Link do grupo de avisos conferido na subida: vazio vale (sem link); preenchido, só um convite https do WhatsApp, senão a API
     * não sobe. A mensagem diz a variável, nunca o valor.
     */
    static String comunidade(String bruto) {
        String url = bruto == null ? "" : bruto.strip();
        if (url.isEmpty()) {
            return "";
        }
        boolean valida = url.startsWith(PREFIXO_COMUNIDADE) && url.length() > PREFIXO_COMUNIDADE.length();
        if (valida) {
            try {
                java.net.URI.create(url);
            } catch (IllegalArgumentException e) {
                valida = false;
            }
        }
        if (!valida) {
            throw new IllegalStateException("TREINOS_LISTA_ESPERA_COMUNIDADE_URL (treinos.lista-de-espera.comunidade-url) precisa ser "
                    + "um link de convite que comece com " + PREFIXO_COMUNIDADE + " ou ficar vazia.");
        }
        return url;
    }

    /** Link do grupo de avisos no WhatsApp; vazio = não configurado. */
    public String comunidadeUrl() {
        return comunidadeUrl;
    }

    /** Envio já normalizado. Leva dado pessoal: {@code toString} não mostra nada. */
    public record Inscrito(String nome, String email, String whatsapp, int alunos, String utmSource, String utmMedium,
                           String utmCampaign, String utmContent, String referrer) {
        @Override
        public String toString() {
            return "Inscrito[***]";
        }
    }

    /** Ou o inscrito, ou os erros por campo (mensagens em português, sem repetir o valor). */
    public record Validacao(Inscrito inscrito, Map<String, String> erros) {
    }

    static Validacao validar(JsonNode corpo) {
        Map<String, String> erros = new LinkedHashMap<>();
        String nome = texto(corpo, "nome");
        if (nome == null || nome.length() < 2 || nome.length() > 80) {
            erros.put("nome", "Escreva o seu nome (de 2 a 80 letras).");
        }
        String whatsapp = whatsapp(texto(corpo, "whatsapp"));
        if (whatsapp == null) {
            erros.put("whatsapp", "Informe o WhatsApp com DDD.");
        }
        String email = Emails.normalizar(texto(corpo, "email"));
        if (email.length() > 254 || !EMAIL.matcher(email).matches()) {
            erros.put("email", "Confira o e-mail: falta algo como nome@exemplo.com.");
        }
        JsonNode alunos = corpo.path("alunos");
        if (!alunos.isIntegralNumber() || !alunos.canConvertToInt() || alunos.intValue() < 0 || alunos.intValue() > 5000) {
            erros.put("alunos", "Informe um número inteiro de 0 a 5000, mesmo que seja 0.");
        }
        if (!corpo.path("consentimento").isBoolean() || !corpo.path("consentimento").booleanValue()) {
            erros.put("consentimento", "É preciso concordar com o uso dos dados para entrar na lista.");
        }
        if (!erros.isEmpty()) {
            return new Validacao(null, erros);
        }
        JsonNode origem = corpo.path("origem");
        String[] utm = new String[UTMS.length];
        for (int i = 0; i < UTMS.length; i++) {
            utm[i] = limitado(texto(origem, UTMS[i]), 100);
        }
        return new Validacao(new Inscrito(nome, email, whatsapp, alunos.intValue(), utm[0], utm[1], utm[2], utm[3],
                limitado(texto(origem, "referrer"), 300)), Map.of());
    }

    /**
     * Só dígitos, com 55 na frente: aceita máscara, espaços e "+55"; 10 ou 11 dígitos são o número nacional (DDD + número) e 12
     * ou 13 começando com 55 já trazem o país. Qualquer outro formato é nulo.
     */
    static String whatsapp(String bruto) {
        if (bruto == null) {
            return null;
        }
        String digitos = bruto.replaceAll("\\D", "");
        if (bruto.strip().startsWith("+") && !digitos.startsWith("55")) {
            return null; // só Brasil (CHECK da coluna): o "+" de outro país não ganha o 55
        }
        if (digitos.length() == 10 || digitos.length() == 11) {
            digitos = "55" + digitos;
        }
        return digitos.matches("55[1-9][0-9]{9,10}") ? digitos : null;
    }

    /**
     * Grava (ou atualiza o mesmo e-mail, sem dizer que já existia) e, se é cadastro novo, manda o aviso interno e a confirmação à
     * pessoa, cada um com o seu teto diário e independentes entre si. Repetido não manda nada nem gasta teto.
     */
    public void gravar(Inscrito inscrito) {
        boolean novo = repositorio.gravar(inscrito, VERSAO_CONSENTIMENTO);
        EnviadorDeEmail envio = emails.getIfAvailable();
        if (!novo || envio == null) {
            return;
        }
        EnviadorDeEmail.Mensagem aviso = null;
        if (!avisoPara.isEmpty()) {
            if (limite.listaDeEsperaAvisoCabe()) {
                aviso = aviso(avisoPara, inscrito);
            } else {
                LOG.warn("Lista de espera: cadastro gravado, mas o teto diário de avisos por e-mail foi atingido.");
            }
        }
        EnviadorDeEmail.Mensagem confirmacao = null;
        if (limite.listaDeEsperaConfirmacaoCabe()) {
            confirmacao = ConfirmacaoDaListaDeEspera.mensagem(inscrito.email(), inscrito.nome(), comunidadeUrl);
        } else {
            LOG.warn("Lista de espera: cadastro gravado, mas o teto diário de confirmações por e-mail foi atingido.");
        }
        if (aviso == null && confirmacao == null) {
            return;
        }
        EnviadorDeEmail.Mensagem avisoFinal = aviso;
        EnviadorDeEmail.Mensagem confirmacaoFinal = confirmacao;
        // Fora da requisição, como a confirmação do cadastro: a resposta não espera o provedor e a falha não desfaz a gravação.
        Thread.ofVirtual().name("lista-de-espera-emails").start(() -> {
            enviar(envio, avisoFinal, "o aviso");
            enviar(envio, confirmacaoFinal, "a confirmação");
        });
    }

    private static void enviar(EnviadorDeEmail envio, EnviadorDeEmail.Mensagem mensagem, String qual) {
        if (mensagem == null) {
            return;
        }
        try {
            envio.enviar(mensagem);
        } catch (RuntimeException falha) {
            LOG.warn("Lista de espera: cadastro gravado, mas {} não saiu por e-mail ({}).", qual, falha.getClass().getSimpleName());
        }
    }

    /** Apaga, uma vez por dia, quem está há mais de 12 meses sem atualizar o cadastro. Nada em log além da contagem. */
    @Scheduled(cron = "0 40 4 * * *", zone = "America/Sao_Paulo")
    public void limparDiariamente() {
        int apagados = repositorio.apagarParadosHaMaisDe12Meses();
        if (apagados > 0) {
            LOG.info("Lista de espera: {} cadastro(s) com mais de 12 meses apagado(s).", apagados);
        }
    }

    static EnviadorDeEmail.Mensagem aviso(String para, Inscrito i) {
        String origem = String.join(" / ", java.util.stream.Stream.of(i.utmSource(), i.utmMedium(), i.utmCampaign(), i.utmContent(),
                i.referrer()).filter(v -> v != null && !v.isBlank()).toList());
        String[][] linhas = {{"Nome", i.nome()}, {"E-mail", i.email()}, {"WhatsApp", "+" + i.whatsapp()},
                {"Alunos hoje", String.valueOf(i.alunos())}, {"Origem", origem.isEmpty() ? "direto" : origem}};
        StringBuilder texto = new StringBuilder("Novo cadastro na lista de espera do Overtraining.\n\n");
        StringBuilder html = new StringBuilder("<!doctype html><html><body style=\"font-family:sans-serif\">"
                + "<p>Novo cadastro na lista de espera do Overtraining.</p><table>");
        for (String[] l : linhas) {
            texto.append(l[0]).append(": ").append(umaLinha(l[1])).append('\n');
            html.append("<tr><th align=\"left\">").append(l[0]).append("</th><td>").append(escapar(umaLinha(l[1]))).append("</td></tr>");
        }
        html.append("</table></body></html>");
        return new EnviadorDeEmail.Mensagem(para, "Lista de espera: cadastro novo", texto.toString(), html.toString());
    }

    /** Texto aparado; caractere de controle (o caractere nulo, que o Postgres recusa) vale como ausente: erro no campo ou origem descartada. */
    private static String texto(JsonNode no, String campo) {
        JsonNode valor = no.path(campo);
        if (!valor.isString() || valor.stringValue().chars().anyMatch(Character::isISOControl)) {
            return null;
        }
        return valor.stringValue().strip();
    }

    /** UTM e referrer longos demais são descartados, nunca recusados (o envio não falha por causa da origem). */
    private static String limitado(String valor, int maximo) {
        return valor == null || valor.isEmpty() || valor.length() > maximo ? null : valor;
    }

    private static String umaLinha(String valor) {
        return valor.replaceAll("[\\r\\n]+", " ").strip();
    }

    private static String escapar(String valor) {
        return valor.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }
}
