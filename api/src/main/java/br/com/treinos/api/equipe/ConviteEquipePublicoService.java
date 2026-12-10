package br.com.treinos.api.equipe;
import br.com.treinos.api.auth.AuthService;
import br.com.treinos.api.auth.LimiteTentativas;
import br.com.treinos.api.consultoria.MarcaService;
import br.com.treinos.api.receitas.ReceitaService;
import br.com.treinos.api.security.OpaqueTokenGenerator;
import br.com.treinos.api.tenant.TenantContext;
import br.com.treinos.api.web.Emails;
import org.springframework.stereotype.Service;
import java.util.UUID;
@Service
public class ConviteEquipePublicoService {
    private static final String FORMATO_DO_CODIGO="[A-Za-z0-9_-]{43}";
    /**
     * Origem do teto diário de erros do código do aceite: o balde é a consultoria com o e-mail convidado (todas as origens somadas), não
     * o IP nem o convite. Convidar de novo troca o convite (hash e intervalo novos), então um balde por convite não seguraria quem
     * reconvida para chutar; o e-mail de outra consultoria fica num balde à parte (ninguém gasta o teto alheio).
     */
    private static final String ORIGEM_DO_CONVITE="convite-equipe";
    private final ConviteEquipeBusca busca;
    private final EquipeService equipe;
    private final AuthService auth;
    private final ReceitaService receitas;
    private final MarcaService marcas;
    private final LimiteTentativas limite;
    public ConviteEquipePublicoService(ConviteEquipeBusca busca,EquipeService equipe,AuthService auth,ReceitaService receitas,MarcaService marcas,LimiteTentativas limite) {
        this.busca=busca;this.equipe=equipe;this.auth=auth;this.receitas=receitas;this.marcas=marcas;this.limite=limite;
    }
    /**
     * Marca da consultoria, papel, e-mail convidado mascarado e se o aceite pede o código, para a tela de aceite. Código fora do
     * formato, inexistente, vencido ou já aceito dão a mesma resposta ({@link EquipeService#conviteInvalido()}): quem consulta não
     * descobre qual dos casos é. Consultar não envia código nem consome o convite.
     */
    public EquipeDtos.ConviteEquipePublico consultar(String codigo) {
        String hash=hashDoConvite(codigo);var convite=busca.convite(hash).orElseThrow(EquipeService::conviteInvalido);
        return TenantContext.executarComo(convite.consultoriaId(),() -> {
            var dados=equipe.conviteParaATela(hash);
            return new EquipeDtos.ConviteEquipePublico(marcas.marca(convite.consultoriaId()),dados.papel(),Emails.mascarar(dados.email()),dados.exigeCodigo());
        });
    }
    /** O código a mandar, o e-mail (sempre o do convite) e a consultoria do remetente. {@code toString} não mostra nada. */
    public record CodigoParaEnviar(String email,String codigo,UUID consultoriaId) {
        @Override public String toString() { return "CodigoParaEnviar[***]"; }
    }
    /**
     * Gera o código de 6 dígitos do aceite para o e-mail do próprio convite (nunca outro). Convite inválido ou do sistema, o mesmo
     * 404; reenvio antes de 60 s, 429 com {@code Retry-After}. Quem chama envia depois do commit.
     */
    public CodigoParaEnviar gerarCodigo(String codigo) {
        String hash=hashDoConvite(codigo);var convite=busca.convite(hash).orElseThrow(EquipeService::conviteInvalido);
        if(convite.doSistema()) throw EquipeService.conviteInvalido();
        var gerado=TenantContext.executarComo(convite.consultoriaId(),() -> equipe.gerarCodigoDoAceite(hash));
        return new CodigoParaEnviar(gerado.email(),gerado.codigo(),convite.consultoriaId());
    }
    /**
     * Aceite. No convite de uma consultoria, antes de tudo o código de 6 dígitos do e-mail: conferido numa transação que não lança (o
     * erro somado fica gravado; no 5º o código sai) e, por consultoria e e-mail convidado, no máximo 10 erros em 24 h (depois disso nem
     * o código certo vale no dia, nem em convite novo para o mesmo e-mail). Errado, vencido, usado ou ausente: 400
     * {@code CODIGO_INVALIDO}. Contas: 10 erros por dia dão ~70 chutes em 10^6 por semana para um e-mail. Senha recusada não gasta o código.
     */
    public AuthService.Sessao aceitar(String codigo,String senha,String codigoDoEmail) {
        String hash=hashDoConvite(codigo);var convite=busca.convite(hash).orElseThrow(EquipeService::conviteInvalido);
        if(!convite.doSistema()) {
            String balde="convite-equipe:"+convite.consultoriaId()+":"+Emails.normalizar(convite.email());
            if(!limite.otpErrosDoDiaCabem(balde,ORIGEM_DO_CONVITE)) throw EquipeService.codigoDoAceiteInvalido();
            var conferencia=TenantContext.executarComo(convite.consultoriaId(),() -> equipe.conferirCodigoDoAceite(hash,codigoDoEmail));
            if(conferencia==EquipeService.ConferenciaDoCodigo.CONVITE_INVALIDO) throw EquipeService.conviteInvalido();
            if(conferencia==EquipeService.ConferenciaDoCodigo.ERROU) limite.otpErrou(balde,ORIGEM_DO_CONVITE);
            if(conferencia!=EquipeService.ConferenciaDoCodigo.VALEU) throw EquipeService.codigoDoAceiteInvalido();
        }
        var usuario=TenantContext.executarComo(convite.consultoriaId(),() -> {
            // Convite do sistema = primeiro acesso do administrador: confere as receitas padrão antes de consumir o convite,
            // para uma falha do provisionamento se corrigir aqui (e, se falhar de novo, o convite segue valendo).
            if(convite.doSistema()) receitas.garantirPadrao();
            return equipe.aceitar(hash,senha,codigoDoEmail);
        });
        return auth.sessaoNova(usuario);
    }
    private static String hashDoConvite(String codigo) {
        if(codigo==null || !codigo.matches(FORMATO_DO_CODIGO)) throw EquipeService.conviteInvalido();
        return OpaqueTokenGenerator.hash(codigo);
    }
}
