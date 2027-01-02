package br.com.treinos.api.importacao.assistida.ia;

import br.com.treinos.api.consultoria.ConfiguracaoConsultoria;
import br.com.treinos.api.dieta.ConteudoDieta;
import br.com.treinos.api.treino.ConteudoTreino;
import br.com.treinos.api.treino.ValidadorTreino;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Trecho comum aos conectores externos: texto que pode sair do servidor e decodificação da proposta devolvida.
 * Valor ausente continua ausente: peso sem data ou sem número é descartado, nunca preenchido (AGENTS.md: não
 * inventar valor). E-mail e telefone não vêm da IA: a identificação é local.
 */
final class DecodificadorDaProposta {

    private DecodificadorDaProposta() {
    }

    /**
     * Formato pedido aos dois provedores. É um formato simples, convertido aqui para o do plano: sem ele a IA
     * inventava a estrutura e nada decodificava (25/11/2026: 16 alunos vazios num PDF de um aluno só).
     */
    private static final String CABECALHO = """
            Formato da resposta (JSON):
            {"grupos": [{"nomeAluno": texto ou null, "objetivo": texto ou null, "observacoes": texto ou null,
              "situacao": a situação do aluno escrita no documento, como está ("Ativo", "Inativo", "Pausado"), ou null
                se o documento não diz,
            """;

    private static final String CAMPO_PESOS = """
              "pesos": [{"data": "AAAA-MM-DD", "kg": número, "observacao": texto ou null}],
            """;

    private static final String CAMPO_FICHA = """
              "avaliacoes": [{"data": "AAAA-MM-DD" ou null, "medidas": {"bracoDireito": cm ou null, "bracoEsquerdo",
                "peitoral", "cintura", "abdomen", "quadril", "coxaDireita", "coxaEsquerda", "panturrilhaDireita",
                "panturrilhaEsquerda"}, "observacao": texto ou null}],
              "anamnese": [{"pergunta": a pergunta como está escrita, "resposta": a resposta como está escrita}],
            """;

    private static final String CAMPO_TREINO = """
              "treino": {"sessoes": [{"nome": texto, "diaSemana": 1 (segunda) a 7 (domingo) ou null,
                "exercicios": [{"nome": texto como está no documento,
                  "observacao": carga em kg ("Carga no documento: 60 kg"), técnica que não coube nos campos
                    ou outra nota, ou null,
                  "cadencia": "3-1-1-0" (4 partes separadas por hífen, cada uma de 0 a 9 ou X) ou null,
                  "isometriaSegundos": 1 a 120 ou null,
                  "grupo": {"tipo": "SUPERSET" (bi-set ou superset), "AGONISTA_ANTAGONISTA", "TRI_SET", "GIANT_SET",
                    "CIRCUITO", "PRE_EXAUSTAO" ou "POS_EXAUSTAO", "id": número, "voltas": voltas do circuito ou null}
                    ou null,
                  "series": [{"quantidade": quantas séries iguais, "tipo": o CODIGO da metodologia ou null,
                    "repsMin": número ou null, "repsMax": número ou null, "amrap": true ou null,
                    "rir": 0 a 10 ou null, "rpe": 1 a 10, de meio em meio, ou null,
                    "percentualMin": 1 a 200 ou null, "percentualMax": 1 a 200 ou null,
                    "descansoSegundos": número ou null,
                    "tecnica": "REST_PAUSE", "CLUSTER", "DROP_SET" ou null, "pausas": número ou null,
                    "blocos": [repetições de cada bloco do cluster, ex. 4, 2] ou null, "quedas": número ou null,
                    "reducaoPercentual": número ou null, "pausaSegundos": número ou null}]}]}]} ou null,
            """;

    private static final String CAMPO_DIETA = """
              "dieta": {"aguaLitros": número ou null, "refeicoes": [{"nome": texto, "horario": "HH:MM" ou null,
                "modoDePreparo": texto ou null,
                "opcoes": [{"itens": [{"nome": texto, "quantidade": número ou null, "unidade": "g", "ml", "un" ou outra curta}]}]}],
                "suplementos": [{"nome": texto, "dose": texto ou null, "horario": texto ou null, "observacao": texto ou null}],
                "medicacoes": [{"nome": texto, "principioAtivo": texto ou null, "concentracao": texto ou null,
                  "dose": texto ou null, "horario": texto ou null, "observacao": texto ou null}]} ou null}]}
            """;

    private static final String UM_POR_ALUNO = """
            Um item de "grupos" por ALUNO, nunca por sessão, refeição ou página: um documento de um aluno só gera um item.
            Todas as sessões e refeições do mesmo aluno ficam dentro do mesmo item.
            """;

