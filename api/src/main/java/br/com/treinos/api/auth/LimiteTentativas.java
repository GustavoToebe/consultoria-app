package br.com.treinos.api.auth;

import br.com.treinos.api.web.MuitasRequisicoesException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.HexFormat;

/**
 * Limita as tentativas das rotas públicas que não são o login (o login é do módulo de autenticação da plataforma:
 * {@code LimiteLogin}): cadastro de treinador e convite público por IP (10 e 30), refresh por IP (120), logo pública por IP (300),
 * inscrição pelo link por IP (20 envios e 300 consultas da página), página pública do contrato do responsável por IP (30), as páginas do PDF dela em PNG num balde à parte por IP (400) e erros de CPF dela por IP (10) e por código (5), busca de CEP por IP (120), página pública da loja por IP (600), fotos dela por IP (3000) e falhas da
 * verificação humana por IP (20), com janela fixa
 * de 600 s e contador no banco. O pedido de cadastro também conta por e-mail (3 por hora) e um teto total do dia (20 em 24 h),
 * sem lançar (o pedido responde 202 sem enviar, para o limite não dizer se o e-mail existe), e a confirmação do cadastro, por IP
 * (20 na janela de 600 s). A reserva online conta por IP (consulta 300, pedido 20,
 * confirmação 30, gerenciar 60), o código dela em 24 h por e-mail na consultoria (3), por consultoria (30) e no total (60)
 * e as confirmações por IP e profissional (5 em 24 h). O código de 6 dígitos do aluno por e-mail (OTP) conta por IP no pedido (20 na janela), por e-mail em 1 h (5
 * pedidos de conta que pode receber o código), por e-mail e IP em 24 h (10 códigos errados, que fecham o pedido e a verificação) e,
 * por IP em 24 h, as respostas de e-mail sem acesso (20, contra varredura de e-mails). A página pública da
 * anamnese por link conta por IP: consulta (300), envio (20) e fotos (120). A lista de espera da landing conta por IP (5 na janela de 600 s), por e-mail (3 em 24 h), os avisos de cadastro novo (30 em
 * 24 h, sem lançar), os e-mails de confirmação para quem entrou (40 em 24 h, sem lançar, teto à parte do aviso) e as falhas da verificação humana dela num balde à parte do app. A chave é um SHA-256 com o sal {@code plataforma.auth.login.sal}; cada ação tem prefixo
 * próprio, então uma não consome o limite da outra.
 */
@Component
public class LimiteTentativas {

    private final ContadorBanco contador;
    private final int leiturasPorHora;
    private final Limites limites;
    private final long janelaMs;
    private final Clock clock;
    private final String sal;

