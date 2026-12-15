import type { PerfilEquipe } from '../api/equipeTipos';
import { completarPermissoes,desmarcarPermissoes,perfisAtribuiveis,permissaoMarcavel,podeCancelarConvite,podeConvidar,podeDuplicarPerfil,podeEditarMembro,podeEditarPerfil,podeExcluirPerfil,motivoSemEditarPerfil,resumoDoPerfil,type AtorEquipe } from './perfilEquipe';
describe('seleção de permissões de perfil',()=>{
  it('feedback marca a cadeia de leitura sensível e cadastro',()=>{
    expect(completarPermissoes(['ATUALIZACAO_RESPONDER'])).toEqual(expect.arrayContaining(['ATUALIZACAO_RESPONDER','ATUALIZACAO_LER','ALUNO_SENSIVEL_LER','ALUNO_LER']));
  });
  it('retirar leitura sensível também retira feedback sem retirar dieta',()=>{
    const atuais=completarPermissoes(['ATUALIZACAO_RESPONDER','DIETA_PUBLICAR']);
    const resultado=desmarcarPermissoes(atuais,['ALUNO_SENSIVEL_LER']);
    expect(resultado).not.toEqual(expect.arrayContaining(['ATUALIZACAO_RESPONDER']));
    expect(resultado).not.toContain('ATUALIZACAO_LER');
    expect(resultado).toEqual(expect.arrayContaining(['DIETA_LER','DIETA_ALTERAR','DIETA_PUBLICAR']));
  });
  it('financeiro: alterar marca ler, que marca a leitura de alunos; tirar a leitura de alunos tira o financeiro', () => {
    expect(completarPermissoes(['FINANCEIRO_ALTERAR'])).toEqual(expect.arrayContaining(['FINANCEIRO_ALTERAR','FINANCEIRO_LER','ALUNO_LER']));
    const atuais=completarPermissoes(['FINANCEIRO_ALTERAR','TREINO_LER']);
    const sem=desmarcarPermissoes(atuais,['ALUNO_LER']);
    expect(sem).not.toContain('FINANCEIRO_LER');
    expect(sem).not.toContain('FINANCEIRO_ALTERAR');
    expect(sem).toContain('TREINO_LER');
    expect(desmarcarPermissoes(atuais,['FINANCEIRO_LER'])).not.toContain('FINANCEIRO_ALTERAR');
  });
  it('moderar a comunidade marca a leitura do treino (com que a tela abre) e não depende de alterar treino',()=>{
    expect(completarPermissoes(['COMUNIDADE_MODERAR'])).toEqual(['COMUNIDADE_MODERAR','TREINO_LER']);
    expect(desmarcarPermissoes(completarPermissoes(['COMUNIDADE_MODERAR','TREINO_ALTERAR']),['TREINO_ALTERAR'])).toContain('COMUNIDADE_MODERAR');
    expect(desmarcarPermissoes(completarPermissoes(['COMUNIDADE_MODERAR']),['TREINO_LER'])).not.toContain('COMUNIDADE_MODERAR');
  });
  it('uma seção inteira pode ser removida sem permissões dependentes órfãs',()=>{
    const atuais=completarPermissoes(['TREINO_PUBLICAR','ALUNO_CONVITE']);
    expect(desmarcarPermissoes(atuais,['TREINO_LER','TREINO_ALTERAR'])).toEqual(expect.arrayContaining(['ALUNO_LER','ALUNO_CONVITE']));
    expect(desmarcarPermissoes(atuais,['TREINO_LER','TREINO_ALTERAR'])).not.toContain('TREINO_PUBLICAR');
  });
});

