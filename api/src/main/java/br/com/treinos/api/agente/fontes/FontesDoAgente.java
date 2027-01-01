package br.com.treinos.api.agente.fontes;

import br.com.plataforma.comum.web.ApiError;
import br.com.plataforma.comum.web.ConflictException;
import br.com.treinos.api.agente.AgenteDtos;
import br.com.treinos.api.agente.AgenteProperties;
import br.com.treinos.api.agente.CreditosDoAgente;
import br.com.treinos.api.agente.CustoDoAgente;
import br.com.treinos.api.agente.SuspensaoDoAgente;
import br.com.treinos.api.agente.UsoDoProvedor;
import br.com.treinos.api.agente.ferramentas.ContextoDoAgente;
import br.com.treinos.api.agente.fontes.AgenteFonte.Situacao;
import br.com.treinos.api.agente.fontes.AgenteFonte.Tarefa;
import br.com.treinos.api.agente.fontes.AgenteFonte.Tipo;
import br.com.treinos.api.agente.metodo.AgenteSugestao;
import br.com.treinos.api.agente.metodo.AgenteSugestaoRepository;
import br.com.treinos.api.auditoria.Auditoria;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.importacao.assistida.ia.ConfiguracaoIaImportacao;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.NaoEncontradoException;
import br.com.treinos.api.web.ValidacaoException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;
import java.util.UUID;
import java.util.function.UnaryOperator;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * As fontes do treinador (A1): envio, lista, correção e exclusão. O texto de PDF, Word, planilha e texto colado é extraído e limpo
 * aqui mesmo e os bytes nunca são gravados; imagem e PDF escaneado ficam guardados só até a leitura em segundo plano
 * ({@link ProcessadorDasFontes}). A auditoria nunca leva conteúdo nem nome do arquivo.
 */
@Service
public class FontesDoAgente {

    static final int FONTES_MAXIMAS = 100;
    static final long CARACTERES_NO_TOTAL = 3_000_000;
    static final int CARACTERES_POR_FONTE = 200_000;
    /** Fontes com leitura ou resumo ainda por fazer: o "20 por vez". */
    static final int EM_ANDAMENTO = 20;
    static final int NOME_MAXIMO = 120;
    /** Acima disso o nome ou o título nem é limpo. */
    private static final int LINHA_BRUTA_MAXIMA = 1000;

    private final AgenteFonteRepository fontes;
    private final AgenteFonteTrechoRepository trechos;
    private final AgenteFonteArquivoRepository arquivos;
    private final ConsultoriaRepository consultorias;
    private final UsuarioRepository usuarios;
    private final CreditosDoAgente creditos;
    private final AgenteProperties propriedades;
    private final ConfiguracaoIaImportacao envio;
    private final Auditoria auditoria;
    private final JsonMapper json;
    private final SuspensaoDoAgente suspensao;
    private final AgenteSugestaoRepository sugestoes;
    private final TransactionTemplate transacao;

    public FontesDoAgente(AgenteFonteRepository fontes, AgenteFonteTrechoRepository trechos, AgenteFonteArquivoRepository arquivos,
                          ConsultoriaRepository consultorias, UsuarioRepository usuarios, CreditosDoAgente creditos,
                          AgenteProperties propriedades, ConfiguracaoIaImportacao envio, Auditoria auditoria, JsonMapper json,
                          SuspensaoDoAgente suspensao, AgenteSugestaoRepository sugestoes,
                          PlatformTransactionManager transacoes) {
        this.sugestoes = sugestoes;
        this.fontes = fontes;
        this.trechos = trechos;
        this.arquivos = arquivos;
        this.consultorias = consultorias;
        this.usuarios = usuarios;
        this.creditos = creditos;
        this.propriedades = propriedades;
        this.envio = envio;
        this.auditoria = auditoria;
        this.json = json;
        this.suspensao = suspensao;
        this.transacao = new TransactionTemplate(transacoes);
    }