    private static final String REGRAS_DO_TREINO = """
            "tecnica" só quando o documento escreve a técnica da série (rest pause, cluster, drop set); qualquer outra
            técnica vai em "observacao". Cluster: "blocos" e "repsMin" = "repsMax" = soma dos blocos.
            "amrap": true só quando o documento escreve AMRAP ou "máximo de repetições"; aí "repsMin" e "repsMax" ficam null.
            "rir": repetições na reserva ("RIR 2"; "até a falha" = 0). "rpe": só se o documento escrever RPE.
            Se a série trouxer RIR e RPE, preencha os dois: a série fica com o RIR e o RPE vai para a observação.
            "percentualMin"/"percentualMax": percentual da carga de trabalho (a WS), ex. "70 a 85% da WS"; um valor só
            vai em "percentualMin". Percentual do 1RM não é da WS: vai em "observacao".
            Carga em kg não tem campo de série: vai em "observacao" do exercício, como "Carga no documento: 60 kg".
            "grupo": só quando o texto diz que exercícios são feitos em sequência (bi-set, superset, tri-set, giant set,
            circuito, pré ou pós-exaustão, marcas como "A1" e "A2", ou "+" ligando dois nomes). Cada exercício é um item
            próprio, um ao lado do outro, com o mesmo "tipo" e o mesmo "id"; cada conjunto tem um "id" diferente.
            "voltas" só quando o documento escreve.
            """;

    private static final String REGRAS_GERAIS = """
            "aguaLitros": só a meta de água por dia, se estiver escrita. "modoDePreparo": só se houver receita escrita.
            "1 aquec, 2 prep, 3 válidas": três grupos de séries do mesmo exercício (aquecimento, preparação e válidas,
            as de trabalho); a faixa de repetições escrita vale só para as válidas. A borda laranja em volta de exercícios
            (superset) ou de alimentos (opções de substituição) não aparece no texto: não invente esse agrupamento.
            Em planilhas, a linha "Colunas:" dá o nome de cada coluna; as linhas seguintes são os dados.
            """;

    private static final String REGRAS_DOS_COMPLEMENTOS = """
            "suplementos": whey, creatina, vitaminas e similares. "medicacoes": remédios, hormônios, anabolizantes,
            ergogênicos e qualquer outra substância com dose (ex.: "Testosterona enantato 250 mg/sem").
            """;

    private static final String SEM_INVENTAR = """
            Copie como está escrito, sem opinar nem calcular nada sobre saúde. Nada de kcal nem macros: vêm da biblioteca.
            Não invente: o que não estiver escrito fica null.
            """;

    static final String FORMATO_DA_RESPOSTA = CABECALHO + CAMPO_PESOS + CAMPO_FICHA
            + CAMPO_TREINO + CAMPO_DIETA + UM_POR_ALUNO
            + REGRAS_DO_TREINO + REGRAS_GERAIS + REGRAS_DOS_COMPLEMENTOS + SEM_INVENTAR;

    private static final String FORMATO_DA_MOBILIDADE = """
            Formato da resposta (JSON):
            {"mobilidade": {"secoes": [{"titulo": texto ou null,
              "itens": [{"nome": texto como está no documento, "prescricao": séries, repetições ou tempo como está escrito,
                ou null, "observacao": texto ou null, "videoUrl": o link escrito no documento ou null}]}]}}
            Copie como está escrito, sem opinar sobre saúde. Não invente: o que não estiver escrito fica null.
            """;

    /** O formato só do alvo da leitura (menor e mais certeiro); sem alvo, o da importação inteira. */
    static String formato(br.com.treinos.api.leitura.Alvo alvo) {
        if (alvo == null) {
            return FORMATO_DA_RESPOSTA;
        }
        return switch (alvo) {
            case TREINO -> CABECALHO + CAMPO_TREINO.stripTrailing().replaceAll(",$", "}]}\n") + UM_POR_ALUNO
                    + REGRAS_DO_TREINO + REGRAS_GERAIS + SEM_INVENTAR;
            case DIETA -> CABECALHO + CAMPO_DIETA + UM_POR_ALUNO + REGRAS_GERAIS + REGRAS_DOS_COMPLEMENTOS
                    + SEM_INVENTAR;
            case MOBILIDADE -> FORMATO_DA_MOBILIDADE;
            case EXAME -> throw new IllegalArgumentException("O exame tem leitor próprio.");
        };
    }

    /** A abertura da instrução de sistema, conforme o alvo. */
    static String oQueExtrair(br.com.treinos.api.leitura.Alvo alvo) {
        if (alvo == null) {
            return "Extraia cadastros de alunos, evolução de peso, treinos, dietas, suplementos e medicações.\n";
        }
        return switch (alvo) {
            case TREINO -> "Extraia só o treino do documento.\n";
            case DIETA -> "Extraia só a dieta do documento, com suplementos e medicações.\n";
            case MOBILIDADE -> "Extraia só a mobilidade e os alongamentos do documento.\n";
            case EXAME -> throw new IllegalArgumentException("O exame tem leitor próprio.");
        };
    }

    private static br.com.treinos.api.receitas.ConteudoMobilidade mobilidade(JsonNode no, Avisos avisos) {
        List<br.com.treinos.api.receitas.ConteudoMobilidade.Secao> secoes = new ArrayList<>();
        for (JsonNode s : lista(no.path("secoes"), 10, avisos, "Mobilidade: só as 10 primeiras seções entraram.")) {
            List<br.com.treinos.api.receitas.ConteudoMobilidade.Item> itens = new ArrayList<>();
            for (JsonNode i : lista(s.path("itens"), 40, avisos, "Mobilidade: só os 40 primeiros itens de cada seção entraram.")) {
                String nome = texto(i, "nome", 120, avisos, "um nome de item");
                if (nome != null) {
                    String video = texto(i, "videoUrl", 500);
                    itens.add(new br.com.treinos.api.receitas.ConteudoMobilidade.Item(UUID.randomUUID(), nome,
                            texto(i, "prescricao", 120, avisos, "uma prescrição"),
                            video != null && video.startsWith("https://") ? video : null,
                            texto(i, "observacao", 300, avisos, "uma observação")));
                }
            }
            if (!itens.isEmpty()) {
                secoes.add(new br.com.treinos.api.receitas.ConteudoMobilidade.Secao(UUID.randomUUID(),
                        texto(s, "titulo", 80, avisos, "um título de seção"), List.copyOf(itens)));
            }
        }
        return secoes.isEmpty() ? null : new br.com.treinos.api.receitas.ConteudoMobilidade(null, List.copyOf(secoes));
    }

