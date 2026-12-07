package br.com.treinos.api.importacao;

import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.equipe.AcessoAtual;
import br.com.treinos.api.importacao.ImportacaoDtos.Colunas;
import br.com.treinos.api.importacao.ImportacaoDtos.Detalhe;
import br.com.treinos.api.importacao.ImportacaoDtos.Erro;
import br.com.treinos.api.importacao.ImportacaoDtos.Item;
import br.com.treinos.api.importacao.ImportacaoDtos.Pagina;
import br.com.treinos.api.importacao.ImportacaoDtos.Previa;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Exigir;
import br.com.treinos.api.web.Fuso;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.data.domain.PageRequest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Prévia não grava. A confirmação relê o arquivo, confere o hash e grava as linhas válidas numa transação. */
@Service
public class ImportacaoService {

    static final int PAGINA = 30;
    private static final int ERROS_NA_PREVIA = 200;
    /**
     * Teto da amostra das colunas: a tela mostra a planilha inteira para o mapeamento (com busca), até 1.000 linhas e
     * 20.000 células, o que vier primeiro; acima disso a resposta diz que cortou.
     */
    static final int LINHAS_DA_AMOSTRA = 1_000;
    static final int CELULAS_DA_AMOSTRA = 20_000;
    /** Texto de cada célula na amostra, cortado só para a tela (a prévia e a gravação leem o arquivo de novo). */
    static final int TEXTO_DA_AMOSTRA = 120;
    private static final Set<String> SENSIVEIS = Set.of("objetivo", "observacoes", "cpf", "cep", "logradouro", "numero",
            "complemento", "bairro", "cidade", "uf");
    private static final Map<String, String> PERMISSAO = Map.of(
            "alunos", "ALUNO_ALTERAR",
            "pesos", "ALUNO_SENSIVEL_ALTERAR",
            "exercicios", "BIBLIOTECA_ALTERAR",
            "alimentos", "BIBLIOTECA_ALTERAR",
            "suplementos", "BIBLIOTECA_ALTERAR",
            "outros", "ERGOGENICO_ALTERAR",
            // Também exige o financeiro ligado (exigir) e, para casar pelo CPF, ALUNO_SENSIVEL_LER (configuracao).
            "cobrancas", "FINANCEIRO_ALTERAR");
    private static final Map<String, List<String>> CAMPOS = Map.of(
            "alunos", List.of("nome", "email", "telefone", "cpf", "objetivo", "observacoes", "cep", "logradouro",
                    "numero", "complemento", "bairro", "cidade", "uf", "responsavel", "dias", "situacao", "nascimento", "sexo"),
            "pesos", List.of("aluno", "data", "peso", "observacao"),
            "exercicios", List.of("nome", "grupo", "equipamento", "modalidade", "video", "observacoes"),
            "alimentos", List.of("nome", "quantidade", "unidade", "kcal", "proteina", "carboidrato", "gordura",
                    "fibra", "gramas", "fonte", "fc", "fcc", "grupo"),
            "suplementos", List.of("nome", "marca", "categoria", "porcao", "porcoes", "sabores", "link", "cupom"),
            "outros", List.of("nome", "categoria", "principio", "concentracao", "apresentacao", "observacao"),
            "cobrancas", GravadorDeCobrancas.CAMPOS);
    private static final Map<String, List<String>> OBRIGATORIOS = Map.of(
            "alunos", List.of("nome"),
            "pesos", List.of("aluno", "data", "peso"),
            "exercicios", List.of("nome"),
            "alimentos", List.of("nome", "quantidade", "unidade", "kcal", "proteina", "carboidrato", "gordura"),
            "suplementos", List.of("nome", "marca"),
            "outros", List.of("nome"),
            "cobrancas", List.of("valor", "vencimento")); // e o e-mail ou o CPF do aluno (configuracao)

    /**
     * Destinos que só aparecem no histórico (lista, detalhe e erros): a planilha completa tem rotas próprias
     * ({@code importacao.completa}) e não passa pela prévia nem pela confirmação de uma aba daqui.
     */
    private static final Map<String, String> SO_NO_HISTORICO = Map.of("planilha-completa", "ALUNO_ALTERAR", "assistida", "ALUNO_ALTERAR");