    /** Sem gravar nada: o que este arquivo vai pedir antes de ser enviado. */
    public FontesDtos.Previsao prever(String nomeDoArquivo, byte[] bytes) {
        LeitorDaFonte.Lida lida = LeitorDaFonte.ler(nomeDoArquivo, bytes);
        long previstos = lida.precisaDoProvedor() ? creditosDeLeitura(lida) + 1
                : creditosDeResumo(lida.partes().stream().mapToInt(p -> p.texto().length()).sum());
        return new FontesDtos.Previsao(lida.tipo(), lida.precisaDoProvedor(), lida.paginas(), previstos,
                creditos.saldo().disponivelTotal(), !lida.precisaDoProvedor() || envio.isEnviarArquivoAoProvedor());
    }

    public FontesDtos.Fonte enviarArquivo(UUID pedidoId, String nomeDoArquivo, byte[] bytes, boolean possoUsar, FontesDtos.Usos usos,
                                          UUID usuarioId) {
        confirmado(possoUsar);
        naoSuspenso(usuarioId);
        var repetido = repetido(pedidoId);
        if (repetido != null) return repetido;
        LeitorDaFonte.Lida lida = LeitorDaFonte.ler(nomeDoArquivo, bytes);
        if (lida.precisaDoProvedor()) {
            if (!envio.isEnviarArquivoAoProvedor()) {
                throw LeitorDaFonte.recusa("FONTE_LEITURA_DE_IMAGEM_DESLIGADA",
                        "A leitura de imagem e de PDF escaneado está desligada. Envie um arquivo com texto ou cole o texto.");
            }
            if (creditos.saldo().disponivelTotal() < creditosDeLeitura(lida)) {
                throw new ConflictException("Seus créditos de IA não bastam para ler este arquivo.", "CREDITOS_IA_ESGOTADOS");
            }
        }
        String nome = nomeDoArquivo == null ? "" : nomeDoArquivo.replaceAll(".*[/\\\\]", "").replaceAll("\\.[A-Za-z0-9]{1,5}$", "")
                .replace('_', ' ');
        return gravar(pedidoId, nome, lida, usos, usuarioId);
    }

    public FontesDtos.Fonte enviarTexto(FontesDtos.TextoRequest r, UUID usuarioId) {
        confirmado(r.possoUsar());
        naoSuspenso(usuarioId);
        var repetido = repetido(r.pedidoId());
        if (repetido != null) return repetido;
        if (r.texto() == null || r.texto().isBlank()) throw invalido("texto", "Cole o texto.");
        if (r.texto().length() > CARACTERES_POR_FONTE) throw grande();
        var lida = new LeitorDaFonte.Lida(Tipo.TEXTO, null, List.of(new LimpezaDaFonte.Parte(null, null, r.texto())), null, null);
        return gravar(r.pedidoId(), r.nome() == null ? "" : r.nome(), lida,
                new FontesDtos.Usos(r.usarEmTreinos(), r.usarEmDietas(), r.usarEmPosts()), usuarioId);
    }

    @Transactional(readOnly = true)
    public List<FontesDtos.Fonte> listar() {
        Map<UUID, Integer> bloqueados = trechos.bloqueadosPorFonte().stream()
                .collect(Collectors.toMap(l -> (UUID) l[0], l -> ((Number) l[1]).intValue()));
        Map<UUID, String> quem = new java.util.HashMap<>();
        return fontes.findAllByOrderByEnviadaEmDesc().stream()
                .map(f -> visao(f, bloqueados.getOrDefault(f.id, 0), quem.computeIfAbsent(f.confirmadoPor, this::nomeDe))).toList();
    }

    @Transactional(readOnly = true)
    public FontesDtos.Detalhe detalhar(UUID id) {
        AgenteFonte f = fonte(id);
        var lidos = trechos.findByFonteIdOrderByOrdemAsc(id);
        return new FontesDtos.Detalhe(visao(f, (int) lidos.stream().filter(t -> t.bloqueado).count(), nomeDe(f.confirmadoPor)),
                json.readValue(f.ocultado, new TypeReference<Map<String, Integer>>() {
                }), lista(f.nomesAConferir), lidos.stream().map(FontesDoAgente::visao).toList());
    }

