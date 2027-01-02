import type { ReactNode } from 'react';
import { Navigator, Redirect, router } from 'expo-router';
import { useSessao } from '../sessao/SessaoProvider';
import { caminhoDaRota } from '../dominio/caminhoDaRota';
import { moduloDesligadoDaTela, podeAcessarTela, visualizacaoDoEditor } from '../dominio/permissoes';
import { BASE_DAS_CONFIGURACOES } from '../dominio/rotasDasConfiguracoes';
import { ModuloDesligado, SemPermissao } from './Estados';
import { Tela } from './Tela';

export function Permitido({codigo,children}:{codigo:string;children:ReactNode}) {
  const {pode}=useSessao();return pode(codigo)?<>{children}</>:null;
}
/**
 * Caminho da tela que o `<Slot />` desenha, lido do navegador (só dentro de `<Navigator>`). Para decidir o que monta, use
 * este, não `usePathname`.
 */
export function useCaminhoDaTela() {
  const {state,contextKey}=Navigator.useContext();
  return caminhoDaRota(contextKey,state.routes[state.index]);
}
/** Não monta a tela nem suas buscas quando falta permissão. A proteção de dados continua na API. */
export function GuardaDePermissao({children}:{children:ReactNode}) {
  const caminho=useCaminhoDaTela();const {pode,pagamentosHabilitados,vitrineHabilitada,whatsappConversasHabilitado,perfilEquipe,soAlunosProprios}=useSessao();
  const permite=(c:string)=>podeAcessarTela(c,pode,pagamentosHabilitados,!!perfilEquipe?.acessoTotal,vitrineHabilitada,soAlunosProprios);
  if(!permite(caminho)) {
    // Quem só vê e abre o `…/editar` vai à visualização do item, sem passar por "sem acesso" (D4 do modo somente leitura).
    const visualizacao=visualizacaoDoEditor(caminho);
    if(visualizacao&&permite(visualizacao)) return <Redirect href={visualizacao as never} />;
    // Item de Configurações fechado volta ao índice, que abre o primeiro item do perfil.
    if(caminho.startsWith(`${BASE_DAS_CONFIGURACOES}/`)) return <Redirect href={BASE_DAS_CONFIGURACOES} />;
    const inicio = caminho.startsWith('/aluno') ? '/aluno' : '/treinador';
    const acao = { rotulo: 'Voltar ao início', aoTocar: () => router.replace(inicio) };
    // Módulo desligado ganha da permissão: ninguém, nem o administrador, abriria a tela pedindo acesso (C4).
    const desligado = moduloDesligadoDaTela(caminho, pagamentosHabilitados, vitrineHabilitada, whatsappConversasHabilitado);
    return <Tela>{desligado ? <ModuloDesligado {...desligado} acao={acao} /> : <SemPermissao acao={acao} />}</Tela>;
  }
  return <>{children}</>;
}