    /** Cobranças também: duas confirmações do mesmo arquivo não passam juntas pela conferência dos pedidos já importados. */
    private static final Set<String> TRAVAM_A_CONSULTORIA = Set.of("alunos", "pesos", "cobrancas");

    private static final TypeReference<List<Erro>> TIPO_ERROS = new TypeReference<>() { };
    private static final TypeReference<LinkedHashMap<String, Object>> TIPO_MAPA = new TypeReference<>() { };

    private final ImportacaoRepository importacoes;
    private final GravadorDaImportacao gravador;
    private final GravadorDeCobrancas gravadorDeCobrancas;
    private final Auditoria auditoria;
    private final UsuarioRepository usuarios;
    private final JsonMapper json;
    private final ConsultoriaRepository consultorias;

    public ImportacaoService(ImportacaoRepository importacoes, GravadorDaImportacao gravador, GravadorDeCobrancas gravadorDeCobrancas,
                             Auditoria auditoria, UsuarioRepository usuarios, JsonMapper json, ConsultoriaRepository consultorias) {
        this.gravadorDeCobrancas = gravadorDeCobrancas;
        this.consultorias = consultorias;
        this.importacoes = importacoes;
        this.gravador = gravador;
        this.auditoria = auditoria;
        this.usuarios = usuarios;
        this.json = json;
    }

    /** Só lê: por qual trilha o arquivo entra (ver {@link ReconhecimentoDoArquivo}). */
    public ImportacaoDtos.Reconhecimento reconhecer(String nome, byte[] bytes) {
        return ReconhecimentoDoArquivo.reconhecer(nome, bytes);
    }

    /** {@code linhaPedida} nula: o servidor detecta o cabeçalho ({@link SugestaoDeColunas#detectarCabecalho}). */
    public Colunas colunas(String destino, String nome, byte[] bytes, int aba, Integer linhaPedida) {
        exigir(destino);
        if (linhaPedida != null) {
            conferirLinhaDoCabecalho(linhaPedida);
        }
        int linhaDoCabecalho = linhaPedida == null ? 1 : linhaPedida;
        var planilha = LeitorDePlanilha.ler(nome, bytes, aba, linhaDoCabecalho);
        if (linhaPedida == null) {
            linhaDoCabecalho = SugestaoDeColunas.detectarCabecalho(planilha.linhas(), destino);
            if (linhaDoCabecalho > 1) {
                // O separador do CSV sai da linha do cabeçalho. shortcut: título de CSV sem separador acima de um cabeçalho com
                // vírgula não é detectado (a primeira leitura usa a linha 1), quando incomodar o app pede a linha à mão.
                planilha = LeitorDePlanilha.ler(nome, bytes, aba, linhaDoCabecalho);
            }
        }
        List<String> colunas = new ArrayList<>();
        List<String> titulos = new ArrayList<>();
        int posicaoDoCabecalho = ConfiguracaoDaImportacao.posicaoDoCabecalho(planilha, linhaDoCabecalho);
        if (posicaoDoCabecalho >= 0) {
            var celulasDoCabecalho = planilha.linhas().get(posicaoDoCabecalho).celulas();
            for (int i = 0; i < celulasDoCabecalho.size(); i++) {
                String texto = celulasDoCabecalho.get(i).texto();
                titulos.add(texto == null ? "" : texto);
                colunas.add(texto == null || texto.isBlank() ? LeitorDePlanilha.letra(i) : texto);
            }
        } else {
            int largura = planilha.linhas().stream().mapToInt(l -> l.celulas().size()).max().orElse(0);
            for (int i = 0; i < largura; i++) {
                colunas.add(LeitorDePlanilha.letra(i));
            }
        }
        int primeira = posicaoDoCabecalho + 1;
        int teto = Math.min(LINHAS_DA_AMOSTRA, colunas.isEmpty() ? LINHAS_DA_AMOSTRA : CELULAS_DA_AMOSTRA / colunas.size());
        List<List<String>> amostra = new ArrayList<>();
        List<Integer> numeros = new ArrayList<>();
        List<List<Integer>> cortadas = new ArrayList<>();
        for (int l = primeira; l < planilha.linhas().size() && amostra.size() < teto; l++) {
            numeros.add(planilha.linhas().get(l).numero());
            var celulas = planilha.linhas().get(l).celulas();
            List<String> valores = new ArrayList<>(colunas.size());
            for (int i = 0; i < colunas.size(); i++) {
                String texto = i < celulas.size() ? LeitorDePlanilha.paraExibir(celulas.get(i), planilha.data1904()) : null;
                if (texto != null && texto.length() > TEXTO_DA_AMOSTRA) {
                    // Célula cortada na tela não se edita ali: o ajuste trocaria o texto inteiro pelo pedaço.
                    cortadas.add(List.of(amostra.size(), i));
                    texto = texto.substring(0, TEXTO_DA_AMOSTRA) + "…";
                }
                valores.add(texto == null ? "" : texto);
            }
            amostra.add(valores);
        }
        int linhas = planilha.linhas().size() - primeira;
        return new Colunas(planilha.abas(), planilha.aba(), colunas, linhas, amostra, numeros, amostra.size() < linhas, cortadas,
                linhaDoCabecalho, SugestaoDeColunas.sugerir(destino, titulos));
    }

