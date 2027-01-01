/**
 * `soAlunosProprios` (R1128-C38): quem usa o perfil vê e edita só os alunos de quem é responsável (a API filtra e devolve
 * 404 nos outros). Opcional na leitura enquanto a API não o manda: ausente = falso.
 */
export interface PerfilEquipe {
  id:string; nome:string; descricao:string|null; acessoTotal:boolean; sistema:boolean; ativo:boolean;
  permissoes:string[]; usuarios:number|null; versao:number; soAlunosProprios?:boolean;
}
export interface PerfilEquipeRequest { nome:string; descricao:string|null; permissoes:string[]; ativo:boolean; soAlunosProprios:boolean; versao:number|null }
export interface PermissaoEquipe { codigo:string; secao:string; modulo:string; descricao:string; sensivel:boolean }
export interface MembroEquipe {
  id:string; nome:string; email:string; perfilId:string; perfilNome:string; ativo:boolean;
  convitePendente:boolean; conviteExpiraEm:string|null; ultimoAcesso:string|null;
  /** Nulo = sem limite (supervisão da equipe, D2); grava só o Administrador, na rota própria. */
  limiteDeAlunos:number|null;
}
/** Código e link para copiar ou compartilhar; só o link não aceita: o aceite pede o código de 6 dígitos que vai ao e-mail convidado. */
export interface ConviteEquipe { codigo:string; link:string; expiraEm:string; emailEnviado:boolean }
export interface ResponsavelEquipe { id:string; nome:string }
/**
 * `resumo` é o texto fixo da ação (repete o nome dela): a tela não o mostra. `objetoNome` é o nome do objeto afetado, já
 * sem o tipo (nulo sem objeto, objeto apagado ou tipo não resolvido) e `origem` é "Web", "App Android", "App iOS" ou nulo.
 * `usuarioPerfil` é o nome do perfil de acesso de quem fez (o atual; nulo para o Sistema, autor sem perfil, como o aluno, ou não encontrado).
 * Os três são opcionais no tipo só para os eventos montados à mão nos testes antigos; a API sempre os manda.
 * `camposAlterados` (21/12): os NOMES dos campos que a ação mudou, prontos para a tela em pt-BR ("Telefone"), nunca o valor;
 * ausente, nulo ou vazio = o detalhe não mostra o bloco.
 */
export interface EventoAuditoria {
  id:string; usuarioId:string|null; nomeUsuario:string; acao:string; entidade:string; entidadeId:string|null; resumo:string; criadoEm:string;
  objetoNome?:string|null; origem?:string|null; usuarioPerfil?:string|null; camposAlterados?:string[]|null;
  /** Quem pediu, quando foi o assistente que fez; aí `nomeUsuario` é o nome dele. */
  aPedidoDe?:string|null;
}
export interface PaginaAuditoria { itens:EventoAuditoria[]; total:number; pagina:number }
