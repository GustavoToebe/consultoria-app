package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.atencao.RegrasAtencaoProperties;
import br.com.treinos.api.ciclo.CicloProperties;
import br.com.treinos.api.contratos.ContratosProperties;
import br.com.treinos.api.dominioemail.DominioDeEmailProperties;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.fotos.FotosProperties;
import br.com.treinos.api.googleagenda.GoogleAgendaProperties;
import br.com.treinos.api.pagamentos.AsaasProperties;
import br.com.treinos.api.pagamentos.InfinitePayProperties;
import br.com.treinos.api.pagamentos.KiwifyProperties;
import br.com.treinos.api.pagamentos.PagamentosProperties;
import br.com.treinos.api.push.PushProperties;
import br.com.treinos.api.retorno.RetornoProperties;
import br.com.treinos.api.vitrine.VitrineProperties;
import br.com.treinos.api.whatsapp.WhatsAppProperties;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;
import tools.jackson.databind.node.ArrayNode;
import tools.jackson.databind.node.ObjectNode;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import java.util.stream.Collectors;

/**
 * Busca na Ajuda do produto (a mesma das telas, gerada de {@code app/src/ajuda/conteudo.ts} em
 * {@code ajuda/ajuda-do-assistente.json}), para o assistente tirar dúvidas de uso. Só leitura de texto fixo: nenhum dado da
 * consultoria. Tópico de recurso desligado na instalação não sai, e os recursos desligados vão nomeados no resultado.
 */
@Component
class FerramentasDeAjuda implements GrupoDeFerramentas {

    private static final int MAXIMO_DE_TOPICOS = 5;
    /** Bem abaixo do teto do catálogo: cada rodada relê o resultado e custa crédito. */
    private static final int CARACTERES_NO_TOTAL = 6_000;
    private static final int CARACTERES_POR_TOPICO = 4_500;

    private static final Pattern ACENTOS = Pattern.compile("\\p{M}+");
    private static final Pattern SEPARADOR = Pattern.compile("[^a-z0-9]+");
    private static final Pattern NEGRITO = Pattern.compile("(?<!\\*)\\*\\*(?!\\*)(.+?)(?<!\\*)\\*\\*(?!\\*)");

    /** Não dizem o assunto. */
    private static final Set<String> VAZIAS = conjunto("como funciona funcionam funcionar onde fica ficam fico faco faz fazem fazer o a os as um uma de do da "
            + "dos das em no na nos nas para pra pro por pelo pela com sem que qual quais e ou meu minha meus minhas seu sua eu ele ela ao aos se ver "
            + "ve vejo posso pode podem consigo tem tenho ter existe isso essa esse sobre app overtraining sistema plataforma tela quero preciso nao sim "
            + "la aqui quando porque pq q eh ser sao esta estou to tudo coisa me voce vc lugar gente duvida ajuda explica explique quer dele dela "
            + "achar acho achando achei encontrar encontro encontrando aparece apareceu consegue conseguem");
    /** Verbos de ação e "aluno" (está em quase tudo): contam na ordem, mas o tópico não precisa tê-los. */
    private static final Set<String> OPCIONAIS = raizes("aluno aluna criar crio cria montar monto cadastrar adicionar incluir mandar mando enviar envio mudar mudo "
            + "trocar troco editar edito alterar configurar ligar ligo ativar desligar colocar botar boto abrir abro usar uso");
    private static final Set<String> VER_DO_ALUNO = conjunto("ve ver vejo enxerga aparece mostra");

    private static final Map<String, List<String>> SINONIMOS = sinonimos(
            "gamificacao: elo emblema conquista ranking xp", "patente: elo", "nivel: elo", "rank: elo ranking", "medalha: emblema", "trofeu: emblema",
            "conquista: emblema elo", "login: acesso convite", "acesso: convite", "convite: acesso", "senha: password", "dinheiro: cobranca financeiro",
            "grana: cobranca financeiro", "mensalidade: cobranca", "boleto: cobranca", "cardapio: dieta", "alimentacao: dieta", "checkin: atualizacao",
            "formulario: questionario", "nps: satisfacao", "pesquisa: satisfacao", "calendario: agenda", "apagar: excluir", "deletar: excluir",
            "remover: excluir", "planilha: importacao", "migrar: importar", "funcionario: equipe membro", "colaborador: equipe membro", "push: notificacao aviso",
            "notificacao: aviso", "crio: criar", "desafio: campeonato");