    public Previa previa(UUID importador, String destino, String nome, byte[] bytes, String configuracao) {
        exigir(destino);
        ConfiguracaoDaImportacao config = configuracao(destino, configuracao);
        AjustesDaImportacao ajustes = ajustes(configuracao);
        var planilha = ajustes.aplicar(LeitorDePlanilha.ler(nome, bytes, config.aba(), config.linhaDoCabecalho()), config.linhaDoCabecalho());
        conferirTamanho(planilha, config);
        String hash = hash(bytes, destino, config, ajustes);
        var resultado = processar(destino, planilha, config, importador, false); // o importador é o responsável do aluno novo: a prévia confere o limite dele
        int mostrados = Math.min(ERROS_NA_PREVIA, resultado.erros().size());
        return new Previa(hash, resultado.linhas(), resultado.novos(), resultado.atualizados(),
                resultado.ignorados(), resultado.comErro(), resultado.erros().subList(0, mostrados),
                Math.max(0, resultado.comErro() - mostrados), resultado.amostra(), resultado.naoCasaram(),
                resultado.cobrancas().abertas(), resultado.cobrancas().pagas(), resultado.cobrancas().abertasVencidas(),
                resultado.cobrancas().abertasNaJanelaDeLembrete(), resultado.cobrancas().pausaAutomaticaLigada());
    }

    @Transactional
    public Detalhe confirmar(UsuarioAutenticado eu, String destino, String nome, byte[] bytes, String configuracao,
                             String hash) {
        exigir(destino);
        ConfiguracaoDaImportacao config = configuracao(destino, configuracao);
        AjustesDaImportacao ajustes = ajustes(configuracao);
        var planilha = ajustes.aplicar(LeitorDePlanilha.ler(nome, bytes, config.aba(), config.linhaDoCabecalho()), config.linhaDoCabecalho());
        conferirTamanho(planilha, config);
        String calculado = hash(bytes, destino, config, ajustes);
        if (hash == null || !MessageDigest.isEqual(calculado.getBytes(StandardCharsets.UTF_8),
                hash.getBytes(StandardCharsets.UTF_8))) {
            throw new ConflictException("Algo mudou desde a prévia. Gere a prévia de novo.", "PREVIA_DESATUALIZADA");
        }
        if (TRAVAM_A_CONSULTORIA.contains(destino)) {
            // Antes de ler alunos e contar vagas: duas confirmações na mesma consultoria não correm por CPF, e-mail ou vaga.
            // A prévia não passa por aqui (não tem transação e não grava).
            Exigir.existe(consultorias.travar(TenantContext.get()), () -> new NaoEncontradoException("Importação não encontrada."));
        }
        var resultado = processar(destino, planilha, config, eu.usuarioId(), true);
        String situacao = resultado.novos() + resultado.atualizados() + resultado.ignorados() == 0
                ? "FALHOU" : resultado.comErro() > 0 ? "CONCLUIDA_COM_ERROS" : "CONCLUIDA";
        Importacao gravada = importacoes.saveAndFlush(new Importacao(destino, nomeArquivo(nome, bytes), eu.usuarioId(),
                resultado.linhas(), resultado.novos(), resultado.atualizados(), resultado.ignorados(),
                resultado.comErro(), situacao, json.writeValueAsString(configJson(config)),
                json.writeValueAsString(resultado.erros())));
        auditoria.registrarEvento("IMPORTACAO_CONCLUIDA", "IMPORTACAO", gravada.getId(), resumo(destino));
        return detalhe(gravada, eu.usuarioId(), resultado.avisos());
    }

