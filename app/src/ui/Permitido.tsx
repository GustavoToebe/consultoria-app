import type { ReactNode } from 'react';
import { Redirect, router, usePathname } from 'expo-router';
import { useSessao } from '../sessao/SessaoProvider';
import { moduloDesligadoDaTela, podeAcessarTela, visualizacaoDoEditor } from '../dominio/permissoes';
import { ModuloDesligado, SemPermissao } from './Estados';
import { Tela } from './Tela';

export function Permitido({codigo,children}:{codigo:string;children:ReactNode}) {
  const {pode}=useSessao();return pode(codigo)?<>{children}</>:null;
}
/** Não monta a tela nem suas buscas quando falta permissão. A proteção de dados continua na API. */
export function GuardaDePermissao({children}:{children:ReactNode}) {
  const caminho=usePathname();const {pode,pagamentosHabilitados,vitrineHabilitada,whatsappConversasHabilitado,perfilEquipe,soAlunosProprios}=useSessao();
  const permite=(c:string)=>podeAcessarTela(c,pode,pagamentosHabilitados,!!perfilEquipe?.acessoTotal,vitrineHabilitada,soAlunosProprios);
  if(!permite(caminho)) {
    // Quem só vê e abre o `…/editar` vai à visualização do item, sem passar por "sem acesso" (D4 do modo somente leitura).
    const visualizacao=visualizacaoDoEditor(caminho);
    if(visualizacao&&permite(visualizacao)) return <Redirect href={visualizacao as never} />;
    const inicio = caminho.startsWith('/aluno') ? '/aluno' : '/treinador';
    const acao = { rotulo: 'Voltar ao início', aoTocar: () => router.replace(inicio) };
    // Módulo desligado ganha da permissão: ninguém, nem o administrador, abriria a tela pedindo acesso (C4).
    const desligado = moduloDesligadoDaTela(caminho, pagamentosHabilitados, vitrineHabilitada, whatsappConversasHabilitado);
    return <Tela>{desligado ? <ModuloDesligado {...desligado} acao={acao} /> : <SemPermissao acao={acao} />}</Tela>;
  }
  return <>{children}</>;
}