    // shortcut: corta em 1500 nomes por lista, trocar por busca dos nomes mais próximos do texto se a biblioteca passar disso.
    private static final int MAXIMO_DE_NOMES_DA_BIBLIOTECA = 1500;

    /**
     * Trecho de prompt comum aos conectores: metodologia (para o campo "tipo" da série) e nomes da biblioteca.
     * Nomes de exercício e alimento não são dado pessoal.
     */
    static String trechoDeMetodologiaEBiblioteca(ContextoIa contexto) {
        List<String> metodos = contexto.metodosConsultoria() == null ? List.of() : contexto.metodosConsultoria();
        StringBuilder sb = new StringBuilder();
        sb.append("Metodologia da consultoria (CODIGO = Nome (papel)): ")
                .append(metodos.isEmpty() ? "nenhuma informada" : String.join("; ", metodos)).append(".\n")
                .append("No campo \"tipo\" de cada série use o CODIGO de uma dessas linhas, ou null se não der para saber.\n");
        sb.append(listaDeNomes("Exercícios", contexto.exerciciosDaBiblioteca(),
                "exercício", "Quando o exercício do documento for o mesmo de um nome da lista"));
        sb.append(listaDeNomes("Alimentos", contexto.alimentosDaBiblioteca(),
                "alimento", "Quando o alimento do documento for o mesmo de um nome da lista"));
        return sb.toString();
    }

    private static String listaDeNomes(String titulo, List<String> nomes, String coisa, String quando) {
        if (nomes == null || nomes.isEmpty()) {
            return "";
        }
        List<String> cortados = nomes.size() > MAXIMO_DE_NOMES_DA_BIBLIOTECA
                ? nomes.subList(0, MAXIMO_DE_NOMES_DA_BIBLIOTECA) : nomes;
        // O nome é do treinador: fica no bloco de dado, uma linha cada (quebra vira espaço, marca de bloco sai).
        return titulo + " da biblioteca da consultoria (um por linha):\n"
                + InterpretadorIa.emBloco("biblioteca", String.join("\n", cortados.stream()
                        .filter(java.util.Objects::nonNull).map(DecodificadorDaProposta::umaLinha).toList())) + "\n"
                + quando + ", use exatamente o nome da lista; se não houver, mantenha o nome do documento. "
                + "Nunca escolha um nome parecido que seja outro " + coisa + ".\n";
    }

    /** O provedor parou por limite de tokens: o JSON viria cortado, então o roteador cai nas regras com motivo próprio. */
    static final class RespostaCortada extends IllegalStateException {
        RespostaCortada(String provedor) {
            super("Resposta do " + provedor + " cortada por limite de tokens.");
        }
    }

    /** Único texto do aluno que um conector pode enviar: o extraído, sem nome de arquivo nem PDF. */
    static String textoParaEnvio(ContextoIa contexto) {
        String texto = contexto.textoParaProvedor();
        if (texto == null || texto.isBlank()) {
            throw new IllegalStateException("Sem texto para enviar.");
        }
        return texto;
    }

    /**
     * O objeto JSON de dentro do texto da resposta: sem saída estruturada o modelo pode cercar com {@code ```json} ou
     * escrever uma frase antes ou depois. Vai do primeiro "{" até o "}" que o fecha (chave dentro de texto entre aspas não
     * conta). Sem objeto, ou sem o fecho, falha: o roteador lê pelas regras, sem nova tentativa.
     */
    static String objetoJson(String texto) {
        int inicio = texto.indexOf('{');
        if (inicio < 0) {
            throw new IllegalStateException("Resposta da IA sem objeto JSON.");
        }
        int fundo = 0;
        boolean emTexto = false;
        boolean escapado = false;
        for (int i = inicio; i < texto.length(); i++) {
            char c = texto.charAt(i);
            if (emTexto) {
                if (escapado) {
                    escapado = false;
                } else if (c == '\\') {
                    escapado = true;
                } else if (c == '"') {
                    emTexto = false;
                }
            } else if (c == '"') {
                emTexto = true;
            } else if (c == '{') {
                fundo++;
            } else if (c == '}' && --fundo == 0) {
                return texto.substring(inicio, i + 1);
            }
        }
        throw new IllegalStateException("Resposta da IA com objeto JSON incompleto.");
    }

    /** O Dicionário por tipo: o de exercício (ou o da mobilidade) e, quando outro, o de alimento. */
    static String trechoDosApelidos(ContextoIa contexto) {
        String texto = "Apelidos da consultoria: " + formatarApelidos(contexto.apelidosConhecidos()) + ".\n";
        Map<String, String> alimentos = contexto.apelidosDeAlimentos();
        return alimentos == null || alimentos.isEmpty() || alimentos.equals(contexto.apelidosConhecidos()) ? texto
                : texto + "Apelidos de alimentos da consultoria: " + formatarApelidos(alimentos) + ".\n";
    }