    @Transactional
    public FontesDtos.Fonte alterar(UUID id, FontesDtos.AlterarRequest r) {
        AgenteFonte f = fonte(id);
        mesmaVersao(f.versao, r.versao());
        if (r.nome() != null && r.nome().length() > LINHA_BRUTA_MAXIMA) {
            throw invalido("nome", "Escreva de 1 a " + NOME_MAXIMO + " caracteres.");
        }
        LimpezaDaFonte limpeza = limpeza();
        String nome = limpeza.limpar(r.nome(), new LinkedHashMap<>()).replace('\n', ' ');
        if (nome.isEmpty() || nome.length() > NOME_MAXIMO) throw invalido("nome", "Escreva de 1 a " + NOME_MAXIMO + " caracteres.");
        f.nome = nome;
        f.ligada = r.ligada();
        f.usarEmTreinos = r.usarEmTreinos();
        f.usarEmDietas = r.usarEmDietas();
        f.usarEmPosts = r.usarEmPosts();
        auditoria.registrarEvento("AGENTE_FONTE_ALTERADA", "AGENTE_FONTE", id, "Alterou uma fonte do assistente.");
        fontes.flush(); // a resposta leva a versão nova
        return visao(f, (int) trechos.findByFonteIdOrderByOrdemAsc(id).stream().filter(t -> t.bloqueado).count(),
                nomeDe(f.confirmadoPor));
    }

    /** O texto corrigido à mão passa pela mesma limpeza e é marcado de novo. */
    @Transactional
    public FontesDtos.Trecho corrigir(UUID fonteId, UUID trechoId, FontesDtos.TrechoRequest r) {
        consultorias.travar(TenantContext.get());
        AgenteFonte f = fonte(fonteId);
        var lidos = trechos.findByFonteIdOrderByOrdemAsc(fonteId);
        AgenteFonteTrecho t = lidos.stream().filter(x -> x.id.equals(trechoId)).findFirst()
                .orElseThrow(() -> new NaoEncontradoException("Trecho não encontrado."));
        mesmaVersao(t.versao, r.versao());
        if (r.texto() != null && r.texto().length() > 2 * LimpezaDaFonte.TRECHO_MAXIMO) {
            throw invalido("texto", "Escreva de 1 a " + LimpezaDaFonte.TRECHO_MAXIMO + " caracteres.");
        }
        if (r.titulo() != null && r.titulo().length() > LINHA_BRUTA_MAXIMA) {
            throw invalido("titulo", "O título pode ter no máximo " + LimpezaDaFonte.TITULO_MAXIMO + " caracteres.");
        }
        LimpezaDaFonte limpeza = limpeza();
        Map<String, Integer> ocultado = json.readValue(f.ocultado, new TypeReference<LinkedHashMap<String, Integer>>() {
        });
        String titulo = limpeza.limpar(r.titulo(), ocultado).replace('\n', ' ');
        String texto = limpeza.limpar(r.texto(), ocultado);
        if (texto.isEmpty() || texto.length() > LimpezaDaFonte.TRECHO_MAXIMO) {
            throw invalido("texto", "Escreva de 1 a " + LimpezaDaFonte.TRECHO_MAXIMO + " caracteres.");
        }
        if (titulo.length() > LimpezaDaFonte.TITULO_MAXIMO) {
            throw invalido("titulo", "O título pode ter no máximo " + LimpezaDaFonte.TITULO_MAXIMO + " caracteres.");
        }
        int caracteres = f.caracteres - t.texto.length() + texto.length();
        if (texto.length() > t.texto.length()) {
            if (caracteres > CARACTERES_POR_FONTE) throw grande();
            conferirTotal(texto.length() - t.texto.length());
        }
        t.escrever(titulo.isEmpty() ? null : titulo, texto);
        f.caracteres = caracteres;
        f.ocultado = json.writeValueAsString(ocultado);
        Set<String> aConferir = new TreeSet<>();
        lidos.forEach(x -> limpeza.marcarPrimeirosNomes(x.titulo == null ? x.texto : x.titulo + "\n" + x.texto, aConferir));
        f.nomesAConferir = json.writeValueAsString(aConferir);
        auditoria.registrarEvento("AGENTE_FONTE_ALTERADA", "AGENTE_FONTE", fonteId, "Corrigiu o texto de uma fonte do assistente.");
        fontes.flush();
        return visao(t);
    }