    private GravadorDaImportacao.Resultado processar(String destino, LeitorDePlanilha.Planilha planilha,
                                                    ConfiguracaoDaImportacao config, UUID usuarioId, boolean gravar) {
        return "cobrancas".equals(destino) ? gravadorDeCobrancas.processar(planilha, config, usuarioId, gravar)
                : gravador.processar(destino, planilha, config, usuarioId, gravar);
    }

    /** Tipo do arquivo no filtro do histórico: só a extensão fica gravada (o nome do arquivo não é guardado, LGPD). */
    public enum TipoDeArquivo { XLSX, CSV }

    /** Situação gravada na importação (coluna texto com o nome da constante). */
    public enum SituacaoDaImportacao {
        CONCLUIDA, CONCLUIDA_COM_ERROS, FALHOU;

        /** Todas, para a consulta sem filtro de situação. */
        public static List<String> todas() {
            return java.util.Arrays.stream(values()).map(Enum::name).toList();
        }
    }

    /**
     * Histórico paginado, mais novas primeiro, só dos destinos que o perfil vê. Filtros opcionais, "ou" dentro do mesmo
     * parâmetro e "e" entre eles: {@code destino} e {@code situacao} repetíveis ({@code ?a=1&a=2} ou {@code ?a=1,2}, até
     * {@value br.com.treinos.api.web.FiltrosDeLista#MAXIMO_VALORES}), {@code arquivo} ({@code xlsx} ou {@code csv}, a
     * extensão gravada) e período {@code de}/{@code ate} pela data da importação (dias de Brasília, cada ponta opcional).
     * Valor desconhecido ou acima do teto = 400 {@code FILTRO_INVALIDO}; destino que o perfil não vê = 403; período
     * invertido = 400 {@code PERIODO_INVALIDO}. O {@code total} conta o filtro inteiro.
     */
    @Transactional(readOnly = true)
    public Pagina listar(List<String> destino, List<String> situacao, String arquivo, java.time.LocalDate de,
                         java.time.LocalDate ate, int pagina) {
        List<String> destinos = br.com.treinos.api.web.FiltrosDeLista.valores(destino, "destino");
        for (String d : destinos) {
            if (!PERMISSAO.containsKey(d) && !SO_NO_HISTORICO.containsKey(d)) {
                throw br.com.treinos.api.web.FiltrosDeLista.invalido("destino");
            }
        }
        Set<SituacaoDaImportacao> situacoes = br.com.treinos.api.web.FiltrosDeLista.enums(SituacaoDaImportacao.class,
                situacao, "situacao");
        TipoDeArquivo tipo = br.com.treinos.api.web.FiltrosDeLista.umEnum(TipoDeArquivo.class, arquivo, "arquivo");
        br.com.treinos.api.web.FiltrosDeLista.exigirPeriodoNaFaixa(de, ate, 0, "PERIODO_INVALIDO");
        List<String> visiveis = visiveis();
        if (!visiveis.containsAll(destinos)) {
            throw new AccessDeniedException("Seu perfil não permite esta ação.");
        }
        if (visiveis.isEmpty()) {
            return new Pagina(List.of(), 0, 0);
        }
        java.time.Instant inicio = de == null ? java.time.Instant.EPOCH : de.atStartOfDay(Fuso.BRASILIA).toInstant();
        java.time.Instant fim = ate == null ? java.time.Instant.parse("9999-12-31T00:00:00Z")
                : ate.plusDays(1).atStartOfDay(Fuso.BRASILIA).toInstant();
        var paginaDados = importacoes.buscar(destinos.isEmpty() ? visiveis : destinos,
                situacoes.isEmpty() ? SituacaoDaImportacao.todas() : situacoes.stream().map(Enum::name).toList(),
                tipo == null ? "" : "." + tipo.name().toLowerCase(java.util.Locale.ROOT), inicio, fim,
                PageRequest.of(Math.max(0, pagina), PAGINA));
        List<Item> itens = paginaDados.getContent().stream().map(i -> new Item(i.getId(), i.getNomeArquivo(),
                i.getDestino(), nomeDe(i.getUsuarioId()), i.getCriadoEm(), i.getLinhas(), i.getSituacao())).toList();
        return new Pagina(itens, paginaDados.getTotalElements(), Math.max(0, pagina));
    }