    static String formatarApelidos(Map<String, String> apelidos) {
        if (apelidos == null || apelidos.isEmpty()) {
            return "Nenhum";
        }
        List<String> linhas = new ArrayList<>();
        apelidos.forEach((k, v) -> linhas.add("- '" + umaLinha(k) + "' -> '" + umaLinha(v) + "'"));
        return InterpretadorIa.emBloco("apelidos", String.join("\n", linhas));
    }

    private static String umaLinha(String s) {
        return s == null ? "" : s.replaceAll("\\R", " ");
    }

    // Tetos do plano (@Size de ConteudoTreino e ConteudoDieta): o que passa deles é cortado e vira aviso no grupo.
    private static final int MAX_SESSOES = 20;
    private static final int MAX_EXERCICIOS = 40;
    private static final int MAX_SERIES = 30;
    private static final int MAX_REFEICOES = 12;
    private static final int MAX_OPCOES = 6;
    private static final int MAX_ITENS = 40;
    private static final int MAX_COMPLEMENTOS = 40;
    private static final java.util.regex.Pattern CADENCIA = java.util.regex.Pattern.compile("[0-9X](-[0-9X]){3}");

    /** Avisos de corte de um grupo: texto fixo, sem repetir (cada limite avisa uma vez por lugar). */
    private static final class Avisos {
        private final java.util.Set<String> textos = new java.util.LinkedHashSet<>();

        void add(String texto) {
            textos.add(texto);
        }

        List<String> lista() {
            return List.copyOf(textos);
        }
    }

    static ResultadoInterpretacao decodificar(JsonMapper json, JsonNode root, ContextoIa contexto) {
        List<ResultadoInterpretacao.PropostaGrupo> grupos = new ArrayList<>();
        if (contexto.alvo() == br.com.treinos.api.leitura.Alvo.MOBILIDADE) {
            br.com.treinos.api.receitas.ConteudoMobilidade lida = mobilidade(root.path("mobilidade"), new Avisos());
            if (lida == null) {
                throw new IllegalStateException("Resposta da IA sem nenhum item de mobilidade.");
            }
            return new ResultadoInterpretacao(List.of(), List.of(), null, lida);
        }

        JsonNode gruposNode = root.path("grupos");
        if (gruposNode.isArray()) {
            for (JsonNode g : gruposNode) {
                Avisos avisos = new Avisos();
                String nome = texto(g, "nomeAluno");
                List<ResultadoInterpretacao.PropostaPeso> pesos = pesos(g.path("pesos"), avisos);
                ConteudoTreino treino = treino(g.path("treino"), avisos);
                ConteudoDieta dieta = dieta(g.path("dieta"), avisos);
                boolean temTreino = treino != null && treino.sessoes() != null && !treino.sessoes().isEmpty();
                boolean temDieta = dieta != null; // dieta() já devolve nulo sem refeição, suplemento nem medicação
                boolean soAlvo = contexto.alvo() != null;
                List<ResultadoInterpretacao.PropostaAvaliacao> avaliacoes =
                        soAlvo ? List.of() : avaliacoes(g.path("avaliacoes"), avisos);
                List<ResultadoInterpretacao.PropostaResposta> anamnese =
                        soAlvo ? List.of() : respostas(g.path("anamnese"), avisos);
                if (nome == null && pesos.isEmpty() && !temTreino && !temDieta && avaliacoes.isEmpty()
                        && anamnese.isEmpty()) {
                    continue; // item que não decodificou em nada viraria um aluno sem nome e vazio
                }
                // Sem nome no documento fica nulo: o substituto para a tela é do serviço (nunca junta sozinho).
                grupos.add(new ResultadoInterpretacao.PropostaGrupo(
                        contexto.nomeArquivo(), nome, null, null,
                        texto(g, "objetivo"), texto(g, "observacoes"), pesos,
                        temTreino ? treino : null, temDieta ? dieta : null, avisos.lista(),
                        nome != null ? ResultadoInterpretacao.OrigemDoNome.CONTEUDO
                                : ResultadoInterpretacao.OrigemDoNome.semNomeNoConteudo(contexto.nomeArquivo(),
                                        contexto.formato()),
                        texto(g, "situacao"), avaliacoes, anamnese));
            }
        }
        if (grupos.isEmpty()) {
            // O roteador trata a falha como erro do provedor e cai na leitura por regras.
            throw new IllegalStateException("Resposta da IA sem nenhum aluno aproveitável.");
        }

        // Dúvidas não vêm da IA: o roteador as calcula contra a biblioteca, com as ocorrências que a tela corrige.
        return new ResultadoInterpretacao(List.copyOf(grupos), List.of());
    }

    private static String texto(JsonNode no, String campo) {
        JsonNode v = no.path(campo);
        if (v.isMissingNode() || v.isNull()) {
            return null;
        }
        String t = v.asText().strip();
        return t.isEmpty() ? null : t;
    }

