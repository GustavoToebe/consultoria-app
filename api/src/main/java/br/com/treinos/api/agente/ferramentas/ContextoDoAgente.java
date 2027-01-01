package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.AgenteDtos.AlunoSugerido;
import br.com.treinos.api.agente.AgenteDtos.CombinadoSugerido;
import br.com.treinos.api.agente.AgenteDtos.Consideracao;
import br.com.treinos.api.agente.AgenteDtos.Destino;
import br.com.treinos.api.agente.AgenteDtos.NaoEncontrado;
import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;

/** Estado de uma chamada ao assistente (uma mensagem do treinador), na thread da requisição. */
public final class ContextoDoAgente {

    /**
     * O que as ferramentas de proposta montaram nesta mensagem: o rascunho de um plano antes e depois, só em memória.
     * {@code versaoBase}: a do plano quando foi lido.
     */
    public record Previa(String tipo, UUID alunoId, UUID planoId, long versaoBase, ObjectNode antes, ObjectNode depois) {
        @Override
        public String toString() {
            return "Previa[...]";
        }
    }

    /** O plano novo montado nesta mensagem, inteiro, só em memória. */
    public record Montagem(String tipo, UUID alunoId, String titulo, ObjectNode conteudo, List<String> porQue,
                           List<NaoEncontrado> naoEncontrados) {
        @Override
        public String toString() {
            return "Montagem[...]";
        }
    }

    /**
     * Teto de arquivos (fotos e exames) anexados numa mesma mensagem: cada um custa crédito e volta ao provedor a cada rodada.
     * Cabem duas datas com frente, lado e costas e mais quatro arquivos de exame.
     */
    public static final int ANEXOS_POR_MENSAGEM = 10;
    static final int CONSIDERACOES_POR_MENSAGEM = 10;

    /** Trecho de fonte que foi ao provedor nesta mensagem: a única coisa que uma citação pode apontar. */
    public record Citavel(UUID fonteId, UUID trechoId) {
    }

    private final Map<String, Citavel> citaveis = new LinkedHashMap<>();
    private final List<Citavel> citacoes = new ArrayList<>();
    private final List<ObjectNode> anexos = new ArrayList<>();
    private int anexados;
    private boolean leuSaude;
    private String saudeBloqueada;
    /** Rótulo (escrito pelo servidor) para o código que o modelo cita. Só entra o que foi lido nesta mensagem. */
    private final Map<String, String> fontes = new LinkedHashMap<>();
    private final List<Consideracao> consideracoes = new ArrayList<>();
    private List<AlunoSugerido> alunosSugeridos = List.of();
    private Destino destino;
    private CombinadoSugerido combinado;
    private final Set<UUID> alunosCitados = new LinkedHashSet<>();
    private final Set<UUID> semCarteira = new LinkedHashSet<>();
    private final Set<OperacaoDoAgente> operacoes = EnumSet.noneOf(OperacaoDoAgente.class);
    private final Set<String> permissoesExigidas = new LinkedHashSet<>();
    private final Set<OperacaoDoAgente.Sensibilidade> sensibilidades = EnumSet.noneOf(OperacaoDoAgente.Sensibilidade.class);
    private final UUID alunoContextoId;
    private final String textoDoTurno;
    private Previa previa;
    private Montagem montagem;
    private final ReferenciasDoTurno referencias = new ReferenciasDoTurno();
    private boolean somenteConsulta;

    /** {@code textoDoTurno}: o que o treinador escreveu NESTA mensagem (não o histórico nem o que o modelo leu de volta). */
    public ContextoDoAgente(UUID alunoContextoId, String textoDoTurno) {
        this.alunoContextoId = alunoContextoId;
        this.textoDoTurno = textoDoTurno == null ? "" : textoDoTurno;
    }

    public String textoDoTurno() {
        return textoDoTurno;
    }

    /** Uma ferramenta rodou: a resposta passa a exigir o que a linha dela na política exige. */
    void usou(OperacaoDoAgente operacao) {
        operacoes.add(operacao);
        permissoesExigidas.addAll(operacao.permissoes());
        // SAUDE só entra quando o dado entrou de fato (marcarSaude): leitura bloqueada ou vazia não conta
        if (operacao.sensibilidade() != OperacaoDoAgente.Sensibilidade.SAUDE) sensibilidades.add(operacao.sensibilidade());
    }

    /** As operações que rodaram NESTA mensagem (o que veio do histórico não conta). */
    public Set<OperacaoDoAgente> operacoes() {
        return operacoes;
    }

    /** O que a resposta exige para ser lida depois: o das ferramentas, o que uma delas leu a mais e o do histórico reenviado. */
    public void exigir(String permissao) {
        permissoesExigidas.add(permissao);
    }

    public Set<String> permissoesExigidas() {
        return permissoesExigidas;
    }

    public void sensivel(OperacaoDoAgente.Sensibilidade sensibilidade) {
        sensibilidades.add(sensibilidade);
    }

    public Set<OperacaoDoAgente.Sensibilidade> sensibilidades() {
        return sensibilidades;
    }

