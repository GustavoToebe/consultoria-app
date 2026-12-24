package br.com.treinos.api.agente.ferramentas;

import br.com.treinos.api.agente.politica.OperacaoDoAgente;
import tools.jackson.databind.node.ObjectNode;

import java.util.ArrayList;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Estado de uma chamada ao assistente (uma mensagem do treinador), na thread da requisição. */
public final class ContextoDoAgente {

    /** Preferência que o assistente guardou nesta mensagem (id e texto, para o app mostrar "Guardei isto"). */
    public record PreferenciaSalva(UUID id, String texto) {
    }

    /** Cartão "Publicar" preparado nesta mensagem (é o que fica gravado nela). */
    public record Publicacao(String tipo, UUID planoId, UUID alunoId, String titulo, long versao) {
    }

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

    /** Teto de alunos que recebem escrita numa mesma mensagem: ação em massa o assistente não faz. */
    public static final int ALUNOS_COM_ESCRITA_MAXIMOS = 3;

    /** Teto de arquivos (fotos e exames) anexados numa mesma mensagem: cada um custa crédito e volta ao provedor a cada rodada. */
    public static final int ANEXOS_POR_MENSAGEM = 4;

    private final List<ObjectNode> anexos = new ArrayList<>();
    private int anexados;
    private final Set<UUID> alunosComEscrita = new LinkedHashSet<>();
    private final Set<UUID> alunosComSaudeLida = new LinkedHashSet<>();
    private final Map<UUID, Publicacao> publicacoes = new LinkedHashMap<>();
    private final Set<UUID> alunosCitados = new LinkedHashSet<>();
    private final Set<UUID> semCarteira = new LinkedHashSet<>();
    private final Set<OperacaoDoAgente> operacoes = EnumSet.noneOf(OperacaoDoAgente.class);
    private final Set<String> permissoesExigidas = new LinkedHashSet<>();
    private final Set<OperacaoDoAgente.Sensibilidade> sensibilidades = EnumSet.noneOf(OperacaoDoAgente.Sensibilidade.class);
    private final UUID mensagemId;
    private final UUID alunoContextoId;
    private final String textoDoTurno;
    private final String textoAnterior;
    private final List<String> etapas = new ArrayList<>();
    private PreferenciaSalva preferenciaSalva;
    private UUID propostaId;
    private Previa previa;
    private final ReferenciasDoTurno referencias = new ReferenciasDoTurno();
    private boolean somenteConsulta;

    /**
     * {@code textoDoTurno}: o que o treinador escreveu NESTA mensagem (não o histórico nem o que o modelo leu de volta).
     * {@code textoAnterior}: a mensagem dele logo antes desta, na mesma conversa.
     */
    public ContextoDoAgente(UUID mensagemId, UUID alunoContextoId, String textoDoTurno, String textoAnterior) {
        this.mensagemId = mensagemId;
        this.alunoContextoId = alunoContextoId;
        this.textoDoTurno = textoDoTurno == null ? "" : textoDoTurno;
        this.textoAnterior = textoAnterior == null ? "" : textoAnterior;
    }

    public String textoDoTurno() {
        return textoDoTurno;
    }

    public List<String> ultimasMensagensDaPessoa() {
        return List.of(textoAnterior, textoDoTurno);
    }

    /** A ação sensível proposta nesta mensagem (no máximo uma). */
    public UUID propostaId() {
        return propostaId;
    }

    public void propostaId(UUID id) {
        this.propostaId = id;
    }

    /** Uma ferramenta rodou: a resposta passa a exigir o que a linha dela na política exige. */
    void usou(OperacaoDoAgente operacao) {
        operacoes.add(operacao);
        permissoesExigidas.addAll(operacao.permissoes());
        sensibilidades.add(operacao.sensibilidade());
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

    public UUID mensagemId() {
        return mensagemId;
    }

    public UUID alunoContextoId() {
        return alunoContextoId;
    }

    public List<String> etapas() {
        return etapas;
    }

    public int vagasDeAnexo() {
        return ANEXOS_POR_MENSAGEM - anexados;
    }

    /** Um arquivo (com o rótulo dele) que vai junto do resultado da ferramenta em execução; não é gravado em lugar nenhum. */
    public void anexar(ObjectNode... blocos) {
        anexos.addAll(List.of(blocos));
        anexados++;
    }

    List<ObjectNode> retirarAnexos() {
        List<ObjectNode> prontos = List.copyOf(anexos);
        anexos.clear();
        return prontos;
    }

    /** Anamnese, exame ou foto do aluno entrou nesta mensagem: texto escondido ali não pode mandar gravar em outro lugar. */
    public void leuSaude(UUID alunoId) {
        alunosComSaudeLida.add(alunoId);
    }

    public boolean leuSaude() {
        return !alunosComSaudeLida.isEmpty();
    }

    /** Chamar logo antes de gravar em algo do aluno. */
    public void reservarEscrita(UUID alunoId) {
        if (leuSaude() && !alunosComSaudeLida.equals(Set.of(alunoId))) {
            throw new ErroDaFerramenta("Nesta mensagem li anamnese, exame ou foto de outro aluno: peça esta alteração em outra "
                    + "mensagem. Nada foi gravado.");
        }
        if (!alunosComEscrita.contains(alunoId) && alunosComEscrita.size() >= ALUNOS_COM_ESCRITA_MAXIMOS) {
            throw new ErroDaFerramenta("Só altero até " + ALUNOS_COM_ESCRITA_MAXIMOS + " alunos por mensagem. Nada foi gravado para este.");
        }
        alunosComEscrita.add(alunoId);
    }

    public void preparar(Publicacao p) {
        publicacoes.put(p.planoId(), p);
    }

    public List<Publicacao> publicacoes() {
        return List.copyOf(publicacoes.values());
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

    public PreferenciaSalva preferenciaSalva() {
        return preferenciaSalva;
    }

    public void preferenciaSalva(PreferenciaSalva p) {
        this.preferenciaSalva = p;
    }
}
