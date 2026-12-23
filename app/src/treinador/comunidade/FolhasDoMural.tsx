import { Pin, PinOff, ShieldCheck, Trash2, UserX } from 'lucide-react-native';

import { FolhaNovaPublicacao } from '../../comunidade/FolhaNovaPublicacao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { useRolagem } from '../../ui/RolagemComTopo';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { FolhaConfiguracoesDoMural } from './FolhaConfiguracoesDoMural';
import type { MuralDaEquipeNaTela } from './useMuralDaEquipe';

/** O que abre por cima do mural da equipe: o ⋯ da publicação com as confirmações, as configurações e a nova publicação. */
export function FolhasDoMural({ v, podePublicar }: { v: MuralDaEquipeNaTela; podePublicar: boolean }) {
  const { menuDe, removerPost, removerApelidoDe, compondo } = v;
  const { rolarAoInicio } = useRolagem();
  return (
    <>
      {menuDe ? (
        <FolhaDeAcoes titulo="Ações da publicação" aoFechar={() => v.setMenuDe(null)} acoes={[
          menuDe.fixado
            ? { rotulo: 'Desafixar', detalhe: 'Volta para a ordem das publicações.', Icone: PinOff, aoTocar: () => v.fixar(menuDe) }
            : { rotulo: 'Fixar no topo', detalhe: 'Fica acima das outras publicações.', Icone: Pin, aoTocar: () => v.fixar(menuDe) },
          (menuDe.denuncias ?? 0) > 0 && { rotulo: 'Dispensar denúncias', detalhe: 'A publicação continua no mural.', Icone: ShieldCheck, aoTocar: () => v.dispensar(menuDe) },
          !!menuDe.autorApelido && { rotulo: 'Remover apelido', detalhe: `Tira o apelido de ${menuDe.autorNome} em todo o mural.`, Icone: UserX,
            aoTocar: () => v.setRemoverApelidoDe({ autorId: menuDe.autorId, autorNome: menuDe.autorNome, autorApelido: menuDe.autorApelido ?? '' }) },
          { rotulo: 'Remover publicação', detalhe: 'Sai do mural para todos.', Icone: Trash2, perigo: true, aoTocar: () => v.setRemoverPost(menuDe) },
        ]} />
      ) : null}

      <PainelConfirmacao
        visivel={!!removerPost}
        titulo="Remover a publicação?"
        mensagem={removerPost ? `A publicação de ${removerPost.autorNome} sai do mural para todos.` : undefined}
        rotuloConfirmar="Remover publicação"
        perigo
        carregando={v.removendoPost}
        aoConfirmar={v.confirmarRemoverPost}
        aoCancelar={() => v.setRemoverPost(null)}
      />
      <PainelConfirmacao
        visivel={!!removerApelidoDe}
        titulo="Remover o apelido?"
        mensagem={removerApelidoDe ? `O apelido «${removerApelidoDe.autorApelido}» sai de ${removerApelidoDe.autorNome} em todo o mural. O aluno pode escolher outro depois.` : undefined}
        rotuloConfirmar="Remover apelido"
        perigo
        carregando={v.removendoApelido}
        aoConfirmar={v.confirmarRemoverApelido}
        aoCancelar={() => v.setRemoverApelidoDe(null)}
      />

      {/* Configurações e "Nova publicação" só existem abertas: cada abertura nasce do zero. Fechar com alteração pergunta
          "Sair sem salvar?" na própria folha. */}
      {v.configurando && podePublicar ? (
        <FolhaConfiguracoesDoMural grupos={v.grupos} aoFechar={() => v.setConfigurando(false)} aoExcluirGrupo={v.aoExcluirGrupo} />
      ) : null}
      {compondo && podePublicar ? (
        <FolhaNovaPublicacao visivel papel="equipe" rascunho={compondo.rascunho} 
          // A foto que termina de subir depois de a folha fechar não a abre de novo.
          aoMudar={(rascunho) => v.setCompondo((c) => (c ? { ...c, rascunho } : c))}
          inicial={compondo.inicial} comFotos grupos={v.grupos.dados} aoFechar={() => v.setCompondo(null)} 
          aoPublicar={(podId) => {
            v.publicado(podId);
            if (compondo.rascunho.tipo !== 'AVISO') rolarAoInicio();
          }} />
      ) : null}
    </>
  );
}
