import type { PerfilEquipe } from '../api/equipeTipos';
/** Espelha as dependências do catálogo da API (`CatalogoPermissoes.DEPENDENCIAS`, conferido em `perfilEquipe.test.ts`); o servidor valida novamente. */
export const DEPENDENCIAS_DE_PERMISSAO:Readonly<Record<string,readonly string[]>> = {
  ALUNO_ALTERAR:['ALUNO_LER'],ALUNO_CONVITE:['ALUNO_LER'],WHATSAPP_CONVERSAS_VER:['ALUNO_LER'],WHATSAPP_CONVERSAS_RESPONDER:['WHATSAPP_CONVERSAS_VER','ALUNO_LER'],ALUNO_SENSIVEL_LER:['ALUNO_LER'],
  ALUNO_SENSIVEL_ALTERAR:['ALUNO_SENSIVEL_LER'],PASTA_ALTERAR:['ALUNO_LER'],INSCRICAO_ALTERAR:['INSCRICAO_LER'],REGISTRO_REAGIR:['REGISTRO_LER'],
  AGENDA_LER:['ALUNO_LER'],AGENDA_ALTERAR:['AGENDA_LER'],
  ALUNO_EXPORTAR:['ALUNO_LER','ALUNO_SENSIVEL_LER'],ALUNO_ANONIMIZAR:['ALUNO_ALTERAR','ALUNO_SENSIVEL_ALTERAR'],
  TREINO_ALTERAR:['TREINO_LER'],TREINO_PUBLICAR:['TREINO_LER','TREINO_ALTERAR'],COMUNIDADE_MODERAR:['TREINO_LER'],
  DIETA_ALTERAR:['DIETA_LER'],DIETA_PUBLICAR:['DIETA_LER','DIETA_ALTERAR'],
  ATUALIZACAO_LER:['ALUNO_SENSIVEL_LER'],ATUALIZACAO_RESPONDER:['ATUALIZACAO_LER'],REGRA_ATENCAO_ALTERAR:['ATUALIZACAO_LER'],
  EXAME_LER:['ALUNO_SENSIVEL_LER'],EXAME_ALTERAR:['EXAME_LER'],
  ANAMNESE_LER:['ALUNO_SENSIVEL_LER'],ANAMNESE_ALTERAR:['ANAMNESE_LER'],FOTO_HISTORICA_ALTERAR:['ATUALIZACAO_LER'],
  BIBLIOTECA_ALTERAR:['BIBLIOTECA_LER'],ERGOGENICO_LER:['BIBLIOTECA_LER'],ERGOGENICO_ALTERAR:['ERGOGENICO_LER'],MODELO_ALTERAR:['MODELO_LER'],MODELO_APLICAR:['MODELO_LER'],QUESTIONARIO_ALTERAR:['QUESTIONARIO_LER'],
  USUARIO_ALTERAR:['EQUIPE_LER'],PERFIL_ALTERAR:['EQUIPE_LER'],
  FINANCEIRO_LER:['ALUNO_LER'],FINANCEIRO_ALTERAR:['FINANCEIRO_LER'],
  VITRINE_ALTERAR:['VITRINE_LER'],CONTRATO_LER:['ALUNO_LER','ALUNO_SENSIVEL_LER'],CONTRATO_ALTERAR:['CONTRATO_LER'],
  SATISFACAO_LER:['ALUNO_LER'],SATISFACAO_ALTERAR:['SATISFACAO_LER'],LAYOUT_ALTERAR:['LAYOUT_LER'],
};
const dependencias=DEPENDENCIAS_DE_PERMISSAO;
export function completarPermissoes(codigos:readonly string[]):string[] {
  const conjunto=new Set(codigos);
  for(const codigo of conjunto) for(const exigida of dependencias[codigo]??[]) conjunto.add(exigida);
  return [...conjunto];
}
export function desmarcarPermissoes(atuais:readonly string[],remover:readonly string[]):string[] {
  const conjunto=new Set(atuais);remover.forEach(c=>conjunto.delete(c));
  let mudou=true;
  while(mudou){mudou=false;for(const codigo of conjunto) if((dependencias[codigo]??[]).some(c=>!conjunto.has(c))){conjunto.delete(codigo);mudou=true;}}
  return [...conjunto];
}
/** Permissões marcadas que precisam diretamente de `codigo` (enquanto houver alguma, ele fica marcado e travado). */
export const exigidaPor=(codigo:string,marcadas:ReadonlySet<string>)=>[...marcadas].filter(c=>(dependencias[c]??[]).includes(codigo));

/**
 * Teto de permissões, só para apresentação (espelha `EquipeService` da API, que decide de verdade):
 * Administrador só administrador atribui; ninguém dá permissão que não tem; quem não é administrador não mexe em
 * administrador, no próprio perfil nem no perfil que usa; e só altera membro cujo perfil atual cabe no teto.
 * A trava "Só os próprios alunos" reduz poder (D9 de `docs/planos/permissoes-da-equipe-01-12.md`): quem a tem só edita,
 * duplica, apaga, atribui, convida e cancela convite de perfil que também a tenha (`EquipeService.exigirDentroDoTeto`).
 */