    @Transactional
    public void excluir(UUID id) {
        consultorias.travar(TenantContext.get()); // a mesma trava da leitura, que grava as sugestões
        fontes.delete(fonte(id));
        sugestoes.deleteByFonteIdAndSituacao(id, AgenteSugestao.Situacao.PENDENTE); // a recusada fica, para não voltar
        auditoria.registrarEvento("AGENTE_FONTE_EXCLUIDA", "AGENTE_FONTE", id, "Excluiu uma fonte do assistente.");
    }

    /** As citações de uma resposta com o que há hoje de cada trecho citado (fonte excluída = só o número). */
    @Transactional(readOnly = true)
    public List<AgenteDtos.Citacao> citacoes(List<ContextoDoAgente.Citavel> citadas) {
        if (citadas.isEmpty()) return List.of();
        Map<UUID, AgenteFonteTrecho> lidos = trechos.findAllById(citadas.stream().map(ContextoDoAgente.Citavel::trechoId).toList())
                .stream().collect(Collectors.toMap(t -> t.id, t -> t));
        Map<UUID, AgenteFonte> de = fontes.findAllById(citadas.stream().map(ContextoDoAgente.Citavel::fonteId).toList())
                .stream().collect(Collectors.toMap(x -> x.id, x -> x));
        List<AgenteDtos.Citacao> citacoes = new ArrayList<>();
        for (var citada : citadas) {
            AgenteFonteTrecho t = lidos.get(citada.trechoId());
            AgenteFonte x = t == null ? null : de.get(t.fonteId);
            int numero = citacoes.size() + 1;
            citacoes.add(x == null ? new AgenteDtos.Citacao(numero, null, null, null, null, null)
                    : new AgenteDtos.Citacao(numero, x.id, t.id, x.nome, t.titulo, t.pagina));
        }
        return citacoes;
    }

    /** O nome atual de cada fonte que ainda existe. */
    @Transactional(readOnly = true)
    public Map<UUID, String> nomes(Collection<UUID> ids) {
        return fontes.findAllById(ids).stream().collect(Collectors.toMap(f -> f.id, f -> f.nome));
    }

    /** A limpeza das fontes para texto que vai ao provedor sem virar fonte (os posts que o Over lê para aprender). */
    public UnaryOperator<String> semDadoPessoal() {
        LimpezaDaFonte limpeza = limpeza();
        return texto -> limpeza.limpar(texto, new LinkedHashMap<>());
    }

    // ---------- o que o processador também usa ----------

    LimpezaDaFonte limpeza() {
        return new LimpezaDaFonte(fontes.nomesDeAlunos());
    }

    long creditosDeResumo(int caracteres) {
        return CustoDoAgente.creditos(new UsoDoProvedor(caracteres / 4 + 300, 600, 0, 0), propriedades);
    }

    /** Estimativa do plano: imagem 2, escaneado 1 por página. */
    static long creditosDeLeitura(LeitorDaFonte.Lida lida) {
        return lida.tipo() == Tipo.IMAGEM ? 2 : lida.paginas();
    }

    /** Texto de uma fonte já limpo e dividido, pronto para gravar. */
    record Preparado(List<LimpezaDaFonte.Parte> trechos, int caracteres, Map<String, Integer> ocultado, Set<String> aConferir) {
        @Override
        public String toString() {
            return "Preparado[" + caracteres + "]";
        }
    }

