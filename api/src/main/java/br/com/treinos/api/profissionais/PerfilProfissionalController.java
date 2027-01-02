package br.com.treinos.api.profissionais;

import br.com.plataforma.comum.web.BadRequestException;
import br.com.treinos.api.comunidade.JpegDoMural;
import br.com.treinos.api.fotos.RespostaDeFoto;
import br.com.treinos.api.inscricoes.InscricaoDtos.PlanoDaPagina;
import br.com.treinos.api.profissionais.ProfissionaisDtos.EnderecoRequest;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PerfilPublico;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PerfilRequest;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PerfilResponse;
import br.com.treinos.api.profissionais.ProfissionaisDtos.PublicacaoRequest;
import br.com.treinos.api.profissionais.ProfissionaisDtos.VerificacaoRequest;
import br.com.treinos.api.security.UsuarioAutenticado;
import br.com.treinos.api.vitrine.ExigeVitrine;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.UUID;

/**
 * Perfil profissional pela equipe. O próprio perfil: {@code VITRINE_ALTERAR} (é o que a consultoria mostra ao público), sempre o do
 * usuário da sessão e nunca pelo suporte, porque publicar é escolha da pessoa. Retirar do ar e excluir o próprio valem para
 * qualquer membro, com ou sem a permissão. Os da equipe: ver com {@code VITRINE_LER} e tirar do
 * ar com {@code VITRINE_ALTERAR}. A conferência do registro é só da sessão de suporte da plataforma: a consultoria não se dá o selo.
 */
@RestController
@ExigeVitrine
public class PerfilProfissionalController {

    private static final String PROPRIO = "hasAuthority('PERM_VITRINE_ALTERAR') and !hasAuthority('SUPORTE')";
    private static final String DO_PROPRIO_MEMBRO = "hasRole('TREINADOR') and !hasAuthority('SUPORTE')";
    // Retirar o próprio perfil do ar não depende de permissão; publicar, sim.
    private static final String PUBLICAR_OU_RETIRAR = DO_PROPRIO_MEMBRO
            + " and (!#request.publicado() or hasAuthority('PERM_VITRINE_ALTERAR'))";
    private static final String SO_SUPORTE = "hasAuthority('PERM_VITRINE_ALTERAR') and hasAuthority('SUPORTE')";

    private final PerfilProfissionalService perfis;

    public PerfilProfissionalController(PerfilProfissionalService perfis) {
        this.perfis = perfis;
    }

    @PreAuthorize(PROPRIO)
    @GetMapping("/perfil-profissional")
    public PerfilResponse meu(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return perfis.meu(eu.usuarioId());
    }