    @Transactional(readOnly = true)
    public Detalhe detalhe(UUID id) {
        // shortcut: os avisos não ficam gravados (só a resposta da confirmação os traz); coluna jsonb na importacao se o histórico precisar deles.
        return detalhe(buscarVisivel(id), null, List.of());
    }

    @Transactional(readOnly = true)
    public byte[] errosCsv(UUID id) {
        Importacao importacao = buscarVisivel(id);
        StringBuilder csv = new StringBuilder("\uFEFFLinha;Campo;Motivo\n");
        for (Erro erro : erros(importacao)) {
            csv.append(erro.linha()).append(';').append(celula(erro.campo())).append(';').append(celula(erro.motivo())).append('\n');
        }
        return csv.toString().getBytes(StandardCharsets.UTF_8);
    }

    private Detalhe detalhe(Importacao importacao, UUID usuarioConhecido, List<Erro> avisos) {
        Map<String, Object> config = json.readValue(importacao.getConfiguracao(), TIPO_MAPA);
        return new Detalhe(importacao.getId(), importacao.getNomeArquivo(), importacao.getDestino(),
                nomeDe(usuarioConhecido != null ? usuarioConhecido : importacao.getUsuarioId()),
                importacao.getCriadoEm(), importacao.getLinhas(), importacao.getNovos(), importacao.getAtualizados(),
                importacao.getIgnorados(), importacao.getComErro(), importacao.getSituacao(), config, erros(importacao), avisos);
    }

    private List<Erro> erros(Importacao importacao) {
        return json.readValue(importacao.getErros(), TIPO_ERROS);
    }

    private Importacao buscarVisivel(UUID id) {
        Importacao importacao = importacoes.findById(id)
                .orElseThrow(() -> new NaoEncontradoException("Importação não encontrada."));
        if (!visiveis().contains(importacao.getDestino())) {
            throw new NaoEncontradoException("Importação não encontrada.");
        }
        return importacao;
    }

    private void exigir(String destino) {
        String permissao = PERMISSAO.get(destino);
        if (permissao == null) {
            throw new NaoEncontradoException("Importação não encontrada.");
        }
        if ("cobrancas".equals(destino)) {
            gravadorDeCobrancas.exigirLigado(); // 503 antes do 403, como as rotas do financeiro
        }
        AcessoAtual.exigir(permissao);
    }

    private List<String> visiveis() {
        List<String> destinos = new ArrayList<>();
        PERMISSAO.forEach((destino, permissao) -> {
            if (AcessoAtual.pode(permissao) && !destinos.contains(destino)) {
                destinos.add(destino);
            }
        });
        SO_NO_HISTORICO.forEach((destino, permissao) -> {
            if (AcessoAtual.pode(permissao)) {
                destinos.add(destino);
            }
        });
        return destinos;
    }