    private static final Map<String, String> RECURSOS = recursos();

    private record Topico(String guia, String secao, String titulo, String texto, Set<String> noTitulo, Set<String> naSecao, Set<String> noTexto) {
    }

    /** Uma palavra da pergunta, com os sinônimos. */
    private record Termo(List<String> formas, boolean opcional) {
        boolean em(Collection<String> palavras) {
            return formas.stream().anyMatch(f -> palavras.stream().anyMatch(p -> p.startsWith(f) && p.length() - f.length() <= folga(f)));
        }

        boolean em(Topico t) {
            return em(t.noTitulo) || em(t.naSecao) || em(t.noTexto);
        }
    }

    /** Letras a mais que a palavra do texto pode ter. "elo" só aceita o plural: senão acha "elogio". */
    private static int folga(String forma) {
        if (forma.length() <= 2) return 0;
        return forma.equals("elo") ? 1 : 3;
    }

    private record Achado(Topico topico, double pontos) {
    }

    private final List<Topico> topicos = new ArrayList<>();
    private final List<String> desligados;

    @Autowired
    FerramentasDeAjuda(JsonMapper json, CicloProperties ciclo, RetornoProperties retorno, VitrineProperties vitrine, ContratosProperties contratos,
                       GoogleAgendaProperties google, DominioDeEmailProperties dominio, WhatsAppProperties whatsapp, FotosProperties fotos,
                       RegrasAtencaoProperties atencao, PagamentosProperties pagamentos, InfinitePayProperties infinitePay, KiwifyProperties kiwify,
                       AsaasProperties asaas, PushProperties push,
                       // Só a chave: o assistente não depende do pacote das conversas (ArquiteturaTest).
                       @Value("${treinos.whatsapp-conversas.habilitado:false}") boolean conversas) {
        this(json, desligadas(Map.ofEntries(Map.entry("ciclo", ciclo.habilitado()), Map.entry("retorno", retorno.habilitado()),
                Map.entry("vitrine", vitrine.habilitada()), Map.entry("loja", vitrine.lojaEfetiva()), Map.entry("marketplace", vitrine.marketplaceEfetivo()),
                Map.entry("contratos", contratos.habilitado()), Map.entry("googleAgenda", google.habilitado()), Map.entry("dominioDeEmail", dominio.habilitado()),
                Map.entry("whatsapp", whatsapp.habilitado()), Map.entry("fotos", fotos.habilitado()), Map.entry("atencao", atencao.habilitado()),
                Map.entry("pagamentos", pagamentos.habilitado()), Map.entry("infinitepay", pagamentos.habilitado() && infinitePay.habilitado()),
                Map.entry("kiwify", pagamentos.habilitado() && kiwify.habilitado()), Map.entry("asaas", pagamentos.habilitado() && asaas.habilitado()),
                Map.entry("push", push.habilitado()),
                // Fora de RECURSOS de propósito: desligada, nem o nome aparece.
                Map.entry("whatsappConversas", conversas))));
    }