    public ReferenciasDoTurno referencias() {
        return referencias;
    }

    /** O pedido da pessoa não é de alteração, ou o assistente está suspenso para isso: nenhuma ferramenta de proposta roda. */
    public void soConsultar() {
        this.somenteConsulta = true;
    }

    boolean somenteConsulta() {
        return somenteConsulta;
    }

    public Previa previa() {
        return previa;
    }

    void previa(Previa p) {
        this.previa = p;
    }

    public Montagem montagem() {
        return montagem;
    }

    void montagem(Montagem m) {
        this.montagem = m;
    }

    /** Há uma proposta (alteração ou plano novo) para virar cartão. */
    public boolean temPrevia() {
        return previa != null || montagem != null;
    }

    /** As fontes cujos trechos foram ao provedor nesta mensagem. */
    public List<UUID> fontesEnviadas() {
        return citaveis.values().stream().map(Citavel::fonteId).distinct().toList();
    }

    public UUID alunoContextoId() {
        return alunoContextoId;
    }

    public int vagasDeAnexo() {
        return ANEXOS_POR_MENSAGEM - anexados;
    }

    /** Um arquivo (com o rótulo dele) que vai junto do resultado da ferramenta em execução; não é gravado em lugar nenhum. */
    public void anexar(ObjectNode... blocos) {
        anexos.addAll(List.of(blocos));
        anexados++;
    }

    /** Bloco {@code search_result} que vai no resultado da ferramenta em execução; não conta como arquivo. */
    public void enviarTrecho(ObjectNode bloco) {
        anexos.add(bloco);
    }

    /** A chave ({@code source}) que o modelo recebe no lugar do identificador do trecho; o mesmo trecho mantém a chave. */
    public String citavel(UUID fonteId, UUID trechoId) {
        Citavel novo = new Citavel(fonteId, trechoId);
        String chave = citaveis.entrySet().stream().filter(c -> c.getValue().equals(novo)).map(Map.Entry::getKey).findFirst()
                .orElseGet(() -> "trecho-" + (citaveis.size() + 1));
        citaveis.put(chave, novo);
        return chave;
    }

    /** Nulo = chave que o servidor não enviou nesta mensagem. */
    public Citavel citado(String chave) {
        return citaveis.get(chave);
    }

    /** As citações da resposta, na ordem dos números: a primeira é a "[1]". */
    public List<Citavel> citacoes() {
        return citacoes;
    }

    List<ObjectNode> retirarAnexos() {
        List<ObjectNode> prontos = List.copyOf(anexos);
        anexos.clear();
        return prontos;
    }

    /** Por que o dado de saúde do aluno da conversa não pode ir ao provedor nesta mensagem (nulo = pode). */
    public void saudeBloqueada(String motivo) {
        this.saudeBloqueada = motivo;
    }

    String saudeBloqueada() {
        return saudeBloqueada;
    }

    /** Dado de saúde do aluno entrou nesta mensagem: a resposta passa a exigir o aceite do aviso para ser lida. */
    void marcarSaude() {
        leuSaude = true;
        sensibilidades.add(OperacaoDoAgente.Sensibilidade.SAUDE);
    }

    public boolean leuSaude() {
        return leuSaude;
    }

    public String fonte(String rotulo) {
        return fontes.computeIfAbsent(rotulo, r -> "F" + (fontes.size() + 1));
    }

    Optional<String> origem(String codigo) {
        return fontes.entrySet().stream().filter(f -> f.getValue().equals(codigo)).map(Map.Entry::getKey).findFirst();
    }

    /** O bloco "O que levei em conta" da proposta. */
    public List<Consideracao> consideracoes() {
        return consideracoes;
    }

    /** Na conversa geral: os alunos (já conferidos pelo servidor) em cuja conversa a pessoa pode continuar; mais de um = ela escolhe. */
    public List<AlunoSugerido> alunosSugeridos() {
        return alunosSugeridos;
    }

    void sugerir(List<AlunoSugerido> sugeridos) {
        alunosSugeridos = sugeridos;
    }

    /** A tela que faz o que o assistente não faz; a última vale. */
    public Destino destino() {
        return destino;
    }

    void destino(Destino d) {
        destino = d;
    }

    /** O cartão "Guardar isso?" desta mensagem; o último vale. */
    public CombinadoSugerido combinado() {
        return combinado;
    }

    public void combinado(CombinadoSugerido sugerido) {
        combinado = sugerido;
    }

    /** Id de quem teve o nome levado à conversa: o aluno ou, para interessado, a inscrição (a anonimização procura os dois). */
    public void citar(UUID alunoId) {
        alunosCitados.add(alunoId);
        semCarteira.remove(alunoId);
    }

    /** Citado só para a anonimização (a pessoa já não o alcança): estar fora da carteira não esconde a resposta. */
    public void citarSemCarteira(UUID alunoId) {
        if (alunosCitados.add(alunoId)) semCarteira.add(alunoId);
    }

    public Set<UUID> semCarteira() {
        return semCarteira;
    }

    public Set<UUID> alunosCitados() {
        return alunosCitados;
    }
}