    private ConfiguracaoDaImportacao configuracao(String destino, String texto) {
        JsonNode no;
        try {
            no = json.readTree(texto == null ? "" : texto);
        } catch (RuntimeException e) {
            throw new ValidacaoException("A configuração da importação é inválida.", "ARQUIVO_INVALIDO", List.of());
        }
        if (no == null || !no.isObject()) {
            throw new ValidacaoException("A configuração da importação é inválida.", "ARQUIVO_INVALIDO", List.of());
        }
        int aba = no.path("aba").asInt(0);
        JsonNode linha = no.path("linhaDoCabecalho");
        if (!linha.isIntegralNumber()) {
            throw new ValidacaoException("Informe a linha do cabeçalho (0 se não houver).", "ARQUIVO_INVALIDO", List.of());
        }
        int linhaDoCabecalho = linha.asInt();
        conferirLinhaDoCabecalho(linhaDoCabecalho);
        String chave = no.path("chave").asString("");
        String existentes = no.path("existentes").asString("");
        if (!chaves(destino).contains(chave)) {
            throw new ValidacaoException("Escolha a chave da importação.", "ARQUIVO_INVALIDO", List.of());
        }
        if (!existentesDe(destino).contains(existentes)) {
            throw new ValidacaoException("Escolha o que fazer com o que já existe.", "ARQUIVO_INVALIDO", List.of());
        }
        Map<String, Integer> mapeamento = new LinkedHashMap<>();
        JsonNode mapa = no.path("mapeamento");
        if (mapa.isObject()) {
            for (var entrada : mapa.properties()) {
                String campo = entrada.getKey();
                if (!CAMPOS.get(destino).contains(campo)) {
                    throw new ValidacaoException("Campo desconhecido.", "ARQUIVO_INVALIDO", List.of());
                }
                JsonNode valor = entrada.getValue();
                if (valor == null || valor.isNull()) {
                    continue;
                }
                if (!valor.isNumber() || valor.asInt() < 0) {
                    throw new ValidacaoException("Coluna inválida.", "ARQUIVO_INVALIDO", List.of());
                }
                mapeamento.put(campo, valor.asInt());
            }
        }
        // Cobranças só leem o CPF (para casar o aluno): basta ver dado sensível. Os outros destinos gravam: precisam alterar.
        String sensivel = "cobrancas".equals(destino) ? "ALUNO_SENSIVEL_LER" : "ALUNO_SENSIVEL_ALTERAR";
        if (SENSIVEIS.stream().anyMatch(mapeamento::containsKey) && !AcessoAtual.pode(sensivel)) {
            throw new AccessDeniedException("Seu perfil não permite esta ação.");
        }
        if ("cobrancas".equals(destino) && !mapeamento.containsKey("email") && !mapeamento.containsKey("cpf")) {
            throw new ValidacaoException("Informe a coluna do e-mail ou do CPF do aluno.", "ARQUIVO_INVALIDO", List.of());
        }
        List<String> obrigatorios = new ArrayList<>(OBRIGATORIOS.get(destino));
        if ("alunos".equals(destino) && !obrigatorios.contains(chave)) {
            obrigatorios.add(chave);
        }
        for (String campo : obrigatorios) {
            if (!mapeamento.containsKey(campo)) {
                throw new ValidacaoException("Informe a coluna do campo obrigatório.", "ARQUIVO_INVALIDO", List.of());
            }
        }
        return new ConfiguracaoDaImportacao(aba, linhaDoCabecalho, chave, existentes, mapeamento);
    }

    /** Os ajustes da tabela que vêm na mesma configuração (já conferida como JSON por `configuracao`). */
    private AjustesDaImportacao ajustes(String texto) {
        return AjustesDaImportacao.ler(json.readTree(texto == null ? "" : texto));
    }

    /** 0 (sem cabeçalho) ou o número da linha no arquivo, até o teto; vale na leitura das colunas e na configuração. */
    private static void conferirLinhaDoCabecalho(int linhaDoCabecalho) {
        if (linhaDoCabecalho < 0 || linhaDoCabecalho > ConfiguracaoDaImportacao.LINHA_DO_CABECALHO_MAXIMA) {
            throw new ValidacaoException("A linha do cabeçalho deve ser de 0 a "
                    + ConfiguracaoDaImportacao.LINHA_DO_CABECALHO_MAXIMA + ".", "ARQUIVO_INVALIDO", List.of());
        }
    }

    private static void conferirTamanho(LeitorDePlanilha.Planilha planilha, ConfiguracaoDaImportacao config) {
        int dados = planilha.linhas().size() - ConfiguracaoDaImportacao.primeiraDeDados(planilha, config.linhaDoCabecalho());
        if (dados <= 0) {
            throw new ValidacaoException("O arquivo não tem linhas para importar.", "ARQUIVO_INVALIDO", List.of());
        }
        if (dados > 5000) {
            throw new ValidacaoException("O arquivo passa de 5.000 linhas.", "ARQUIVO_INVALIDO", List.of());
        }
    }