    LimiteTentativas(ContadorBanco contador,
                     @Value("${treinos.limites.cadastro-ip:10}") int cadastroIp,
                     @Value("${treinos.limites.convite-ip:30}") int conviteIp,
                     @Value("${treinos.limites.refresh-ip:120}") int refreshIp,
                     @Value("${treinos.limites.verificacao-ip:20}") int verificacaoIp,
                     @Value("${treinos.limites.logo-ip:300}") int logoIp,
                     @Value("${treinos.limites.inscricao-ip:20}") int inscricaoIp,
                     @Value("${treinos.limites.inscricao-consulta-ip:300}") int inscricaoConsultaIp,
                     @Value("${treinos.limites.convite-equipe-consulta-ip:30}") int conviteEquipeConsultaIp,
                     @Value("${treinos.limites.cep-ip:120}") int cepIp,
                     @Value("${treinos.limites.loja-ip:600}") int lojaIp,
                     @Value("${treinos.limites.loja-foto-ip:3000}") int lojaFotoIp,
                     @Value("${treinos.limites.marketplace-ip:600}") int marketplaceIp,
                     @Value("${treinos.limites.contrato-publico-ip:30}") int contratoPublicoIp,
                     // 400 = PDF de 40 páginas visto 10 vezes na janela de 600 s pelo mesmo IP.
                     @Value("${treinos.limites.contrato-pagina-ip:400}") int contratoPaginaIp,
                     @Value("${treinos.limites.contrato-cpf-ip:10}") int contratoCpfIp,
                     @Value("${treinos.limites.contrato-cpf-codigo:5}") int contratoCpfCodigo,
                     @Value("${treinos.limites.cadastro-email-hora:3}") int cadastroEmailHora,
                     @Value("${treinos.limites.cadastro-dia-total:20}") int cadastroDiaTotal,
                     @Value("${treinos.limites.cadastro-confirmar-ip:20}") int cadastroConfirmarIp,
                     @Value("${treinos.limites.otp-ip:20}") int otpIp,
                     @Value("${treinos.limites.otp-email-hora:5}") int otpEmailHora,
                     @Value("${treinos.limites.otp-email-erros-dia:10}") int otpEmailErrosDia,
                     @Value("${treinos.limites.otp-sem-acesso-ip-dia:20}") int otpSemAcessoIpDia,
                     // Código do aceite do convite de equipe, por consultoria e e-mail convidado: envios por hora e erros em 24 h. Valores
                     // próprios (não os do OTP do aluno), para mudar um não mudar o outro.
                     @Value("${treinos.limites.convite-equipe-codigo-email-hora:5}") int conviteEquipeCodigoEmailHora,
                     @Value("${treinos.limites.convite-equipe-codigo-erros-dia:10}") int conviteEquipeCodigoErrosDia,
                     @Value("${treinos.limites.anamnese-publica-consulta-ip:300}") int anamneseConsultaIp,
                     @Value("${treinos.limites.anamnese-publica-envio-ip:20}") int anamneseEnvioIp,
                     @Value("${treinos.limites.anamnese-publica-foto-ip:120}") int anamneseFotoIp,
                     @Value("${treinos.limites.lista-espera-ip:5}") int listaEsperaIp,
                     @Value("${treinos.limites.lista-espera-email-dia:3}") int listaEsperaEmailDia,
                     @Value("${treinos.limites.lista-espera-aviso-dia:30}") int listaEsperaAvisoDia,
                     @Value("${treinos.limites.lista-espera-confirmacao-dia:40}") int listaEsperaConfirmacaoDia,
                     @Value("${treinos.limites.suporte-ip:20}") int suporteIp,
                     @Value("${treinos.limites.janela-segundos:600}") long janelaSegundos,
                     @Value("${plataforma.auth.login.sal:}") String sal,
                     @Value("${treinos.limites.leitura-hora:30}") int leiturasPorHora) {
        this.leiturasPorHora = leiturasPorHora;
        this.limites = new Limites(cadastroIp, conviteIp, refreshIp, verificacaoIp, logoIp, inscricaoIp, inscricaoConsultaIp,
                conviteEquipeConsultaIp, cepIp, lojaIp, lojaFotoIp, marketplaceIp, contratoPublicoIp, contratoPaginaIp, contratoCpfIp, contratoCpfCodigo,
                cadastroEmailHora, cadastroDiaTotal, cadastroConfirmarIp, otpIp, otpEmailHora, otpEmailErrosDia, otpSemAcessoIpDia,
                anamneseConsultaIp, anamneseEnvioIp, anamneseFotoIp, listaEsperaIp, listaEsperaEmailDia, listaEsperaAvisoDia, listaEsperaConfirmacaoDia,
                conviteEquipeCodigoEmailHora, conviteEquipeCodigoErrosDia, suporteIp);
        if (cadastroIp < 1 || conviteIp < 1 || refreshIp < 1 || verificacaoIp < 1 || logoIp < 1 || inscricaoIp < 1
                || inscricaoConsultaIp < 1 || conviteEquipeConsultaIp < 1 || cepIp < 1 || lojaIp < 1 || lojaFotoIp < 1 || marketplaceIp < 1
                || contratoPublicoIp < 1 || contratoPaginaIp < 1 || contratoCpfIp < 1 || contratoCpfCodigo < 1
                || cadastroEmailHora < 1 || cadastroDiaTotal < 1 || cadastroConfirmarIp < 1
                || otpIp < 1 || otpEmailHora < 1 || otpEmailErrosDia < 1 || otpSemAcessoIpDia < 1 || anamneseConsultaIp < 1 || anamneseEnvioIp < 1
                || anamneseFotoIp < 1 || listaEsperaIp < 1 || listaEsperaEmailDia < 1 || listaEsperaAvisoDia < 1 || listaEsperaConfirmacaoDia < 1
                || conviteEquipeCodigoEmailHora < 1 || conviteEquipeCodigoErrosDia < 1 || suporteIp < 1
                || leiturasPorHora < 1 || janelaSegundos < 1 || janelaSegundos > 86400) {
            throw new IllegalArgumentException("Limites de tentativas inválidos.");
        }
        this.contador = contador;
        this.janelaMs = janelaSegundos * 1000;
        this.clock = Clock.systemUTC();
        this.sal = "limite-tentativas:" + sal;
    }

    public void cadastro(String ip) {
        porIp("cadastro-ip", ip, limites.cadastroIp());
    }

    /**
     * Pedido de cadastro por e-mail ({@code emailNormalizado} entra só no hash com sal, nunca em claro): conta sempre e devolve se
     * ainda cabe na hora; não lança, quem chama segue com o 202 sem enviar.
     */
    public boolean cadastroPorEmailCabe(String emailNormalizado) {
        long agora = clock.millis();
        return contador.tentar(chave("cadastro-email", emailNormalizado), agora, 3_600_000L).tentativas() <= limites.cadastroEmailHora();
    }

    /** Teto total de pedidos de cadastro que enviariam e-mail em 24 h (protege a cota diária de e-mails): não lança. */
    public boolean cadastroDoDiaCabe() {
        long agora = clock.millis();
        return contador.tentar(chave("cadastro-dia", "total"), agora, 86_400_000L).tentativas() <= limites.cadastroDiaTotal();
    }

    /** Confirmação do cadastro pelo link (chute de código): por IP, 429 com {@code Retry-After}. */
    public void confirmacaoDeCadastro(String ip) {
        porIp("cadastro-confirmar-ip", ip, limites.cadastroConfirmarIp());
    }

