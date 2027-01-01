package br.com.treinos.api.versao;

import br.com.treinos.api.security.DestinoCliente;
import jakarta.servlet.http.HttpServletRequest;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.time.format.ResolverStyle;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * De que app veio a chamada: tipo, versão e, no celular, a runtime do Expo. O app novo manda {@value #HEADER}
 * ({@code tipo/AAAAMMDDHHmm[/runtime]}); o de computador já traz a versão no user agent. App antigo não manda nada e sai com a
 * versão nula, com o tipo tirado do user agent. Serve para contar versões e pedir atualização, nunca para autenticar: quem forja o
 * cabeçalho só deixa de ver o aviso.
 */
public record ClienteDoApp(Tipo tipo, String versao, String runtime) {

    public enum Tipo { WEB, ANDROID, IOS, COMPUTADOR }

    public static final String HEADER = "X-Treinos-Versao";

    private static final DateTimeFormatter DATA = DateTimeFormatter.ofPattern("uuuuMMddHHmm").withResolverStyle(ResolverStyle.STRICT);

    private static final Pattern CABECALHO = Pattern.compile("(web|android|ios)/(\\d{12})(?:/([A-Za-z0-9._-]{1,64}))?");
    private static final Pattern COMPUTADOR = Pattern.compile("OvertrainingDesktop/(\\d{1,4}\\.\\d{1,4}\\.\\d{1,4})\\b.*");

    /** Vazio quando não dá para saber (sem user agent; cabeçalho ilegível fora do app nativo): nada é registrado nem bloqueado. */
    public static Optional<ClienteDoApp> de(HttpServletRequest requisicao) {
        String agente = requisicao.getHeader("User-Agent");
        agente = agente == null ? "" : agente.strip();
        boolean nativo = DestinoCliente.de(requisicao) == DestinoCliente.NATIVO;
        // Antes do cabeçalho: a janela do computador roda a mesma web e poderia mandar "web/...".
        Matcher computador = COMPUTADOR.matcher(agente);
        if (computador.matches()) {
            return Optional.of(new ClienteDoApp(Tipo.COMPUTADOR, computador.group(1), null));
        }
        String cabecalho = requisicao.getHeader(HEADER);
        if (cabecalho != null) {
            Matcher m = CABECALHO.matcher(cabecalho.strip());
            if (m.matches() && nativo != "web".equals(m.group(1))) {
                return Optional.of(new ClienteDoApp(Tipo.valueOf(m.group(1).toUpperCase(Locale.ROOT)), m.group(2), m.group(3)));
            }
            // Ilegível: no app nativo ainda dá para saber pelo user agent; na web, não se adivinha.
            if (!nativo) {
                return Optional.empty();
            }
        }
        if (!nativo) {
            return agente.startsWith("Mozilla/") ? Optional.of(new ClienteDoApp(Tipo.WEB, null, null)) : Optional.empty();
        }
        // O fetch do React Native: okhttp (ou Dalvik) no Android, "app/build CFNetwork/x Darwin/x" no iPhone.
        if (agente.startsWith("okhttp/") || agente.startsWith("Dalvik/")) {
            return Optional.of(new ClienteDoApp(Tipo.ANDROID, null, null));
        }
        return agente.contains("CFNetwork/") ? Optional.of(new ClienteDoApp(Tipo.IOS, null, null)) : Optional.empty();
    }

    /** Data da versão {@code AAAAMMDDHHmm} (UTC) de web, Android ou iPhone; nula sem versão ou com data que não existe. */
    Instant publicadaEm() {
        try {
            return versao == null ? null : LocalDateTime.parse(versao, DATA).toInstant(ZoneOffset.UTC);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    /** Android sem versão ou abaixo da mínima (as duas com 12 dígitos: a ordem do texto é a do tempo). */
    boolean androidAbaixoDe(String minima) {
        return tipo == Tipo.ANDROID && (versao == null || versao.compareTo(minima) < 0);
    }
}