    /**
     * Limpa e divide. Sem banco: roda fora da transação e da trava da consultoria.
     *
     * @throws ValidacaoException {@code FONTE_ILEGIVEL} sem texto, {@code FONTE_GRANDE_DEMAIS}
     */
    static Preparado preparar(Tipo tipo, List<LimpezaDaFonte.Parte> partes, LimpezaDaFonte limpeza, Map<String, Integer> ocultado) {
        // pelo tamanho bruto, antes de limpar: o que passa do teto nem gasta processador
        if (partes.stream().mapToLong(p -> p.texto().length()).sum() > CARACTERES_POR_FONTE) throw grande();
        boolean juntar = tipo == Tipo.DOCX || tipo == Tipo.TEXTO;
        List<LimpezaDaFonte.Parte> limpas = partes.stream().map(p -> new LimpezaDaFonte.Parte(p.pagina(),
                p.titulo() == null ? null : limpeza.limpar(p.titulo(), ocultado), limpeza.limpar(p.texto(), ocultado))).toList();
        List<LimpezaDaFonte.Parte> divididas = LimpezaDaFonte.dividir(limpas, juntar);
        if (divididas.isEmpty()) throw LeitorDaFonte.recusa("FONTE_ILEGIVEL", "Não achamos texto neste material.");
        int caracteres = divididas.stream().mapToInt(p -> p.texto().length()).sum();
        if (caracteres > CARACTERES_POR_FONTE) throw grande();
        Set<String> aConferir = new TreeSet<>();
        divididas.forEach(p -> limpeza.marcarPrimeirosNomes(p.titulo() == null ? p.texto() : p.titulo() + "\n" + p.texto(), aConferir));
        return new Preparado(divididas, caracteres, ocultado, aConferir);
    }

    /**
     * Grava os trechos de uma fonte ainda sem eles; chamar dentro de transação, com a consultoria travada.
     *
     * @throws ConflictException {@code FONTE_LIMITE_DE_CARACTERES}
     */
    void gravarTexto(AgenteFonte f, Preparado texto) {
        conferirTotal(texto.caracteres());
        List<AgenteFonteTrecho> novos = new ArrayList<>();
        for (var p : texto.trechos()) {
            novos.add(new AgenteFonteTrecho(f.id, novos.size() + 1, p.titulo(), p.pagina(), p.texto()));
        }
        trechos.saveAll(novos);
        f.caracteres = texto.caracteres();
        f.ocultado = json.writeValueAsString(texto.ocultado());
        f.nomesAConferir = json.writeValueAsString(texto.aConferir());
    }

    // ---------- interno ----------

    private FontesDtos.Fonte gravar(UUID pedidoId, String nomeBruto, LeitorDaFonte.Lida lida, FontesDtos.Usos usos, UUID usuarioId) {
        // a limpeza vem antes da transação: com a consultoria travada fica só o que grava
        LimpezaDaFonte limpeza = limpeza();
        Map<String, Integer> ocultado = new LinkedHashMap<>();
        String bruto = nomeBruto.length() > LINHA_BRUTA_MAXIMA ? nomeBruto.substring(0, LINHA_BRUTA_MAXIMA) : nomeBruto;
        String limpo = limpeza.limpar(bruto, ocultado).replace('\n', ' ');
        String nome = limpo.length() > NOME_MAXIMO ? limpo.substring(0, NOME_MAXIMO).strip() : limpo;
        Preparado texto = lida.precisaDoProvedor() ? null : preparar(lida.tipo(), lida.partes(), limpeza, ocultado);
        return transacao.execute(s -> {
            consultorias.travar(TenantContext.get());
            var ja = fontes.findByPedidoId(pedidoId);
            if (ja.isPresent()) return visao(ja.get(), 0, nomeDe(ja.get().confirmadoPor));
            if (fontes.count() >= FONTES_MAXIMAS) {
                throw new ConflictException("Limite de " + FONTES_MAXIMAS + " fontes. Exclua uma para enviar outra.",
                        "FONTE_LIMITE_DE_FONTES");
            }
            if (fontes.countByTarefaIsNotNull() >= EM_ANDAMENTO) {
                throw new ConflictException("Já há " + EM_ANDAMENTO + " fontes sendo lidas. Espere terminarem.", "FONTES_EM_ANDAMENTO");
            }
            AgenteFonte f = new AgenteFonte(pedidoId, nome.isEmpty() ? "Sem nome" : nome, lida.tipo(), usuarioId, Instant.now());
            f.usarEmTreinos = usos.usarEmTreinos() == null || usos.usarEmTreinos();
            f.usarEmDietas = usos.usarEmDietas() == null || usos.usarEmDietas();
            f.usarEmPosts = usos.usarEmPosts() == null || usos.usarEmPosts();
            f.paginas = lida.paginas();
            f.situacao = lida.precisaDoProvedor() ? Situacao.LENDO : Situacao.PRONTA;
            f.tarefa = lida.precisaDoProvedor() ? Tarefa.LEITURA : Tarefa.RESUMO;
            f.ocultado = json.writeValueAsString(ocultado);
            fontes.save(f);
            if (lida.precisaDoProvedor()) {
                arquivos.save(new AgenteFonteArquivo(f.id, lida.tipoDeMidia(), lida.paraProvedor(), Instant.now()));
            } else {
                gravarTexto(f, texto);
            }
            auditoria.registrarEvento("AGENTE_FONTE_ENVIADA", "AGENTE_FONTE", f.id,
                    "Enviou uma fonte ao assistente e confirmou que pode usar o material.");
            fontes.flush();
            return visao(f, (int) trechos.findByFonteIdOrderByOrdemAsc(f.id).stream().filter(t -> t.bloqueado).count(),
                    nomeDe(usuarioId));
        });
    }