export interface AtorEquipe { administrador:boolean; perfilId:string|null; usuarioId:string|null; tem:(codigo:string)=>boolean; soAlunosProprios?:boolean }
const foraDaTrava=(ator:AtorEquipe,p:Pick<PerfilEquipe,'soAlunosProprios'>)=>ator.soAlunosProprios===true&&p.soAlunosProprios!==true;
const cabeNoTeto=(ator:AtorEquipe,p:Pick<PerfilEquipe,'permissoes'|'soAlunosProprios'>)=>ator.administrador||(p.permissoes.every(ator.tem)&&!foraDaTrava(ator,p));
export const permissaoMarcavel=(ator:AtorEquipe,codigo:string)=>ator.administrador||ator.tem(codigo);
const podeAtribuir=(ator:AtorEquipe,p:PerfilEquipe)=>ator.administrador||(!p.acessoTotal&&cabeNoTeto(ator,p));
/** Opções de perfil ao convidar (sem membro) ou editar um membro: o perfil atual do membro continua na lista. */
export function perfisAtribuiveis(ator:AtorEquipe,perfis:readonly PerfilEquipe[],membro?:{id:string;perfilId:string}) {
  if(membro&&!ator.administrador&&membro.id===ator.usuarioId) return perfis.filter(p=>p.id===membro.perfilId);
  return perfis.filter(p=>p.id===membro?.perfilId||(p.ativo&&podeAtribuir(ator,p)));
}
/** Quem não é administrador só altera (e renova convite de) membro cujo perfil ATUAL cabe no teto dele. */
export function podeEditarMembro(ator:AtorEquipe,membro:{id:string;perfilId:string},perfis:readonly PerfilEquipe[]) {
  if(ator.administrador) return true;
  const perfil=perfis.find(p=>p.id===membro.perfilId);
  return !!perfil&&podeAtribuir(ator,perfil);
}
export const podeEditarPerfil=(ator:AtorEquipe,p:PerfilEquipe)=>!p.sistema&&(ator.administrador||(p.id!==ator.perfilId&&cabeNoTeto(ator,p)));
/** Por que o perfil não tem "Editar", em texto claro no lugar do botão; `null` quando `podeEditarPerfil` deixa. */
export function motivoSemEditarPerfil(ator:AtorEquipe,p:PerfilEquipe):string|null {
  if(podeEditarPerfil(ator,p))return null;
  if(p.sistema)return 'Perfil do sistema: não pode ser editado nem excluído.';
  if(p.id===ator.perfilId)return 'É o seu perfil: só um administrador o altera.';
  if(foraDaTrava(ator,p)&&p.permissoes.every(ator.tem))return 'Não tem a opção “Só os próprios alunos”, que o seu perfil tem: só um administrador o altera.';
  return 'Tem permissões que você não tem: só um administrador o altera.';
}
/** Convite pendente só é cancelado por quem poderia convidar para aquele perfil (a API decide de verdade). */
export const podeCancelarConvite=(ator:AtorEquipe,convite:{convitePendente:boolean;perfilId:string},perfis:readonly PerfilEquipe[])=>{
  const perfil=perfis.find(p=>p.id===convite.perfilId);
  return convite.convitePendente&&!!perfil&&podeAtribuir(ator,perfil);
};
export const podeDuplicarPerfil=(ator:AtorEquipe,p:PerfilEquipe)=>podeAtribuir(ator,p);
/**
 * "Convidar membro" com a trava: só se houver perfil que ela possa atribuir (um que também tenha a trava); sem nenhum, o
 * botão some em vez de abrir uma folha que a API recusaria (403). Sem a trava, a regra de sempre (o botão aparece).
 */
export const podeConvidar=(ator:AtorEquipe,perfis:readonly PerfilEquipe[])=>ator.soAlunosProprios!==true||perfisAtribuiveis(ator,perfis).length>0;
/** "Excluir" segue o teto de editar para quem tem a trava (a API confere o teto ao apagar). */
export const podeExcluirPerfil=(ator:AtorEquipe,p:PerfilEquipe)=>!p.sistema&&(ator.soAlunosProprios!==true||podeEditarPerfil(ator,p));
/**
 * Resumo do perfil no cartão de escolha do "Editar membro": "Acesso total" no perfil de acesso total (a API manda todos os
 * códigos nele); senão "N permissões", mais " · vê dados sensíveis" com `ALUNO_SENSIVEL_LER`. Sem o catálogo: conta o que vem.
 */
export function resumoDoPerfil(p:Pick<PerfilEquipe,'acessoTotal'|'permissoes'>):string {
  if(p.acessoTotal)return 'Acesso total';
  const n=p.permissoes.length;
  return `${n} ${n===1?'permissão':'permissões'}${p.permissoes.includes('ALUNO_SENSIVEL_LER')?' · vê dados sensíveis':''}`;
}