    /** Peso e medida que o modelo leu errado (vírgula perdida, número de outra coluna) não chegam à revisão. */
    private static boolean foraDaFaixa(BigDecimal valor) {
        return valor.compareTo(BigDecimal.valueOf(5)) < 0 || valor.compareTo(BigDecimal.valueOf(300)) > 0;
    }

    private static List<ResultadoInterpretacao.PropostaPeso> pesos(JsonNode pesosNode, Avisos avisos) {
        List<ResultadoInterpretacao.PropostaPeso> pesos = new ArrayList<>();
        if (!pesosNode.isArray()) {
            return pesos;
        }
        int descartados = 0;
        for (JsonNode p : pesosNode) {
            String data = texto(p, "data");
            String kg = texto(p, "kg");
            if (data == null || kg == null) {
                descartados++; // sem data ou sem número: não vira peso
                continue;
            }
            try {
                BigDecimal valor = new BigDecimal(kg.replace(',', '.'));
                if (foraDaFaixa(valor)) {
                    descartados++;
                    continue;
                }
                pesos.add(new ResultadoInterpretacao.PropostaPeso(LocalDate.parse(data), valor,
                        texto(p, "observacao", 300, avisos, "uma observação de peso")));
            } catch (RuntimeException e) {
                descartados++; // peso mal formatado é descartado
            }
        }
        if (descartados > 0) {
            avisos.add("Pesos sem data ou valor legível entre 5 e 300 kg não entraram: " + descartados + ".");
        }
        return pesos;
    }

    private static List<ResultadoInterpretacao.PropostaAvaliacao> avaliacoes(JsonNode no, Avisos avisos) {
        List<ResultadoInterpretacao.PropostaAvaliacao> avaliacoes = new ArrayList<>();
        for (JsonNode a : lista(no, 24, avisos, "Avaliações: só as 24 primeiras entraram.")) {
            Map<String, BigDecimal> medidas = new java.util.LinkedHashMap<>();
            for (String chave : ResultadoInterpretacao.PropostaAvaliacao.CHAVES) {
                String valor = texto(a.path("medidas"), chave);
                if (valor != null) {
                    try {
                        BigDecimal medida = new BigDecimal(valor.replace(',', '.'));
                        if (foraDaFaixa(medida)) {
                            avisos.add("Uma medida fora de 5 a 300 não entrou.");
                        } else {
                            medidas.put(chave, medida);
                        }
                    } catch (NumberFormatException e) {
                        avisos.add("Uma medida sem número legível não entrou.");
                    }
                }
            }
            if (medidas.isEmpty()) {
                continue;
            }
            LocalDate data = null;
            try {
                String escrita = texto(a, "data");
                data = escrita == null ? null : LocalDate.parse(escrita);
            } catch (java.time.format.DateTimeParseException e) {
                avisos.add("Uma avaliação veio sem data legível.");
            }
            avaliacoes.add(new ResultadoInterpretacao.PropostaAvaliacao(data, medidas,
                    texto(a, "observacao", 1000, avisos, "uma observação de avaliação")));
        }
        return avaliacoes;
    }

    private static List<ResultadoInterpretacao.PropostaResposta> respostas(JsonNode no, Avisos avisos) {
        List<ResultadoInterpretacao.PropostaResposta> respostas = new ArrayList<>();
        for (JsonNode r : lista(no, 60, avisos, "Anamnese: só as 60 primeiras perguntas entraram.")) {
            String pergunta = texto(r, "pergunta", 300, avisos, "uma pergunta");
            String resposta = texto(r, "resposta", 4000, avisos, "uma resposta");
            if (pergunta != null && resposta != null) {
                respostas.add(new ResultadoInterpretacao.PropostaResposta(pergunta, resposta));
            }
        }
        return respostas;
    }