    /** A leitura do pedido pela tela do link: mesmo teto da confirmação, contado à parte. */
    public void consultaDeCadastro(String ip) {
        porIp("cadastro-consultar-ip", ip, limites.cadastroConfirmarIp());
    }

    /** Envio da lista de espera da landing (sem login): todo envio conta, válido ou não; 429 com {@code Retry-After}. */
    public void listaDeEspera(String ip) {
        porIp("lista-espera-ip", ip, limites.listaEsperaIp());
    }

    /**
     * Lista de espera por e-mail ({@code emailNormalizado} só entra no hash com sal): 24 h de janela; chamado só depois do Turnstile,
     * para três tokens falsos não travarem o e-mail de outra pessoa. Passou do limite, 429 com {@code Retry-After}.
     */
    public void listaDeEsperaPorEmail(String emailNormalizado) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("lista-espera-email", emailNormalizado), agora, 86_400_000L);
        if (estado.tentativas() > limites.listaEsperaEmailDia()) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /**
     * Teto total de avisos de cadastro novo da lista de espera em 24 h (protege a cota diária de e-mails, a mesma do "esqueci a
     * senha" e da confirmação do cadastro): não lança; passou, o cadastro fica gravado e só o aviso não sai.
     */
    public boolean listaDeEsperaAvisoCabe() {
        long agora = clock.millis();
        return contador.tentar(chave("lista-espera-aviso-dia", "total"), agora, 86_400_000L).tentativas() <= limites.listaEsperaAvisoDia();
    }

    /**
     * Teto total de e-mails de confirmação para quem entrou na lista de espera em 24 h, separado do aviso interno (a cota diária
     * do provedor é a mesma do cadastro e do código de login): não lança; passou, o cadastro fica gravado e só o e-mail não sai.
     */
    public boolean listaDeEsperaConfirmacaoCabe() {
        long agora = clock.millis();
        return contador.tentar(chave("lista-espera-confirmacao-dia", "total"), agora, 86_400_000L).tentativas()
                <= limites.listaEsperaConfirmacaoDia();
    }

    /** Troca do código de suporte da Central ({@code /auth/suporte/trocar}): por IP, 429 com {@code Retry-After}. */
    public void suporte(String ip) {
        porIp("suporte-ip", ip, limites.suporteIp());
    }

    public void convite(String ip) {
        porIp("convite-ip", ip, limites.conviteIp());
    }

    /** Pedido de código de login do aluno por e-mail: por IP, 429 com {@code Retry-After}. */
    public void otp(String ip) {
        porIp("otp-ip", ip, limites.otpIp());
    }

    /**
     * Pedido de código do aluno já logado ({@code emailNormalizado} entra só no hash com sal): conta e devolve se ainda cabe na hora,
     * somando as finalidades; não lança, quem chama responde 202 sem enviar.
     */
    public boolean otpPedidoPorEmailCabe(String emailNormalizado) {
        long agora = clock.millis();
        return contador.tentar(chave("otp-email-hora", emailNormalizado), agora, 3_600_000L).tentativas() <= limites.otpEmailHora();
    }

    /**
     * Pedido de entrada por código de conta que pode recebê-lo: conta no mesmo balde por hora do {@link #otpPedidoPorEmailCabe} e,
     * passado do limite, 429 com {@code Retry-After}. E-mail sem acesso não passa aqui (não gasta a cota de ninguém).
     */
    public void otpPedidoDeEntrada(String emailNormalizado) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("otp-email-hora", emailNormalizado), agora, 3_600_000L);
        if (estado.tentativas() > limites.otpEmailHora()) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /**
     * Antes de procurar o e-mail no pedido de entrada: o IP que já gastou as respostas de e-mail sem acesso do dia recebe 429 em todo
     * pedido, de conta existente ou não, senão a diferença entre 429 e 202 seguiria dizendo quem existe. Não conta.
     */
    public void otpSemAcessoBloqueado(String ip) {
        long agora = clock.millis();
        var estado = contador.ler(chave("otp-sem-acesso-ip", ip), agora);
        if (estado.tentativas() >= limites.otpSemAcessoIpDia()) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /**
     * Conta uma resposta de e-mail sem acesso do IP, em 24 h. Quem passa do teto na própria contagem (rajada simultânea que passou
     * pelo {@link #otpSemAcessoBloqueado}, que só lê) recebe 429 em vez do 404: o contador é atômico só aqui.
     */
    public void otpSemAcesso(String ip) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("otp-sem-acesso-ip", ip), agora, 86_400_000L);
        if (estado.tentativas() > limites.otpSemAcessoIpDia()) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /** Como o {@link #otpErrosDoDiaCabem}, para o pedido de entrada: o par e-mail e IP que já errou o teto do dia recebe 429. */
    public void otpErrosDoDiaNoPedido(String emailNormalizado, String ip) {
        long agora = clock.millis();
        var estado = contador.ler(chave("otp-erros-email-ip", emailNormalizado + "|" + ip), agora);
        if (estado.tentativas() >= limites.otpEmailErrosDia()) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /**
     * Antes de conferir um código: quem já errou o teto do dia, deste e-mail e deste IP, não confere mais nada, nem com o código certo.
     * O teto é por e-mail E IP: um terceiro errando no e-mail alheio só trava o próprio IP, nunca o aluno vindo de outro. O freio contra
     * força bruta continua sendo o de 5 erros por código e o de pedidos por hora. Não conta.
     */
    public boolean otpErrosDoDiaCabem(String emailNormalizado, String ip) {
        return contador.ler(chave("otp-erros-email-ip", emailNormalizado + "|" + ip), clock.millis()).tentativas()
                < limites.otpEmailErrosDia();
    }

    /** Conta um código errado (ou de conta que não vale) do par e-mail e IP, em 24 h. */
    public void otpErrou(String emailNormalizado, String ip) {
        contador.tentar(chave("otp-erros-email-ip", emailNormalizado + "|" + ip), clock.millis(), 86_400_000L);
    }

    /**
     * Pedido do código do aceite do convite de equipe: {@code balde} é a consultoria com o e-mail convidado (só no hash com sal). Todo
     * pedido conta, em 1 h; passado do teto, 429 com {@code Retry-After}. Contra o link vazado mandando e-mails em série.
     */
    public void conviteEquipeCodigoPedido(String balde) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("convite-equipe-codigo-email-hora", balde), agora, 3_600_000L);
        if (estado.tentativas() > limites.conviteEquipeCodigoEmailHora()) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /**
     * Erros do código do aceite no balde (consultoria e e-mail) já no teto de 24 h: devolve os segundos até a janela acabar, ou 0 se
     * ainda cabe. Não conta.
     */
    public long conviteEquipeCodigoErrosEsgotados(String balde) {
        long agora = clock.millis();
        var estado = contador.ler(chave("convite-equipe-codigo-erros-dia", balde), agora);
        return estado.tentativas() >= limites.conviteEquipeCodigoErrosDia() ? segundosAte(estado.ateMs(), agora) : 0;
    }

    /** Conta um código do aceite errado no balde (consultoria e e-mail), em 24 h. */
    public void conviteEquipeCodigoErrou(String balde) {
        contador.tentar(chave("convite-equipe-codigo-erros-dia", balde), clock.millis(), 86_400_000L);
    }

    /**
     * Mensagens do assistente de IA, por usuário ou por consultoria ({@code balde}, ex.: {@code usuario:<id>}): conta uma tentativa
     * na janela e lança 429 com o {@code Retry-After} ao passar do {@code limite}. Cada mensagem custa dinheiro, então é teto próprio.
     */
    public void agente(String balde, int limite, long janelaMs) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("agente", balde), agora, janelaMs);
        if (estado.tentativas() > limite) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /** Consulta da página pública da anamnese por link (marca, perguntas): por IP. */
    public void anamnesePublicaConsulta(String ip) {
        porIp("anamnese-consulta-ip", ip, limites.anamneseConsultaIp());
    }

    /** Envio das respostas da anamnese pelo link (grava e muda a situação): por IP, balde baixo. */
    public void anamnesePublicaEnvio(String ip) {
        porIp("anamnese-envio-ip", ip, limites.anamneseEnvioIp());
    }

    /** Fotos da anamnese pelo link (envio e remoção): por IP, balde próprio para as fotos não gastarem o do envio. */
    public void anamnesePublicaFoto(String ip) {
        porIp("anamnese-foto-ip", ip, limites.anamneseFotoIp());
    }

    /** Logo pública da consultoria (sem login): cada resposta lê a imagem do banco, então o IP tem um teto por janela. */
    public void logo(String ip) {
        porIp("logo-ip", ip, limites.logoIp());
    }

    /** Envio de inscrição pelo link público (sem login): grava uma linha por envio, então o teto é baixo. */
    public void inscricao(String ip) {
        porIp("inscricao-ip", ip, limites.inscricaoIp());
    }

    /** Consulta da página pública da inscrição (marca e texto da consultoria). */
    public void inscricaoConsulta(String ip) {
        porIp("inscricao-consulta-ip", ip, limites.inscricaoConsultaIp());
    }

    /**
     * Consulta pública do convite de equipe (marca da consultoria antes do aceite). Contador próprio: não gasta o do aceite
     * nem o do convite do aluno, e quem chuta códigos aqui esbarra no teto sem travar quem está aceitando.
     */
    public void conviteEquipeConsulta(String ip) {
        porIp("convite-equipe-consulta-ip", ip, limites.conviteEquipeConsultaIp());
    }

    /** Busca de CEP (logado): cada consulta pode virar uma chamada ao serviço público de CEP, então o IP tem um teto por janela. */
    public void cepConsulta(String ip) {
        porIp("cep-ip", ip, limites.cepIp());
    }

    /**
     * Página pública da loja (sem login): um contador por IP. Cada resposta consulta o banco, então o IP tem um teto por janela.
     */
    public void loja(String ip) {
        porIp("loja-ip", ip, limites.lojaIp());
    }

    /** Fotos dos itens da página pública (uma por item, sem cache): balde à parte, para as fotos não gastarem o da página. */
    public void lojaFoto(String ip) {
        porIp("loja-foto-ip", ip, limites.lojaFotoIp());
    }

    /** Lista pública de lojas (marketplace, sem login): balde próprio por IP; a consulta cruza consultorias, então tem teto. */
    public void marketplace(String ip) {
        porIp("marketplace-ip", ip, limites.marketplaceIp());
    }

    /** Página pública do contrato do responsável (consultar, abrir, arquivo e assinar): um balde por IP para as quatro rotas. */
    public void contratoPublico(String ip) {
        porIp("contrato-publico-ip", ip, limites.contratoPublicoIp());
    }

    /** Páginas do PDF do contrato público em PNG (uma chamada por página): balde próprio, para ler o PDF não gastar o de assinar. */
    public void contratoPagina(String ip) {
        porIp("contrato-pagina-ip", ip, limites.contratoPaginaIp());
    }

    /**
     * Antes de conferir o CPF do responsável: recusa (429) o IP ou o código que já gastou os erros da janela. Não conta nada; quem
     * já esgotou os erros não pode mais tentar, nem com o CPF certo (senão o limite não fecharia o chute de CPF). {@code codigoHash}
     * é o hash do código do link, nunca o código.
     */
    public void contratoCpfBloqueado(String ip, String codigoHash) {
        long agora = clock.millis();
        var porIp = contador.ler(chave("contrato-cpf-ip", ip), agora);
        var porCodigo = contador.ler(chave("contrato-cpf-codigo", codigoHash), agora);
        if (porIp.tentativas() >= limites.contratoCpfIp()) {
            throw new MuitasRequisicoesException(segundosAte(porIp.ateMs(), agora));
        }
        if (porCodigo.tentativas() >= limites.contratoCpfCodigo()) {
            throw new MuitasRequisicoesException(segundosAte(porCodigo.ateMs(), agora));
        }
    }

    /**
     * Conta um CPF que não conferiu, por IP e por código (os dois sempre, para um não escapar do outro); chamado fora da transação,
     * então a contagem fica mesmo com o 422. A tentativa que cruza o limite já recebe o 429.
     */
    public void contratoCpfErrou(String ip, String codigoHash) {
        long agora = clock.millis();
        var porIp = contador.tentar(chave("contrato-cpf-ip", ip), agora, janelaMs);
        var porCodigo = contador.tentar(chave("contrato-cpf-codigo", codigoHash), agora, janelaMs);
        if (porIp.tentativas() > limites.contratoCpfIp()) {
            throw new MuitasRequisicoesException(segundosAte(porIp.ateMs(), agora));
        }
        if (porCodigo.tentativas() > limites.contratoCpfCodigo()) {
            throw new MuitasRequisicoesException(segundosAte(porCodigo.ateMs(), agora));
        }
    }

    public void refresh(String ip) {
        porIp("refresh-ip", ip, limites.refreshIp());
    }

    /** Prévia, colunas e confirmação da importação: por usuário, janela de uma hora, separadas uma da outra. */
    public void previaDeImportacao(java.util.UUID usuarioId) {
        porUsuario("importacao-previa", usuarioId, 30);
    }

    /** Páginas seguintes da amostra da planilha (inicio > 0): balde próprio e largo, para folhear sem gastar a prévia. */
    public void paginaDaAmostra(java.util.UUID usuarioId) {
        porUsuario("importacao-amostra", usuarioId, 300);
    }

    /** Diagnóstico do arquivo (migração assistida): balde próprio, para não gastar a prévia de quem só quer conferir. */
    public void diagnosticoDeImportacao(java.util.UUID usuarioId) {
        porUsuario("importacao-diagnostico", usuarioId, 30);
    }

    /** Importação assistida (sessão, arquivos, texto, processar e confirmar): balde próprio, 120 por usuário por hora. */
    public void importacaoAssistida(java.util.UUID usuarioId) {
        porUsuario("importacao-assistida", usuarioId, 120);
    }

    /** O "onde parei" da revisão, gravado a cada marcação: teto próprio para não comer o das leituras. */
    public void revisaoDaImportacao(java.util.UUID usuarioId) {
        porUsuario("importacao-revisao", usuarioId, 600);
    }

    /** Leitura única dos editores (treino, dieta, mobilidade), por pessoa da equipe. */
    public void leituraUnica(java.util.UUID consultoriaId, java.util.UUID usuarioId) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("leitura-unica", consultoriaId + "|" + usuarioId), agora, 3_600_000L);
        if (estado.tentativas() > leiturasPorHora) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora),
                    "Muitas leituras em pouco tempo. Tente de novo mais tarde.", "LEITURA_LIMITE");
        }
    }

    /**
     * Cadastro e remoção do domínio de e-mail próprio: 10 por consultoria por hora, somados. Cada um é chamada ao provedor,
     * que tem um limite de conta dividido com o envio de e-mail.
     */
    public void dominioDeEmail(java.util.UUID consultoriaId) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("dominio-de-email", consultoriaId.toString()), agora, 3_600_000L);
        if (estado.tentativas() > 10) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora),
                    "Muitos cadastros e remoções de domínio em pouco tempo. Tente de novo mais tarde.", "DOMINIO_DE_EMAIL_LIMITE");
        }
    }

    /**
     * Leitura de laudo por IA (aluno e equipe): 10 por usuário da consultoria por hora. Cada chamada custa dinheiro e prende a
     * thread por até 3 min; chamado antes de qualquer checagem, então toda tentativa conta.
     */
    public void leituraDeExame(java.util.UUID consultoriaId, java.util.UUID usuarioId) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("leitura-exame", consultoriaId + "|" + usuarioId), agora, 3_600_000L);
        if (estado.tentativas() > 10) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora),
                    "Muitas leituras com IA em pouco tempo. Tente de novo mais tarde ou digite os valores.", "EXAME_LEITURA_LIMITE");
        }
    }

    /** Importar o texto do modelo de contrato (Word ou PDF): balde próprio, 30 por usuário por hora. */
    public void importacaoDeContrato(java.util.UUID usuarioId) {
        porUsuario("importacao-contrato", usuarioId, 30);
    }

    public void confirmacaoDeImportacao(java.util.UUID usuarioId) {
        porUsuario("importacao-confirmacao", usuarioId, 10);
    }

    /** Imagem de comparação de fotos: 60 por usuário por hora. A janela é desta ação, não a das rotas públicas. */
    public void comparacaoDeFotos(java.util.UUID usuarioId) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("comparacao-fotos", usuarioId == null ? "" : usuarioId.toString()), agora, 3_600_000L);
        if (estado.tentativas() > 60) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /** Baixar as imagens de um post: 60 por usuário por hora (cada uma desenha até 30 imagens). */
    public void exportacaoDePost(java.util.UUID usuarioId) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("post-exportacao", usuarioId == null ? "" : usuarioId.toString()), agora, 3_600_000L);
        if (estado.tentativas() > 60) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /** Foto de avaliação física ou de coleta: {@code limite} envios por aluno em 24 h, sem lançar; trocar ou apagar não devolve cota. */
    public boolean fotoDaAvaliacaoCabe(java.util.UUID alunoId, int limite) {
        return contador.tentar(chave("foto-avaliacao", alunoId.toString()), clock.millis(), 86_400_000L).tentativas() <= limite;
    }

    /** Imagem de fundo de post: {@code limite} envios por consultoria em 24 h, sem lançar, como o {@link #fotoDaVitrineCabe}. */
    public boolean imagemDePostCabe(java.util.UUID consultoriaId, int limite) {
        return contador.tentar(chave("post-imagem", consultoriaId.toString()), clock.millis(), 86_400_000L).tentativas() <= limite;
    }

    /**
     * Escrita do aluno na comunidade (post, comentário, reação): 120 por usuário por hora, contadas fora da transação e antes de
     * gravar, então a tentativa recusada também conta. Passa disso, 429 com {@code Retry-After}.
     */
    public void comunidade(java.util.UUID usuarioId) {
        porUsuario("comunidade", usuarioId, 120);
    }

    /**
     * Leitura do perfil de um colega e da lista de colegas: 300 por usuário por hora, balde próprio (não gasta o das escritas na
     * comunidade). Cada perfil relê o histórico de séries do colega, por isso o teto. Chamado antes de qualquer checagem.
     */
    public void perfilDoColega(java.util.UUID usuarioId) {
        porUsuario("perfil-colega", usuarioId, 300);
    }

    /**
     * Foto de perfil de um colega na comunidade: 300 por usuário por hora (o mesmo teto da logo, mas por usuário, porque a rota é
     * logada), balde próprio para não gastar o das escritas na comunidade. Chamado antes de qualquer checagem, então toda
     * tentativa conta, também as recusadas (404).
     */
    public void fotoDoColega(java.util.UUID usuarioId) {
        porUsuario("foto-colega", usuarioId, 300);
    }

    /**
     * "Mostrar votos" de uma enquete pela equipe: 300 por usuário por hora, balde próprio (o do aluno é o {@code perfilDoColega}),
     * contado antes de qualquer checagem. Cada leitura resolve nomes e fotos dos votantes.
     */
    public void votosDaEquipe(java.util.UUID usuarioId) {
        porUsuario("votos-equipe", usuarioId, 300);
    }

    /** Foto de um votante pela equipe: 300 por usuário por hora, balde próprio, contado antes de qualquer checagem (toda tentativa conta). */
    public void fotoDaEquipe(java.util.UUID usuarioId) {
        porUsuario("foto-equipe", usuarioId, 300);
    }

    /** Retorno do checkout pelo navegador: 10 por aluno por hora, contados antes de qualquer checagem; passou, 429. */
    public void retornoDoPagamento(java.util.UUID alunoId) {
        porUsuario("retorno-pagamento", alunoId, 10);
    }

    /**
     * CPF enviado pelo próprio aluno em "Meus dados" ({@code PUT /aluno/meus-dados}): o CPF só preenche um cadastro vazio, e a
     * resposta (200 ou 409 {@code ALUNO_CPF_EM_USO}) diria se um CPF já é de outro aluno da consultoria. Dez envios com CPF por
     * usuário em 24 h fecham essa consulta; chamado fora da transação, então a tentativa recusada também conta.
     */
    public void cpfPeloAluno(java.util.UUID usuarioId) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("cpf-aluno", usuarioId == null ? "" : usuarioId.toString()), agora, 86_400_000L);
        if (estado.tentativas() > 10) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /**
     * Foto do mural (C7): 20 por usuário em 24 h, sem lançar (quem chama responde 422 {@code FOTOS_LIMITE_DIARIO}). Conta cada envio
     * aceito pelo arquivo; apagar a pendente não devolve cota. A contagem é uma instrução só no banco (envios em paralelo
     * serializam na linha da chave); chamada dentro da transação do envio, o consumo de quem falha depois volta com o rollback.
     */
    public boolean fotoDoMuralCabe(java.util.UUID usuarioId) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("foto-mural", usuarioId.toString()), agora, 86_400_000L);
        return estado.tentativas() <= 20;
    }

    /**
     * Capa da comunidade (aulão e post de vídeo): {@code limite} envios por consultoria em 24 h, sem lançar (quem chama responde
     * 422 {@code IMAGENS_LIMITE_DIARIO}). Janela fixa e contador atômico no banco, como o {@link #fotoDoMuralCabe}: envios em
     * paralelo serializam na linha da chave, então nunca passam do limite; apagar a capa não devolve cota. Chamada dentro da
     * transação do envio, o consumo de quem falha depois volta com o rollback.
     */
    public boolean capaDaComunidadeCabe(java.util.UUID consultoriaId, int limite) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("capa-comunidade", consultoriaId.toString()), agora, 86_400_000L);
        return estado.tentativas() <= limite;
    }

    /**
     * Foto de item da vitrine: {@code limite} envios por consultoria em 24 h, sem lançar (quem chama responde 422
     * {@code FOTOS_LIMITE_DIARIO}). Contador próprio (não gasta o das capas da comunidade), janela fixa e atômico no banco, como o
     * {@link #capaDaComunidadeCabe}: apagar ou trocar a foto não devolve cota; chamada dentro da transação do envio, o consumo de
     * quem falha depois volta com o rollback.
     */
    public boolean fotoDaVitrineCabe(java.util.UUID consultoriaId, int limite) {
        long agora = clock.millis();
        var estado = contador.tentar(chave("foto-vitrine", consultoriaId.toString()), agora, 86_400_000L);
        return estado.tentativas() <= limite;
    }

    /**
     * Verificação humana: antes de chamar a Cloudflare, recusa o IP que já gastou as falhas da janela (não conta nada, assim
     * quem está bloqueado também não gera chamada ao siteverify).
     */
    public void verificacaoBloqueada(String ip) {
        bloqueadoPorIp("verificacao-ip", ip, limites.verificacaoIp());
    }

    /**
     * Como {@link #verificacaoBloqueada}, num balde próprio para os sites que não são o app (a landing): num IP compartilhado
     * (CGNAT), as falhas de um não bloqueiam o outro.
     */
    public void verificacaoDoSiteBloqueada(String ip) {
        bloqueadoPorIp("verificacao-site-ip", ip, limites.verificacaoIp());
    }

    /** Conta uma falha da verificação humana da landing no balde dela; a que cruza o limite já recebe o 429. */
    public void verificacaoDoSiteFalhou(String ip) {
        porIp("verificacao-site-ip", ip, limites.verificacaoIp());
    }

    // Reserva online (rotas públicas), por método para não crescer o construtor.
    private int reservaConsultaIp = 300;
    private int reservaPedidoIp = 20;
    private int reservaConfirmacaoIp = 30;
    private int reservaGerenciarIp = 60;
    private int reservaEmailDia = 3;
    private int reservaConsultoriaDia = 30;
    private int reservaDiaTotal = 60;
    private int reservaConfirmadasDia = 5;

    @Autowired
    void limitesDaReserva(@Value("${treinos.limites.reserva-consulta-ip:300}") int consultaIp,
                          @Value("${treinos.limites.reserva-pedido-ip:20}") int pedidoIp,
                          @Value("${treinos.limites.reserva-confirmacao-ip:30}") int confirmacaoIp,
                          @Value("${treinos.limites.reserva-gerenciar-ip:60}") int gerenciarIp,
                          @Value("${treinos.limites.reserva-email-dia:3}") int emailDia,
                          @Value("${treinos.limites.reserva-consultoria-dia:30}") int consultoriaDia,
                          @Value("${treinos.limites.reserva-dia-total:60}") int diaTotal,
                          @Value("${treinos.limites.reserva-confirmadas-dia:5}") int confirmadasDia) {
        this.reservaConsultaIp = consultaIp;
        this.reservaPedidoIp = pedidoIp;
        this.reservaConfirmacaoIp = confirmacaoIp;
        this.reservaGerenciarIp = gerenciarIp;
        this.reservaEmailDia = emailDia;
        this.reservaConsultoriaDia = consultoriaDia;
        this.reservaDiaTotal = diaTotal;
        this.reservaConfirmadasDia = confirmadasDia;
    }

    public void reservaConsulta(String ip) {
        porIp("reserva-consulta-ip", ip, reservaConsultaIp);
    }

    public void reservaPedido(String ip) {
        porIp("reserva-pedido-ip", ip, reservaPedidoIp);
    }

    public void reservaConfirmacao(String ip) {
        porIp("reserva-confirmacao-ip", ip, reservaConfirmacaoIp);
    }

    public void reservaGerenciar(String ip) {
        porIp("reserva-gerenciar-ip", ip, reservaGerenciarIp);
    }

    /**
     * Antes de separar um horário (o que manda o código por e-mail): tetos de 24 h por endereço na consultoria, pela
     * consultoria e da plataforma inteira (a cota diária de e-mails é dividida). Só lê; {@code emailNormalizado} entra só no
     * hash com sal.
     */
    public void reservaCodigoCabe(java.util.UUID consultoriaId, String emailNormalizado) {
        bloqueadoPorIp("reserva-email", consultoriaId + "|" + emailNormalizado, reservaEmailDia);
        bloqueadoPorIp("reserva-consultoria", consultoriaId.toString(), reservaConsultoriaDia);
        bloqueadoPorIp("reserva-dia", "total", reservaDiaTotal);
    }

    /** Depois de separado, na mesma transação: conta nos três; quem passar aqui (corrida) desfaz a retenção junto. */
    public void reservaCodigoContou(java.util.UUID consultoriaId, String emailNormalizado) {
        noDia("reserva-email", consultoriaId + "|" + emailNormalizado, reservaEmailDia);
        noDia("reserva-consultoria", consultoriaId.toString(), reservaConsultoriaDia);
        noDia("reserva-dia", "total", reservaDiaTotal);
    }

    /** Quem pede (IP) junto com o profissional, já em hash com sal: é o que a reserva guarda e o que as contagens usam. */
    public String reservaOrigem(java.util.UUID membroId, String ip) {
        return chave("reserva-origem", membroId + "|" + ip);
    }

    /** Confirmações de 24 h da mesma origem com o mesmo profissional: antes de confirmar (só lê) e depois (conta). */
    public void reservaConfirmacaoCabe(String origem) {
        bloqueadoPorIp("reserva-confirmadas", origem, reservaConfirmadasDia);
    }

    public void reservaConfirmou(String origem) {
        noDia("reserva-confirmadas", origem, reservaConfirmadasDia);
    }

    private void noDia(String acao, String valor, int limite) {
        long agora = clock.millis();
        var estado = contador.tentar(chave(acao, valor), agora, 86_400_000L);
        if (estado.tentativas() > limite) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    private void bloqueadoPorIp(String acao, String ip, int limite) {
        long agora = clock.millis();
        var estado = contador.ler(chave(acao, ip), agora);
        if (estado.tentativas() >= limite) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    /** Conta uma verificação humana que falhou (token ausente ou recusado); a que cruza o limite já recebe o 429. */
    public void verificacaoFalhou(String ip) {
        porIp("verificacao-ip", ip, limites.verificacaoIp());
    }

    private void porUsuario(String acao, java.util.UUID usuarioId, int limite) {
        long agora = clock.millis();
        var estado = contador.tentar(chave(acao, usuarioId == null ? "" : usuarioId.toString()), agora, 3_600_000L);
        if (estado.tentativas() > limite) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    private void porIp(String acao, String ip, int limite) {
        long agora = clock.millis();
        var estado = contador.tentar(chave(acao, ip), agora, janelaMs);
        if (estado.tentativas() > limite) {
            throw new MuitasRequisicoesException(segundosAte(estado.ateMs(), agora));
        }
    }

    private static long segundosAte(long ateMs, long agoraMs) {
        return Math.max(1, (ateMs - agoraMs + 999) / 1000);
    }

    private String chave(String tipo, String valor) {
        String texto = sal + ":" + tipo + ":" + (valor == null || valor.isBlank() ? "desconhecido" : valor);
        try {
            return tipo + ":" + HexFormat.of().formatHex(
                    MessageDigest.getInstance("SHA-256").digest(texto.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException("SHA-256 indisponível.", e);
        }
    }

    private record Limites(int cadastroIp, int conviteIp, int refreshIp, int verificacaoIp, int logoIp, int inscricaoIp,
                           int inscricaoConsultaIp, int conviteEquipeConsultaIp, int cepIp, int lojaIp,
                           int lojaFotoIp, int marketplaceIp, int contratoPublicoIp, int contratoPaginaIp, int contratoCpfIp, int contratoCpfCodigo,
                           int cadastroEmailHora, int cadastroDiaTotal, int cadastroConfirmarIp, int otpIp, int otpEmailHora,
                           int otpEmailErrosDia, int otpSemAcessoIpDia, int anamneseConsultaIp, int anamneseEnvioIp, int anamneseFotoIp, int listaEsperaIp,
                           int listaEsperaEmailDia, int listaEsperaAvisoDia, int listaEsperaConfirmacaoDia,
                           int conviteEquipeCodigoEmailHora, int conviteEquipeCodigoErrosDia, int suporteIp) {
    }
}
