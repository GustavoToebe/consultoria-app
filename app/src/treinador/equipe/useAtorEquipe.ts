import type { AtorEquipe } from '../../dominio/perfilEquipe';
import { PERMISSOES_DAS_CONVERSAS } from '../../dominio/permissoes';
import { useSessao } from '../../sessao/SessaoProvider';

/** Quem está usando a tela, para esconder o que a API recusaria. A API continua decidindo pelo banco. */
export function useAtorEquipe(): AtorEquipe {
  const {perfilEquipe,usuario,pode,soAlunosProprios,whatsappConversasHabilitado}=useSessao();
  // Com a chave das conversas desligada ninguém as tem nem as vê: um perfil que as traga guardadas não sai do teto por isso.
  const tem=(codigo:string)=>pode(codigo)||(!whatsappConversasHabilitado&&PERMISSOES_DAS_CONVERSAS.includes(codigo));
  return {administrador:!!perfilEquipe?.acessoTotal,perfilId:perfilEquipe?.id??null,usuarioId:usuario?.id??null,tem,soAlunosProprios};
}