    /** {@code chavesDesligadas}: recursos desligados nesta instalação (as chaves de {@code RECURSOS}). */
    FerramentasDeAjuda(JsonMapper json, Set<String> chavesDesligadas) {
        this.desligados = RECURSOS.entrySet().stream().filter(r -> chavesDesligadas.contains(r.getKey())).map(Map.Entry::getValue).toList();
        JsonNode raiz;
        try (InputStream in = new ClassPathResource("ajuda/ajuda-do-assistente.json").getInputStream()) {
            raiz = json.readTree(in);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        for (JsonNode n : raiz.path("topicos")) {
            // sem "requer" o tópico vale sempre; "agente" nunca está desligado aqui (a ferramenta só existe dentro do assistente)
            if (chavesDesligadas.contains(n.path("requer").asText(""))) continue;
            String texto = n.path("texto").asText();
            if (chavesDesligadas.contains("ciclo")) {
                for (JsonNode frase : raiz.path("frasesDoCiclo")) texto = texto.replace(" " + frase.asText(), "").replace(frase.asText(), "");
            }
            texto = NEGRITO.matcher(texto).replaceAll("$1").strip();
            String secao = n.path("secao").asText();
            String titulo = n.path("titulo").asText();
            topicos.add(new Topico(n.path("guia").asText(), secao, titulo, texto,
                    Set.copyOf(palavras(titulo)), Set.copyOf(palavras(secao)), Set.copyOf(palavras(texto))));
        }
    }

    @Override
    public List<FerramentaDoAgente> ferramentas() {
        return List.of(new FerramentaDoAgente("buscar_ajuda",
                "Busca na Ajuda do Overtraining: como funciona, onde fica na tela e como fazer qualquer coisa no sistema. "
                        + "Use antes de responder qualquer dúvida sobre o app.",
                """
                {"type":"object","properties":{"busca":{"type":"string","description":"Palavras do assunto, ex.: gamificação, convite aluno."},\
                "guia":{"type":"string","enum":["TREINADOR","ALUNO"],"description":"ALUNO quando a pergunta é sobre o que o aluno vê. Omita para os dois."}},\
                "required":["busca"]}""",
                () -> AcessoAtual.pode("AGENTE_USAR"), this::buscar));
    }

    private JsonNode buscar(JsonNode in, ContextoDoAgente ctx) {
        String busca = Dados.textoAte(in, "busca", 200);
        if (busca == null) throw new ErroDaFerramenta("Falta o campo 'busca'.");
        ObjectNode r = Dados.objeto();
        ArrayNode resultados = r.putArray("resultados");
        int usados = 0;
        for (Achado a : achar(busca, Dados.texto(in, "guia"))) {
            String texto = a.topico.texto.length() > CARACTERES_POR_TOPICO ? a.topico.texto.substring(0, CARACTERES_POR_TOPICO) + "…" : a.topico.texto;
            if (resultados.size() >= MAXIMO_DE_TOPICOS || (usados > 0 && usados + texto.length() > CARACTERES_NO_TOTAL)) break;
            usados += texto.length();
            resultados.addObject().put("guia", a.topico.guia).put("assunto", a.topico.secao).put("titulo", a.topico.titulo).put("texto", texto);
        }
        if (resultados.isEmpty()) r.put("observacao", "Nada na ajuda com estas palavras. Tente outras; se continuar vazio, a ajuda não tem esse recurso.");
        if (!desligados.isEmpty()) desligados.forEach(r.putArray("desligadoNestaInstalacao")::add);
        return r;
    }

    private List<Achado> achar(String busca, String guiaPedido) {
        List<String> ditas = Arrays.stream(SEPARADOR.split(normalizar(busca))).filter(p -> !p.isEmpty()).toList();
        String guia = guiaPedido != null ? guiaPedido.toLowerCase(Locale.ROOT)
                : ditas.contains("aluno") && ditas.stream().anyMatch(VER_DO_ALUNO::contains) ? "aluno" : null;
        Set<String> raizes = new LinkedHashSet<>();
        for (String p : ditas) {
            // no guia do aluno o texto fala com "você": "aluno" não distingue nada
            if (!VAZIAS.contains(p) && p.length() > 1 && !("aluno".equals(guia) && p.startsWith("aluno"))) raizes.add(raiz(singular(p)));
        }
        List<Termo> termos = raizes.stream().map(f -> {
            List<String> formas = new ArrayList<>(List.of(f));
            formas.addAll(SINONIMOS.getOrDefault(f, List.of()));
            return new Termo(formas, OPCIONAIS.contains(f));
        }).toList();
        if (termos.isEmpty()) return List.of();
        List<Termo> assunto = termos.stream().filter(t -> !t.opcional).toList();
        List<Termo> exigidos = assunto.isEmpty() ? termos : assunto;
        // uma ou duas palavras: todas no tópico; três ou mais: pode faltar uma ("banco de horas" não casa só por "hora")
        int minimo = exigidos.size() <= 2 ? exigidos.size() : exigidos.size() - 1;
        Map<Termo, Double> peso = new HashMap<>();
        for (Termo t : termos) peso.put(t, Math.log(1 + topicos.size() / (1.0 + topicos.stream().filter(t::em).count())));
        List<Achado> achados = new ArrayList<>();
        for (Topico topico : topicos) {
            if (guia != null && !guia.equals(topico.guia)) continue;
            if (exigidos.stream().filter(t -> t.em(topico)).count() < minimo) continue;
            double pontos = 0;
            for (Termo t : termos) {
                pontos += peso.get(t) * ((t.em(topico.noTitulo) ? 4 : 0) + (t.em(topico.naSecao) ? 2 : 0) + (t.em(topico.noTexto) ? 1 : 0));
            }
            achados.add(new Achado(topico, pontos));
        }
        achados.sort(Comparator.comparingDouble(Achado::pontos).reversed());
        double corte = achados.isEmpty() ? 0 : achados.getFirst().pontos * 0.2;
        return achados.stream().filter(a -> a.pontos >= corte).toList();
    }

    private static String normalizar(String texto) {
        return ACENTOS.matcher(Normalizer.normalize(texto, Normalizer.Form.NFD)).replaceAll("").toLowerCase(Locale.ROOT);
    }

    private static List<String> palavras(String texto) {
        return Arrays.stream(SEPARADOR.split(normalizar(texto))).filter(p -> !p.isEmpty()).map(FerramentasDeAjuda::singular).toList();
    }

    /** Só os plurais que o começo da palavra não resolve: "atualizações" e "níveis". */
    private static String singular(String p) {
        if (p.length() > 4 && (p.endsWith("oes") || p.endsWith("aes"))) return p.substring(0, p.length() - 3) + "ao";
        if (p.length() > 4 && p.endsWith("eis")) return p.substring(0, p.length() - 3) + "el";
        return p;
    }

    /** Sem o "s" e, nas palavras longas, sem a terminação: "mando" acha "mandar". Curtas ficam inteiras ("logo" não acha "login"). */
    private static String raiz(String p) {
        String semPlural = p.length() >= 4 && p.endsWith("s") ? p.substring(0, p.length() - 1) : p;
        return semPlural.length() >= 5 ? semPlural.replaceFirst("(ar|er|ir|a|e|o)$", "") : semPlural;
    }

    private static Set<String> conjunto(String palavras) {
        return Set.of(Arrays.stream(palavras.split(" ")).distinct().toArray(String[]::new));
    }

    private static Set<String> raizes(String palavras) {
        return Arrays.stream(palavras.split(" ")).map(FerramentasDeAjuda::raiz).collect(Collectors.toUnmodifiableSet());
    }

    private static Map<String, List<String>> sinonimos(String... linhas) {
        Map<String, List<String>> mapa = new HashMap<>();
        for (String linha : linhas) {
            String[] partes = linha.split(": ");
            mapa.put(raiz(partes[0]), Arrays.stream(partes[1].split(" ")).map(FerramentasDeAjuda::raiz).toList());
        }
        return Map.copyOf(mapa);
    }

    private static Set<String> desligadas(Map<String, Boolean> chaves) {
        return chaves.entrySet().stream().filter(c -> !c.getValue()).map(Map.Entry::getKey).collect(Collectors.toUnmodifiableSet());
    }

    private static Map<String, String> recursos() {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("ciclo", "acompanhamento do ciclo menstrual");
        m.put("retorno", "concluir treino, recordes e o elo do aluno");
        m.put("vitrine", "vitrine");
        m.put("loja", "página pública da vitrine");
        m.put("marketplace", "vitrine de consultorias");
        m.put("contratos", "contrato digital");
        m.put("googleAgenda", "Google Agenda");
        m.put("dominioDeEmail", "domínio de e-mail próprio");
        m.put("whatsapp", "WhatsApp oficial da Meta");
        m.put("fotos", "envio de fotos");
        m.put("atencao", "regras de atenção");
        m.put("pagamentos", "Financeiro (cobrar os alunos)");
        m.put("infinitepay", "recebimento pela InfinitePay");
        m.put("kiwify", "cobrança pela Kiwify");
        m.put("asaas", "Overtraining Pay");
        m.put("push", "notificações no celular");
        return m;
    }
}