    private static ConteudoTreino treino(JsonNode no, Avisos avisos) {
        List<ConteudoTreino.Sessao> sessoes = new ArrayList<>();
        for (JsonNode s : lista(no.path("sessoes"), MAX_SESSOES, avisos,
                "Treino: só as " + MAX_SESSOES + " primeiras divisões entraram.")) {
            String nomeSessao = texto(s, "nome", 80, avisos, "um nome de divisão");
            List<ConteudoTreino.ExercicioPlano> exercicios = new ArrayList<>();
            List<JsonNode> conjuntos = new ArrayList<>(); // o "grupo" de cada exercício que entrou, na mesma posição
            for (JsonNode e : lista(s.path("exercicios"), MAX_EXERCICIOS, avisos,
                    (nomeSessao == null ? "Treino" : nomeSessao) + ": só os " + MAX_EXERCICIOS + " primeiros exercícios entraram.")) {
                String nome = texto(e, "nome", 120, avisos, "um nome de exercício");
                if (nome == null) {
                    continue;
                }
                List<ConteudoTreino.Serie> series = new ArrayList<>();
                java.util.Set<String> notas = new java.util.LinkedHashSet<>();
                for (JsonNode sr : lista(e.path("series"), MAX_SERIES, avisos, nome + ": só as " + MAX_SERIES + " primeiras séries entraram.")) {
                    Integer min = inteiro(sr, "repsMin", 1, 500);
                    Integer max = inteiro(sr, "repsMax", 1, 500);
                    if (min == null || max == null || max < min) {
                        // repsMin e repsMax andam juntos: um só (ou os dois trocados) vale como repetições exatas
                        Integer unico = min != null ? min : max;
                        min = unico;
                        max = unico;
                    }
                    boolean amrap = sr.path("amrap").isBoolean() && sr.path("amrap").asBoolean();
                    if (amrap) {
                        min = null; // AMRAP exclui as repetições (ValidadorTreino)
                        max = null;
                    }
                    ConteudoTreino.Tecnica tecnica = tecnica(sr);
                    ConteudoTreino.Carga carga = percentual(sr);
                    ConteudoTreino.Esforco esforco = esforco(sr, notas);
                    Integer quantidade = inteiro(sr, "quantidade", 1, MAX_SERIES);
                    for (int k = 0; k < (quantidade == null ? 1 : quantidade); k++) {
                        if (series.size() == MAX_SERIES) {
                            avisos.add(nome + ": só as " + MAX_SERIES + " primeiras séries entraram.");
                            break;
                        }
                        series.add(new ConteudoTreino.Serie(UUID.randomUUID(), texto(sr, "tipo", 30), min, max,
                                amrap ? Boolean.TRUE : null, carga, esforco, inteiro(sr, "descansoSegundos", 0, 3600),
                                tecnica, null, null));
                    }
                }
                String cadencia = texto(e, "cadencia", 15);
                exercicios.add(new ConteudoTreino.ExercicioPlano(UUID.randomUUID(), null, nome, null, null,
                        comNotas(texto(e, "observacao", 1000, avisos, "uma observação de exercício"), notas), true, "kg",
                        List.copyOf(series), cadencia != null && CADENCIA.matcher(cadencia).matches() ? cadencia : null,
                        inteiro(e, "isometriaSegundos", 1, 120), null));
                conjuntos.add(e.path("grupo"));
            }
            if (!exercicios.isEmpty()) {
                List<ConteudoTreino.Grupo> gruposDaSessao = conjugar(exercicios, conjuntos);
                sessoes.add(new ConteudoTreino.Sessao(UUID.randomUUID(), nomeSessao,
                        inteiro(s, "diaSemana", 1, 7), null, null, null, null, List.copyOf(exercicios), gruposDaSessao));
            }
        }
        return sessoes.isEmpty() ? null : new ConteudoTreino(null, null, List.copyOf(sessoes));
    }

    /**
     * Exercícios conjugados: os de mesmo "tipo" e "id" viram um grupo da sessão (e apontam para ele) quando estão um ao
     * lado do outro e no tamanho que a técnica aceita; senão ficam soltos, com o conjugado anotado na observação (nada se
     * perde e nada é inventado). A metodologia da consultoria é conferida depois, pelo {@code TiposDaMetodologia}.
     */
    private static List<ConteudoTreino.Grupo> conjugar(List<ConteudoTreino.ExercicioPlano> exercicios, List<JsonNode> conjuntos) {
        Map<String, List<Integer>> porConjunto = new java.util.LinkedHashMap<>();
        for (int i = 0; i < conjuntos.size(); i++) {
            String tipo = texto(conjuntos.get(i), "tipo");
            if (tipo != null) {
                String id = texto(conjuntos.get(i), "id");
                tipo = tipo.toUpperCase(java.util.Locale.ROOT);
                porConjunto.computeIfAbsent(("BI_SET".equals(tipo) ? ConteudoTreino.SUPERSET : tipo) + "|" + id,
                        k -> new ArrayList<>()).add(i);
            }
        }
        List<ConteudoTreino.Grupo> grupos = new ArrayList<>();
        porConjunto.forEach((chave, membros) -> {
            String tipo = chave.substring(0, chave.indexOf('|'));
            boolean juntos = membros.getLast() - membros.getFirst() + 1 == membros.size();
            if (!chave.endsWith("|null") && juntos && grupos.size() < 20
                    && ValidadorTreino.tamanhoDoGrupoServe(tipo, membros.size())) {
                Integer voltas = ConteudoTreino.CIRCUITO.equals(tipo)
                        ? inteiro(conjuntos.get(membros.getFirst()), "voltas", 1, ValidadorTreino.MAXIMO_DE_VOLTAS) : null;
                ConteudoTreino.Grupo grupo = new ConteudoTreino.Grupo(UUID.randomUUID(), tipo, null, voltas);
                grupos.add(grupo);
                membros.forEach(i -> exercicios.set(i, exercicios.get(i).comGrupoUid(grupo.uid())));
            } else {
                var combinacao = ConfiguracaoConsultoria.padrao().combinacao(tipo);
                Set<String> nota = Set.of("Conjugado no documento: " + (combinacao == null ? "sim" : combinacao.nome()) + ".");
                membros.forEach(i -> exercicios.set(i,
                        exercicios.get(i).comObservacao(comNotas(exercicios.get(i).observacao(), nota))));
            }
        });
        return List.copyOf(grupos);
    }