    /** O mesmo pedido de novo devolve a fonte que ele já criou: nada é relido nem cobrado. */
    private FontesDtos.Fonte repetido(UUID pedidoId) {
        return transacao.execute(s -> fontes.findByPedidoId(pedidoId)
                .map(f -> visao(f, (int) trechos.findByFonteIdOrderByOrdemAsc(f.id).stream().filter(t -> t.bloqueado).count(),
                        nomeDe(f.confirmadoPor)))
                .orElse(null));
    }

    private void conferirTotal(int novos) {
        if (fontes.somaDeCaracteres() + novos > CARACTERES_NO_TOTAL) {
            throw new ConflictException("Suas fontes chegaram ao limite de texto. Exclua uma para enviar outra.",
                    "FONTE_LIMITE_DE_CARACTERES");
        }
    }

    private AgenteFonte fonte(UUID id) {
        return fontes.findById(id).orElseThrow(() -> new NaoEncontradoException("Fonte não encontrada."));
    }

    private String nomeDe(UUID usuarioId) {
        return usuarios.findById(usuarioId).filter(u -> u.getConsultoriaId().equals(TenantContext.get())).map(Usuario::getNome)
                .orElse(null);
    }

    private List<String> lista(String texto) {
        return json.readValue(texto, new TypeReference<List<String>>() {
        });
    }

    private FontesDtos.Fonte visao(AgenteFonte f, int bloqueados, String confirmadaPor) {
        return new FontesDtos.Fonte(f.id, f.nome, f.tipo, f.situacao, f.motivo, f.resumo, lista(f.perguntas), f.tarefa == Tarefa.RESUMO,
                f.usarEmTreinos, f.usarEmDietas, f.usarEmPosts, f.ligada, f.paginas, f.caracteres, f.creditosGastos, bloqueados,
                lista(f.nomesAConferir).size(), f.enviadaEm, confirmadaPor, f.confirmadoEm, f.versao);
    }

    private static FontesDtos.Trecho visao(AgenteFonteTrecho t) {
        return new FontesDtos.Trecho(t.id, t.ordem, t.titulo, t.pagina, t.texto, t.bloqueado, t.versao);
    }

    private void naoSuspenso(UUID usuarioId) {
        if (suspensao.bloqueiaTudo(usuarioId)) throw SuspensaoDoAgente.suspenso();
    }

    private static void mesmaVersao(long atual, Long enviada) {
        if (enviada == null || enviada != atual) {
            throw new ConflictException("Esta fonte mudou. Recarregue para ver a versão atual.", "CONFLITO_EDICAO");
        }
    }

    private static void confirmado(boolean possoUsar) {
        if (!possoUsar) throw invalido("FONTE_SEM_CONFIRMACAO", "possoUsar", "Confirme que você pode usar este material.");
    }

    private static ValidacaoException grande() {
        return invalido("FONTE_GRANDE_DEMAIS", "texto", "Cada fonte pode ter no máximo " + CARACTERES_POR_FONTE + " caracteres.");
    }

    private static ValidacaoException invalido(String campo, String mensagem) {
        return invalido("FONTE_INVALIDA", campo, mensagem);
    }

    private static ValidacaoException invalido(String codigo, String campo, String mensagem) {
        return new ValidacaoException(mensagem, codigo, List.of(new ApiError.FieldError(campo, mensagem)));
    }
}
