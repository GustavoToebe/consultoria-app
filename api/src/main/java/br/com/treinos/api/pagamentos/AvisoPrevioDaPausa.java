package br.com.treinos.api.pagamentos;

import br.com.plataforma.comum.auth.EnviadorDeEmail;
import br.com.treinos.api.alunos.Aluno;
import br.com.treinos.api.auth.Usuario;
import br.com.treinos.api.auth.UsuarioRepository;
import br.com.treinos.api.consultoria.Consultoria;
import br.com.treinos.api.consultoria.ConsultoriaRepository;
import br.com.treinos.api.consultoria.RemetenteDaConsultoria;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.List;
import java.util.Optional;

/**
 * O e-mail do aviso prévio da pausa automática: "Seu acesso será pausado em N dias se a mensalidade de R$ X não for paga.". Vai
 * a quem recebe os lembretes (o responsável financeiro com e-mail, senão o aluno), pelo mesmo provedor, mesmo que o aluno tenha
 * desligado os lembretes (é aviso de bloqueio). O valor fica só no corpo do e-mail, nunca em log; sem link de pagamento nem token,
 * só o endereço da Conta no app, como o lembrete. Quem chama está dentro da consultoria e de uma transação; o envio fica fora dela.
 */
@Service
class AvisoPrevioDaPausa {

    private final ResponsavelFinanceiroRepository responsaveis;
    private final UsuarioRepository usuarios;
    private final ConsultoriaRepository consultorias;
    private final String appUrl;

    AvisoPrevioDaPausa(ResponsavelFinanceiroRepository responsaveis, UsuarioRepository usuarios, ConsultoriaRepository consultorias,
                       @Value("${treinos.app-url:}") String appUrl) {
        this.responsaveis = responsaveis;
        this.usuarios = usuarios;
        this.consultorias = consultorias;
        this.appUrl = appUrl;
    }

    /** A mensagem pronta, ou vazio sem e-mail que sirva. */
    Optional<EnviadorDeEmail.Mensagem> preparar(Aluno aluno, CobrancaAluno cobranca, int diasRestantes) {
        String para = destino(aluno);
        if (para == null) {
            return Optional.empty();
        }
        Consultoria consultoria = consultorias.findById(aluno.getConsultoriaId()).orElse(null);
        TextoDoLembrete.Mensagem m = texto(aluno.getNome(), consultoria == null ? null : consultoria.getNome(), diasRestantes,
                cobranca.getValorCentavos(), cobranca.getTipo() == CobrancaAluno.Tipo.MENSALIDADE, appUrl);
        var r = consultoria == null ? null : RemetenteDaConsultoria.de(consultoria);
        try {
            return Optional.of(new EnviadorDeEmail.Mensagem(para, m.assunto(), m.texto(), m.html(),
                    r == null ? null : r.nomeRemetente(), r == null ? null : r.responderPara(), r == null ? null : r.remetente()));
        } catch (IllegalArgumentException semRemetente) {
            return Optional.of(new EnviadorDeEmail.Mensagem(para, m.assunto(), m.texto(), m.html()));
        }
    }

    /**
     * A mesma escolha do {@code PreparoDoLembrete.destino}: o e-mail do responsável financeiro, senão o do cadastro do aluno e, sem
     * ele, o de login. Nulo se nenhum serve.
     */
    private String destino(Aluno aluno) {
        String doResponsavel = responsaveis.findByAlunoId(aluno.getId()).map(ResponsavelFinanceiro::getEmail)
                .map(PreparoDoLembrete::valido).orElse(null);
        if (doResponsavel != null) {
            return doResponsavel;
        }
        String doCadastro = PreparoDoLembrete.valido(aluno.getEmail());
        if (doCadastro != null || aluno.getUsuarioId() == null) {
            return doCadastro;
        }
        return usuarios.findById(aluno.getUsuarioId()).map(Usuario::getEmail).map(PreparoDoLembrete::valido).orElse(null);
    }

    /** Texto fixo: primeiro nome, a frase da pausa e o endereço da Conta no app; "cobrança" no lugar de "mensalidade" fora dela. */
    static TextoDoLembrete.Mensagem texto(String nomeDoAluno, String nomeDaConsultoria, int dias, long valorCentavos,
                                          boolean mensalidade, String appUrl) {
        List<String> p = new ArrayList<>();
        String nome = TextoDoLembrete.primeiroNome(nomeDoAluno);
        p.add(nome == null ? "Olá." : "Olá, " + nome + ".");
        p.add("Seu acesso será pausado em " + dias + (dias == 1 ? " dia" : " dias") + " se a "
                + (mensalidade ? "mensalidade" : "cobrança") + " de " + TextoDoLembrete.valor(valorCentavos)
                + " não for paga. Se você já pagou, desconsidere esta mensagem.");
        String link = TextoDoLembrete.link(appUrl);
        if (link != null) {
            p.add(TextoDoLembrete.FRASE_DO_APP + ": " + link);
        }
        // Uma linha só: um nome com quebra não muda o assunto do e-mail.
        String consultoria = nomeDaConsultoria == null || nomeDaConsultoria.isBlank() ? null
                : nomeDaConsultoria.replaceAll("[\\p{Cntrl}\\s]+", " ").trim();
        String assunto = "Aviso de pausa do acesso" + (consultoria == null ? "" : " - " + consultoria);
        StringBuilder html = new StringBuilder("<!doctype html><html><body style=\"margin:0;padding:0;background:#FFFFFF;"
                + "color:#111111;font-family:sans-serif\"><div style=\"max-width:560px;margin:0 auto;padding:24px\">");
        p.forEach(par -> html.append("<p>").append(escapar(par)).append("</p>"));
        html.append("</div></body></html>");
        return new TextoDoLembrete.Mensagem(assunto, String.join("\n\n", p), html.toString());
    }

    private static String escapar(String texto) {
        return texto.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }
}