    /**
     * A técnica como a IA escreveu, sem os padrões da metodologia: quem a completa (ou a troca por texto na observação,
     * se a consultoria não a usa) é o {@code TiposDaMetodologia}, que conhece a metodologia.
     */
    private static ConteudoTreino.Tecnica tecnica(JsonNode serie) {
        String tipo = texto(serie, "tecnica");
        if (tipo == null) {
            return null;
        }
        Integer pausa = inteiro(serie, "pausaSegundos", 5, 600);
        return switch (tipo.toUpperCase(java.util.Locale.ROOT)) {
            case ConteudoTreino.REST_PAUSE -> ConteudoTreino.Tecnica.restPause(pausa, null, inteiro(serie, "pausas", 1, 5));
            case ConteudoTreino.CLUSTER -> ConteudoTreino.Tecnica.cluster(blocos(serie.path("blocos")), pausa, null);
            case ConteudoTreino.DROP_SET -> ConteudoTreino.Tecnica.dropSet(inteiro(serie, "quedas", 1, 5),
                    inteiro(serie, "reducaoPercentual", 5, 50), null, pausa);
            default -> null; // outra técnica: o texto da IA ficou na observação do exercício
        };
    }

    /** "% da WS" do documento (1 a 200); um valor só (ou só o máximo) vale como valor único; fora da faixa fica nulo. */
    private static ConteudoTreino.Carga percentual(JsonNode serie) {
        Integer min = inteiro(serie, "percentualMin", 1, 200);
        Integer max = inteiro(serie, "percentualMax", 1, 200);
        if (min == null) {
            min = max;
            max = null;
        }
        if (min == null) {
            return null;
        }
        return ConteudoTreino.Carga.percentual(ConteudoTreino.PERCENTUAL_WS, min, max != null && max >= min ? max : null);
    }

    /** RIR (0 a 10) ou RPE (1 a 10, de meio em meio); com os dois fica o RIR e o RPE vira nota do exercício. */
    private static ConteudoTreino.Esforco esforco(JsonNode serie, java.util.Set<String> notas) {
        Integer rir = inteiro(serie, "rir", 0, ConteudoTreino.Esforco.RIR_MAXIMO);
        BigDecimal rpe = decimal(serie, "rpe");
        if (rpe != null && (rpe.compareTo(BigDecimal.ONE) < 0 || rpe.compareTo(BigDecimal.TEN) > 0
                || rpe.remainder(new BigDecimal("0.5")).signum() != 0)) {
            rpe = null;
        }
        if (rir != null) {
            if (rpe != null) {
                notas.add("RPE no documento: " + rpe.stripTrailingZeros().toPlainString().replace('.', ',') + ".");
            }
            return ConteudoTreino.Esforco.deRir(rir);
        }
        return rpe == null ? null : new ConteudoTreino.Esforco(null, rpe);
    }

    /** Observação do exercício com as notas das séries no fim, no teto de 1000 caracteres do plano. */
    private static String comNotas(String observacao, java.util.Set<String> notas) {
        if (notas.isEmpty()) {
            return observacao;
        }
        String nota = String.join(" ", notas);
        String junta = observacao == null ? nota : observacao + " " + nota;
        return junta.length() > 1000 ? junta.substring(0, 1000).strip() : junta;
    }

    private static List<Integer> blocos(JsonNode no) {
        if (!no.isArray() || no.size() < 2 || no.size() > 10) {
            return null;
        }
        List<Integer> blocos = new ArrayList<>();
        for (JsonNode b : no) {
            BigDecimal v = b.isNumber() ? b.decimalValue() : null;
            if (v == null || v.stripTrailingZeros().scale() > 0 || v.intValue() < 1 || v.intValue() > 50) {
                return null;
            }
            blocos.add(v.intValue());
        }
        return List.copyOf(blocos);
    }

