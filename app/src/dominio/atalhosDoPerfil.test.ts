import { atalhosDoPerfil } from './atalhosDoPerfil';
import { TELAS, voltarAutomatico } from './telas';

const ids = (permitidas = TELAS, favoritos: string[] = []) => atalhosDoPerfil(permitidas, favoritos).map((a) => a.id);
const FIXAS = ['mensagens', 'agenda', 'interessados', 'financeiro', 'contratos', 'numeros', 'comunidade', 'posts', 'vitrine', 'automacoes', 'satisfacao', 'sem-registro'];

describe('atalhos do Perfil no celular', () => {
  it('sem favoritas, as fixas na ordem, todas com a explicação', () => {
    expect(ids()).toEqual(FIXAS);
    expect(atalhosDoPerfil(TELAS, []).every((a) => a.detalhe)).toBe(true);
  });

  it('as favoritas primeiro, na ordem marcada e sem repetir', () => {
    expect(ids(TELAS, ['numeros', 'equipe', 'numeros', 'agenda'])).toEqual(['numeros', 'equipe', 'agenda', ...FIXAS.filter((i) => i !== 'numeros' && i !== 'agenda')]);
  });

  it('favorita que já está na barra ou no Perfil, ação e tela que não existe não entram', () => {
    expect(ids(TELAS, ['alunos', 'ajuda', 'seguranca', 'novo-aluno', 'inventada'])).toEqual(FIXAS);
  });

  it('sem a permissão, nem fixa nem favorita', () => {
    const permitidas = TELAS.filter((t) => ['agenda', 'posts'].includes(t.id));
    expect(ids(permitidas, ['financeiro', 'posts'])).toEqual(['posts', 'agenda']);
    expect(ids([], ['financeiro'])).toEqual([]);
  });

  it('todo atalho fixo tem a seta de voltar no celular', () => {
    for (const a of atalhosDoPerfil(TELAS, [])) expect(voltarAutomatico(a.href, true)).toBeDefined();
  });
});