    private static Set<String> chaves(String destino) {
        return switch (destino) {
            case "alunos", "pesos" -> Set.of("email", "cpf", "nome");
            case "suplementos" -> Set.of("nome_marca");
            case "cobrancas" -> Set.of("email_cpf"); // fixa: o e-mail e, sem ele, o CPF
            default -> Set.of("nome");
        };
    }

    private static Set<String> existentesDe(String destino) {
        return switch (destino) {
            case "pesos" -> Set.of("IGNORAR", "SUBSTITUIR");
            case "cobrancas" -> Set.of("IGNORAR"); // nenhuma linha mexe em cobrança que já existe
            default -> Set.of("IGNORAR", "COMPLETAR", "ATUALIZAR");
        };
    }

    /** Arquivo, configuração e ajustes da tabela: mudar qualquer um invalida a prévia. */
    private static String hash(byte[] bytes, String destino, ConfiguracaoDaImportacao config, AjustesDaImportacao ajustes) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            md.update(bytes);
            md.update(canonico(destino, config).getBytes(StandardCharsets.UTF_8));
            md.update("ajustes\n".getBytes(StandardCharsets.UTF_8));
            md.update(ajustes.canonico().getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(md.digest());
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 indisponível.", e);
        }
    }

    private static String canonico(String destino, ConfiguracaoDaImportacao config) {
        StringBuilder s = new StringBuilder();
        s.append(destino).append('\n').append(config.aba()).append('\n').append(config.linhaDoCabecalho()).append('\n')
                .append(config.chave()).append('\n').append(config.existentes()).append('\n');
        config.mapeamento().entrySet().stream().sorted(Map.Entry.comparingByKey())
                .forEach(e -> s.append(e.getKey()).append('=').append(e.getValue()).append('\n'));
        return s.toString();
    }

    private static Map<String, Object> configJson(ConfiguracaoDaImportacao config) {
        Map<String, Object> mapa = new LinkedHashMap<>();
        mapa.put("aba", config.aba());
        mapa.put("linhaDoCabecalho", config.linhaDoCabecalho());
        mapa.put("chave", config.chave());
        mapa.put("existentes", config.existentes());
        mapa.put("mapeamento", config.mapeamento());
        return mapa;
    }

    /**
     * Só a extensão fica gravada: o nome do arquivo pode ter o nome de uma pessoa (LGPD). Segue a decisão do leitor:
     * ".xlsx" pela extensão ou pelo conteúdo zipado, ".csv" no resto.
     */
    private static String nomeArquivo(String nome, byte[] bytes) {
        String limpo = nome == null ? "" : nome.toLowerCase(java.util.Locale.ROOT).trim();
        boolean zip = bytes != null && bytes.length >= 2 && bytes[0] == 'P' && bytes[1] == 'K';
        return limpo.endsWith(".xlsx") || zip ? ".xlsx" : ".csv";
    }

    private String nomeDe(UUID usuarioId) {
        return usuarios.findById(usuarioId).map(u -> u.getNome()).orElse("—");
    }

    private static String resumo(String destino) {
        return switch (destino) {
            case "alunos" -> "Importou dados de alunos.";
            case "pesos" -> "Importou dados de pesos.";
            case "exercicios" -> "Importou dados de exercícios.";
            case "alimentos" -> "Importou dados de alimentos.";
            case "suplementos" -> "Importou dados de suplementos.";
            case "outros" -> "Importou dados de outros.";
            case "cobrancas" -> "Importou dados de cobranças.";
            default -> "Importou dados.";
        };
    }

    private static String celula(String texto) {
        String t = texto == null ? "" : texto;
        if (!t.isEmpty() && "=+-@".indexOf(t.charAt(0)) >= 0) {
            t = "'" + t;
        }
        if (t.contains(";") || t.contains("\"") || t.contains("\n")) {
            return "\"" + t.replace("\"", "\"\"") + "\"";
        }
        return t;
    }
}
