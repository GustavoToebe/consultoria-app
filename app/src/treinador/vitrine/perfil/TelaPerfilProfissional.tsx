import { meuPerfilProfissional, perfisProfissionaisDaEquipe } from '../../../api/profissionais';
import { useSessao } from '../../../sessao/SessaoProvider';
import { LARGURA_FORMULARIO } from '../../../tema/tokens';
import { Cabecalho } from '../../../ui/Cabecalho';
import { textoDoErro } from '../../../ui/erros';
import { Esqueleto } from '../../../ui/Esqueleto';
import { MensagemErro } from '../../../ui/Estados';
import { Tela } from '../../../ui/Tela';
import { Texto } from '../../../ui/Texto';
import { useCarregar } from '../../../ui/useCarregar';
import { EditorDoPerfil } from './EditorDoPerfil';
import { PerfisDaEquipe } from './PerfisDaEquipe';

/**
 * Perfil profissional (E6A), dentro da Vitrine: o próprio perfil público (`VITRINE_ALTERAR`; publicar é escolha da pessoa, nunca do
 * suporte) e os da equipe (tirar do ar; a conferência do registro é do suporte da plataforma).
 */
export function TelaPerfilProfissional() {
  const { pode, suporte } = useSessao();
  const temProprio = pode('VITRINE_ALTERAR') && !suporte;
  const meu = useCarregar(temProprio ? 'perfil-profissional' : null, () => meuPerfilProfissional());
  const equipe = useCarregar('perfis-profissionais', () => perfisProfissionaisDaEquipe());
  // O que se faz na lista da equipe pode mudar o meu próprio perfil (tirei o meu do ar).
  const depoisDeMudarAEquipe = () => {
    equipe.recarregar();
    if (temProprio) meu.recarregar();
  };

  return (
    <Tela largura={LARGURA_FORMULARIO}>
      <Cabecalho titulo="Perfil profissional" voltar="/treinador/vitrine"
        descricao="Seu perfil público na busca de profissionais. Ele é seu, separado da marca da consultoria, e só aparece se você publicar." />
      {!temProprio ? (
        <Texto variante="suave">{suporte
          ? 'No suporte você confere registros e tira perfis do ar. Publicar e editar é de cada profissional.'
          : 'Seu perfil de acesso não permite publicar um perfil profissional. Peça a um administrador da consultoria.'}</Texto>
      ) : null}
      {temProprio && meu.erro ? <MensagemErro texto={textoDoErro(meu.erro)} erro={meu.erro} tentarDeNovo={meu.recarregar} /> : null}
      {temProprio && !meu.dados && meu.carregando ? <Esqueleto texto="Carregando o perfil" /> : null}
      {temProprio && meu.dados ? (
        <EditorDoPerfil perfil={meu.dados} definir={meu.definir} aoMudar={equipe.recarregar} />
      ) : null}
      {equipe.erro ? <MensagemErro texto={textoDoErro(equipe.erro)} erro={equipe.erro} tentarDeNovo={equipe.recarregar} /> : null}
      {equipe.dados?.length ? <PerfisDaEquipe perfis={equipe.dados} aoMudar={depoisDeMudarAEquipe} /> : null}
    </Tela>
  );
}