describe('teto de permissões na tela (espelha a API)',()=>{
  const perfil=(id:string,permissoes:string[],extra:Partial<PerfilEquipe>={}):PerfilEquipe=>({id,nome:id,descricao:null,acessoTotal:false,sistema:false,ativo:true,permissoes,usuarios:0,versao:0,...extra});
  const admin=perfil('admin',['EQUIPE_LER','USUARIO_ALTERAR','PERFIL_ALTERAR','ALUNO_LER','ALUNO_SENSIVEL_LER'],{acessoTotal:true,sistema:true});
  const gestor=perfil('gestor',['EQUIPE_LER','USUARIO_ALTERAR','PERFIL_ALTERAR']);
  const leitura=perfil('leitura',['EQUIPE_LER']);
  const nutri=perfil('nutri',['ALUNO_LER','ALUNO_SENSIVEL_LER']);
  const inativo=perfil('inativo',['EQUIPE_LER'],{ativo:false});
  const ator=(codigos:string[],extra:Partial<AtorEquipe>={}):AtorEquipe=>({administrador:false,perfilId:'gestor',usuarioId:'eu',tem:c=>codigos.includes(c),...extra});
  const membroGestor=ator(gestor.permissoes);
  const administrador=ator([],{administrador:true,perfilId:'admin'});
  it('quem não é administrador não vê o Administrador nem perfis maiores que o seu',()=>{
    expect(perfisAtribuiveis(membroGestor,[admin,gestor,leitura,nutri,inativo]).map(p=>p.id)).toEqual(['gestor','leitura']);
    expect(perfisAtribuiveis(administrador,[admin,gestor,leitura,nutri,inativo]).map(p=>p.id)).toEqual(['admin','gestor','leitura','nutri']);
  });
  it('não mexe em administrador; no próprio cadastro o perfil não muda',()=>{
    expect(podeEditarMembro(membroGestor,{id:'outro',perfilId:'admin'},[admin,gestor])).toBe(false);
    expect(podeEditarMembro(membroGestor,{id:'outro',perfilId:'leitura'},[admin,leitura])).toBe(true);
    expect(podeEditarMembro(membroGestor,{id:'outro',perfilId:'nutri'},[nutri])).toBe(false);
    expect(podeEditarMembro(membroGestor,{id:'eu',perfilId:'gestor'},[gestor])).toBe(true);
    expect(podeEditarMembro(membroGestor,{id:'outro',perfilId:'sumiu'},[gestor])).toBe(false);
    expect(podeEditarMembro(administrador,{id:'outro',perfilId:'admin'},[admin])).toBe(true);
    expect(perfisAtribuiveis(membroGestor,[admin,gestor,leitura],{id:'eu',perfilId:'gestor'}).map(p=>p.id)).toEqual(['gestor']);
    // membro com perfil maior que o do ator: o perfil atual continua na lista (a tela nem abre a edição: podeEditarMembro)
    expect(perfisAtribuiveis(membroGestor,[gestor,nutri],{id:'outro',perfilId:'nutri'}).map(p=>p.id)).toEqual(['gestor','nutri']);
  });
  it('cancelar convite pendente segue o mesmo teto de quem convida',()=>{
    expect(podeCancelarConvite(membroGestor,{convitePendente:true,perfilId:'leitura'},[admin,gestor,leitura])).toBe(true);
    expect(podeCancelarConvite(membroGestor,{convitePendente:true,perfilId:'admin'},[admin,gestor,leitura])).toBe(false);
    expect(podeCancelarConvite(membroGestor,{convitePendente:true,perfilId:'nutri'},[admin,gestor,nutri])).toBe(false);
    expect(podeCancelarConvite(administrador,{convitePendente:true,perfilId:'admin'},[admin])).toBe(true);
    expect(podeCancelarConvite(administrador,{convitePendente:false,perfilId:'leitura'},[leitura])).toBe(false);
  });
  it('editar e duplicar perfil só dentro do teto, nunca o perfil que usa',()=>{
    expect(podeEditarPerfil(membroGestor,gestor)).toBe(false);
    expect(podeEditarPerfil(membroGestor,leitura)).toBe(true);
    expect(podeEditarPerfil(membroGestor,nutri)).toBe(false);
    expect(podeEditarPerfil(administrador,admin)).toBe(false);
    expect(podeDuplicarPerfil(membroGestor,admin)).toBe(false);
    expect(podeDuplicarPerfil(membroGestor,gestor)).toBe(true);
    expect(podeDuplicarPerfil(administrador,admin)).toBe(true);
    expect(permissaoMarcavel(membroGestor,'ALUNO_SENSIVEL_LER')).toBe(false);
    expect(permissaoMarcavel(membroGestor,'EQUIPE_LER')).toBe(true);
    expect(permissaoMarcavel(administrador,'ALUNO_SENSIVEL_LER')).toBe(true);
  });
  it('sem "Editar", o motivo em texto: perfil do sistema, o próprio perfil ou acima do teto',()=>{
    expect(motivoSemEditarPerfil(membroGestor,leitura)).toBeNull();
    expect(motivoSemEditarPerfil(administrador,admin)).toMatch(/^Perfil do sistema/);
    expect(motivoSemEditarPerfil(membroGestor,admin)).toMatch(/^Perfil do sistema/);
    expect(motivoSemEditarPerfil(membroGestor,gestor)).toMatch(/^É o seu perfil/);
    expect(motivoSemEditarPerfil(membroGestor,nutri)).toMatch(/^Tem permissões que você não tem/);
  });
  it('trava "Só os próprios alunos": quem a tem só mexe em perfil que também a tenha (D9 da API)',()=>{
    const travado=ator(gestor.permissoes,{soAlunosProprios:true});
    const leituraTravada={...leitura,id:'leitura-travada',soAlunosProprios:true};
    expect(podeEditarPerfil(travado,leitura)).toBe(false);
    expect(podeEditarPerfil(travado,leituraTravada)).toBe(true);
    expect(motivoSemEditarPerfil(travado,leitura)).toMatch(/Só os próprios alunos/);
    expect(podeDuplicarPerfil(travado,leitura)).toBe(false);
    expect(podeDuplicarPerfil(travado,leituraTravada)).toBe(true);
    expect(podeExcluirPerfil(travado,leitura)).toBe(false);
    expect(podeExcluirPerfil(travado,leituraTravada)).toBe(true);
    expect(perfisAtribuiveis(travado,[admin,gestor,leitura,leituraTravada]).map(p=>p.id)).toEqual(['leitura-travada']);
    expect(podeEditarMembro(travado,{id:'outro',perfilId:'leitura'},[leitura])).toBe(false);
    expect(podeCancelarConvite(travado,{convitePendente:true,perfilId:'leitura'},[leitura])).toBe(false);
    expect(podeConvidar(travado,[admin,gestor,leitura])).toBe(false);
    expect(podeConvidar(travado,[leituraTravada])).toBe(true);
    // Sem a trava, nada muda (o perfil travado reduz poder: cabe no teto de qualquer um).
    expect(podeEditarPerfil(membroGestor,leituraTravada)).toBe(true);
    expect(podeConvidar(membroGestor,[])).toBe(true);
    expect(podeExcluirPerfil(membroGestor,nutri)).toBe(true);
  });
});