    private static ConteudoDieta dieta(JsonNode no, Avisos avisos) {
        List<ConteudoDieta.Refeicao> refeicoes = new ArrayList<>();
        for (JsonNode r : lista(no.path("refeicoes"), MAX_REFEICOES, avisos,
                "Dieta: só as " + MAX_REFEICOES + " primeiras refeições entraram.")) {
            String nomeRefeicao = texto(r, "nome", 80, avisos, "um nome de refeição");
            String rotulo = nomeRefeicao == null ? "Refeição" : nomeRefeicao;
            // Itens direto na refeição também valem: é como a IA responde quando não há opções.
            List<JsonNode> opcoesNo = r.path("opcoes").isArray()
                    ? lista(r.path("opcoes"), MAX_OPCOES, avisos, rotulo + ": só as " + MAX_OPCOES + " primeiras opções entraram.")
                    : List.of(r);
            List<ConteudoDieta.Opcao> opcoes = new ArrayList<>();
            for (JsonNode o : opcoesNo) {
                List<ConteudoDieta.Item> itens = new ArrayList<>();
                for (JsonNode it : lista(o.path("itens"), MAX_ITENS, avisos,
                        rotulo + ": só os " + MAX_ITENS + " primeiros itens de cada opção entraram.")) {
                    String nome = texto(it, "nome", 160, avisos, "um nome de alimento");
                    if (nome != null) {
                        itens.add(new ConteudoDieta.Item(UUID.randomUUID(), null, nome, decimal(it, "quantidade"),
                                unidade(texto(it, "unidade")), null, null, null, null, true));
                    }
                }
                if (!itens.isEmpty()) {
                    opcoes.add(new ConteudoDieta.Opcao(UUID.randomUUID(), String.valueOf((char) ('A' + opcoes.size())),
                            List.copyOf(itens)));
                }
            }
            String horario = texto(r, "horario", 5);
            if (!opcoes.isEmpty()) {
                refeicoes.add(new ConteudoDieta.Refeicao(UUID.randomUUID(), nomeRefeicao,
                        horario != null && HORARIO.matcher(horario).matches() ? horario : null, null,
                        List.copyOf(opcoes), texto(r, "modoDePreparo", ConteudoDieta.MODO_DE_PREPARO_MAXIMO, avisos,
                        "um modo de preparo")));
            }
        }
        List<ConteudoDieta.Suplemento> suplementos = new ArrayList<>();
        for (JsonNode s : lista(no.path("suplementos"), MAX_COMPLEMENTOS, avisos,
                "Dieta: só os " + MAX_COMPLEMENTOS + " primeiros suplementos entraram.")) {
            String nome = texto(s, "nome", 120, avisos, "um nome de suplemento");
            if (nome != null) {
                suplementos.add(new ConteudoDieta.Suplemento(UUID.randomUUID(), nome, texto(s, "dose", 120),
                        texto(s, "horario", 120), texto(s, "observacao", 500), null, null, null));
            }
        }
        List<ConteudoDieta.Ergogenico> medicacoes = new ArrayList<>();
        for (JsonNode m : lista(no.path("medicacoes"), MAX_COMPLEMENTOS, avisos,
                "Dieta: só as " + MAX_COMPLEMENTOS + " primeiras medicações entraram.")) {
            String nome = texto(m, "nome", 120, avisos, "um nome de medicação");
            if (nome != null) {
                medicacoes.add(new ConteudoDieta.Ergogenico(UUID.randomUUID(), nome, texto(m, "principioAtivo", 160),
                        texto(m, "concentracao", 40), texto(m, "dose", 120), texto(m, "horario", 120),
                        texto(m, "observacao", 500), null));
            }
        }
        // Só medicação ou suplemento também vale: o PDF pode trazer o protocolo sem refeição.
        return refeicoes.isEmpty() && suplementos.isEmpty() && medicacoes.isEmpty() ? null
                : new ConteudoDieta(null, null, null, List.copyOf(refeicoes), List.of(), null,
                        List.copyOf(suplementos), List.copyOf(medicacoes), agua(no), null);
    }

    /** Meta de água do documento: 0,1 a 20 L com até duas casas (o passo do editor é 0,25); qualquer outro valor fica nulo, sem arredondar. */
    private static BigDecimal agua(JsonNode no) {
        BigDecimal v = decimal(no, "aguaLitros");
        return v == null || v.compareTo(new BigDecimal("0.1")) < 0 || v.compareTo(BigDecimal.valueOf(20)) > 0
                || v.stripTrailingZeros().scale() > 2 ? null : v;
    }

    /** Formas longas comuns viram a sigla; outra acima de 5 letras fica nula (cortar gravaria "colhe", não inventamos). */
    private static String unidade(String u) {
        if (u == null) {
            return null;
        }
        String chave = u.toLowerCase(java.util.Locale.ROOT);
        return switch (chave) {
            case "grama", "gramas", "gr" -> "g";
            case "mililitro", "mililitros" -> "ml";
            case "unidade", "unidades", "und" -> "un";
            case "quilo", "quilos" -> "kg";
            default -> chave.length() <= 5 ? u : null;
        };
    }

    private static final java.util.regex.Pattern HORARIO = java.util.regex.Pattern.compile("([01]\\d|2[0-3]):[0-5]\\d");

    /** Os objetos da lista até o teto; o que passa dele sai e o grupo ganha o aviso. */
    private static List<JsonNode> lista(JsonNode no, int teto, Avisos avisos, String aviso) {
        List<JsonNode> itens = new ArrayList<>();
        if (no.isArray()) {
            for (JsonNode n : no) {
                if (!n.isObject()) {
                    continue;
                }
                if (itens.size() == teto) {
                    avisos.add(aviso);
                    break;
                }
                itens.add(n);
            }
        }
        return itens;
    }

    /** Texto limpo e cortado no tamanho do campo do plano; vazio vira nulo. */
    private static String texto(JsonNode no, String campo, int maximo) {
        String t = texto(no, campo);
        return t == null || t.length() <= maximo ? t : t.substring(0, maximo).strip();
    }

    /** Como {@link #texto(JsonNode, String, int)}, avisando (sem repetir o texto) quando o corte tirou algo. */
    private static String texto(JsonNode no, String campo, int maximo, Avisos avisos, String oque) {
        String t = texto(no, campo);
        if (t != null && t.length() > maximo) {
            avisos.add("Cortado por passar de " + maximo + " caracteres: " + oque + ".");
            return t.substring(0, maximo).strip();
        }
        return t;
    }

    private static Integer inteiro(JsonNode no, String campo, int min, int max) {
        BigDecimal v = decimal(no, campo);
        if (v == null || v.stripTrailingZeros().scale() > 0 || v.compareTo(BigDecimal.valueOf(max)) > 0) {
            return null;
        }
        int i = v.intValue();
        return i >= min ? i : null;
    }

    private static BigDecimal decimal(JsonNode no, String campo) {
        String t = texto(no, campo);
        if (t == null) {
            return null;
        }
        try {
            BigDecimal v = new BigDecimal(t.replace(',', '.'));
            return v.signum() < 0 || v.compareTo(BigDecimal.valueOf(100000)) > 0 ? null : v;
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