    @PreAuthorize(PROPRIO)
    @PutMapping("/perfil-profissional")
    public PerfilResponse salvar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody PerfilRequest request) {
        return perfis.salvar(eu.usuarioId(), request);
    }

    /** Escolher o link com nome é publicar uma identidade: só o dono, nunca o suporte. */
    @PreAuthorize(PROPRIO)
    @PutMapping("/perfil-profissional/endereco")
    public PerfilResponse escolherEndereco(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody EnderecoRequest request) {
        return perfis.escolherEndereco(eu.usuarioId(), request.endereco());
    }

    @PreAuthorize(PUBLICAR_OU_RETIRAR)
    @PutMapping("/perfil-profissional/publicacao")
    public PerfilResponse publicar(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestBody PublicacaoRequest request) {
        return perfis.publicar(eu.usuarioId(), request.publicado());
    }

    @PreAuthorize(DO_PROPRIO_MEMBRO)
    @DeleteMapping("/perfil-profissional")
    public ResponseEntity<Void> excluir(@AuthenticationPrincipal UsuarioAutenticado eu) {
        perfis.excluir(eu.usuarioId());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize(PROPRIO)
    @GetMapping("/perfil-profissional/previa")
    public PerfilPublico previa(@AuthenticationPrincipal UsuarioAutenticado eu) {
        return perfis.previa(eu.usuarioId());
    }

    @PreAuthorize(PROPRIO)
    @GetMapping("/perfil-profissional/foto")
    public ResponseEntity<byte[]> foto(@AuthenticationPrincipal UsuarioAutenticado eu,
                                       @RequestParam(required = false) Integer largura) {
        return RespostaDeFoto.de(JpegDoMural.naLargura(largura, () -> perfis.minhaFoto(eu.usuarioId())));
    }

    @PreAuthorize(PROPRIO)
    @PutMapping(value = "/perfil-profissional/foto", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PerfilResponse trocarFoto(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestPart("arquivo") MultipartFile arquivo) {
        return perfis.gravarFoto(eu.usuarioId(), bytes(arquivo));
    }

    @PreAuthorize(PROPRIO)
    @DeleteMapping("/perfil-profissional/foto")
    public ResponseEntity<Void> removerFoto(@AuthenticationPrincipal UsuarioAutenticado eu) {
        perfis.removerFoto(eu.usuarioId());
        return ResponseEntity.noContent().build();
    }

    @PreAuthorize(PROPRIO)
    @GetMapping("/perfil-profissional/capa")
    public ResponseEntity<byte[]> capa(@AuthenticationPrincipal UsuarioAutenticado eu,
                                       @RequestParam(required = false) Integer largura) {
        return RespostaDeFoto.de(JpegDoMural.naLargura(largura, () -> perfis.minhaCapa(eu.usuarioId())));
    }

    @PreAuthorize(PROPRIO)
    @PutMapping(value = "/perfil-profissional/capa", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public PerfilResponse trocarCapa(@AuthenticationPrincipal UsuarioAutenticado eu, @RequestPart("arquivo") MultipartFile arquivo) {
        return perfis.gravarCapa(eu.usuarioId(), bytes(arquivo));
    }

    @PreAuthorize(PROPRIO)
    @DeleteMapping("/perfil-profissional/capa")
    public ResponseEntity<Void> removerCapa(@AuthenticationPrincipal UsuarioAutenticado eu) {
        perfis.removerCapa(eu.usuarioId());
        return ResponseEntity.noContent().build();
    }

    /** Planos que dá para destacar; preço é dado comercial, por isso pede {@code FINANCEIRO_LER}. */
    @PreAuthorize(PROPRIO + " and hasAuthority('PERM_FINANCEIRO_LER')")
    @GetMapping("/perfil-profissional/planos")
    public List<PlanoDaPagina> planos() {
        return perfis.planosParaDestacar();
    }

    private static byte[] bytes(MultipartFile arquivo) {
        try {
            return arquivo.getBytes();
        } catch (IOException e) {
            throw new BadRequestException("Não foi possível ler o arquivo enviado.");
        }
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_LER')")
    @GetMapping("/perfis-profissionais")
    public List<PerfilResponse> listar() {
        return perfis.listar();
    }

    @PreAuthorize("hasAuthority('PERM_VITRINE_ALTERAR')")
    @DeleteMapping("/perfis-profissionais/{id}/publicacao")
    public PerfilResponse retirar(@PathVariable UUID id) {
        return perfis.retirar(id);
    }

    @PreAuthorize(SO_SUPORTE)
    @PutMapping("/perfis-profissionais/{id}/verificacao")
    public PerfilResponse verificar(@AuthenticationPrincipal UsuarioAutenticado eu, @PathVariable UUID id,
                                    @RequestBody VerificacaoRequest request) {
        return perfis.verificar(id, request, eu.suporteId());
    }

    @PreAuthorize(SO_SUPORTE)
    @DeleteMapping("/perfis-profissionais/{id}/verificacao")
    public PerfilResponse removerVerificacao(@PathVariable UUID id) {
        return perfis.removerVerificacao(id);
    }
}