test('alterar interessados leva junto o ler, e desmarcar o ler tira o alterar', () => {
  expect(completarPermissoes(['INSCRICAO_ALTERAR']).sort()).toEqual(['INSCRICAO_ALTERAR', 'INSCRICAO_LER']);
  expect(desmarcarPermissoes(['INSCRICAO_ALTERAR', 'INSCRICAO_LER'], ['INSCRICAO_LER'])).toEqual([]);
});

test('VITRINE_ALTERAR puxa VITRINE_LER e tirar a leitura tira a escrita',()=>{
  expect(completarPermissoes(['VITRINE_ALTERAR'])).toEqual(expect.arrayContaining(['VITRINE_ALTERAR','VITRINE_LER']));
  expect(desmarcarPermissoes(completarPermissoes(['VITRINE_ALTERAR']),['VITRINE_LER'])).toEqual([]);
});

describe('resumoDoPerfil', () => {
  it('acesso total, contagem, singular e dado sensível', () => {
    expect(resumoDoPerfil({ acessoTotal: true, permissoes: ['ALUNO_LER'] })).toBe('Acesso total');
    expect(resumoDoPerfil({ acessoTotal: false, permissoes: ['ALUNO_LER'] })).toBe('1 permissão');
    expect(resumoDoPerfil({ acessoTotal: false, permissoes: ['ALUNO_LER', 'ALUNO_SENSIVEL_LER'] })).toBe('2 permissões · vê dados sensíveis');
    expect(resumoDoPerfil({ acessoTotal: false, permissoes: [] })).toBe('0 permissões');
  });
});
