import {
  alternarGrupoRecolhido,
  GRUPOS_DO_MENU,
  gruposDoMenu,
  gruposRecolhidos,
  itemAtivo,
  MENU_DO_TREINADOR,
  naConta,
  naOrdemDoMenu,
  posicaoNoMenu,
  resumoDoGrupoRecolhido,
  rotuloCurtoDoMenu,
  rumoAoSubmenu,
  sinaisDoIconeDoGrupo,
  topoDoSubmenu,
  type GrupoDoMenu,
} from './gruposDoMenu';

const item = (rotulo: string, grupo?: GrupoDoMenu) => ({ rotulo, grupo });

describe('gruposDoMenu', () => {
  it('sem grupo em nenhum item, devolve um bloco só, sem título, na ordem do array', () => {
    expect(gruposDoMenu([item('Início'), item('Alunos'), item('Biblioteca')])).toEqual([
      { grupo: undefined, itens: [item('Início'), item('Alunos'), item('Biblioteca')] },
    ]);
  });

  it('Início fora de grupo no topo e os grupos na ordem em que aparecem', () => {
    const blocos = gruposDoMenu([
      item('Início'),
      item('Alunos', 'Acompanhamento'),
      item('Agenda', 'Acompanhamento'),
      item('Biblioteca', 'Conteúdo'),
      item('Interessados', 'Vendas'),
      item('Financeiro', 'Gestão'),
      item('Números', 'Gestão'),
    ]);
    expect(blocos.map((b) => [b.grupo, b.itens.map((i) => i.rotulo)])).toEqual([
      [undefined, ['Início']],
      ['Acompanhamento', ['Alunos', 'Agenda']],
      ['Conteúdo', ['Biblioteca']],
      ['Vendas', ['Interessados']],
      ['Gestão', ['Financeiro', 'Números']],
    ]);
  });

  it('item fora do lugar entra no grupo dele sem mudar a ordem dos outros', () => {
    const blocos = gruposDoMenu([item('Alunos', 'Acompanhamento'), item('Números', 'Gestão'), item('Agenda', 'Acompanhamento')]);
    expect(blocos.map((b) => b.itens.map((i) => i.rotulo))).toEqual([['Alunos', 'Agenda'], ['Números']]);
  });

  it('grupo sem item permitido não vira bloco', () => {
    // O perfil só vê Alunos e Números: "Conteúdo" e "Vendas" não têm nenhum item depois do filtro de permissão.
    const blocos = gruposDoMenu([item('Alunos', 'Acompanhamento'), item('Números', 'Gestão')]);
    expect(blocos.map((b) => b.grupo)).toEqual(['Acompanhamento', 'Gestão']);
  });

  it('lista vazia, nenhum bloco', () => {
    expect(gruposDoMenu([])).toEqual([]);
  });
});

describe('gruposRecolhidos', () => {
  const todos: GrupoDoMenu[] = [...GRUPOS_DO_MENU];

  it('devolve os salvos que têm item permitido, na ordem do menu', () => {
    expect(gruposRecolhidos(['Gestão', 'Acompanhamento'], todos)).toEqual(['Acompanhamento', 'Gestão']);
    expect(gruposRecolhidos([], todos)).toEqual([]);
  });

  it('o grupo da tela aberta recolhe como os outros: a função não conhece a tela (D9, 19/11)', () => {
    expect(gruposRecolhidos(['Acompanhamento', 'Gestão'], todos)).toEqual(['Acompanhamento', 'Gestão']);
    // Início (sem grupo) entre os blocos não muda nada.
    expect(gruposRecolhidos(['Gestão'], [undefined, ...todos])).toEqual(['Gestão']);
  });

  it('id desconhecido é ignorado', () => {
    expect(gruposRecolhidos(['Inexistente', '', 'Conteúdo'], todos)).toEqual(['Conteúdo']);
  });

  it('grupo sem item permitido continua sumindo: não aparece nem recolhido', () => {
    expect(gruposRecolhidos(['Gestão', 'Conteúdo'], ['Conteúdo', 'Vendas'])).toEqual(['Conteúdo']);
  });

  it('preferência salva com os grupos antigos (Negócio, Configurações) é ignorada sem quebrar os novos', () => {
    expect(gruposRecolhidos(['Negócio', 'Configurações', 'Vendas'], todos)).toEqual(['Vendas']);
  });
});

describe('alternarGrupoRecolhido', () => {
  it('recolhe o grupo aberto e abre o recolhido', () => {
    expect(alternarGrupoRecolhido([], 'Gestão')).toEqual(['Gestão']);
    expect(alternarGrupoRecolhido(['Gestão'], 'Gestão')).toEqual([]);
  });

  it('mantém a ordem do menu, sem repetir, e descarta o que não é grupo', () => {
    expect(alternarGrupoRecolhido(['Gestão', 'Gestão', 'Xis'], 'Acompanhamento')).toEqual(['Acompanhamento', 'Gestão']);
    expect(alternarGrupoRecolhido(['Gestão', 'Conteúdo', 'Gestão'], 'Conteúdo')).toEqual(['Gestão']);
  });
});

describe('resumoDoGrupoRecolhido', () => {
  const conta = (numero: number, descricao = 'para revisar') => ({ contagem: { numero, descricao } });

  it('soma as contagens dos itens e guarda as partes maiores que zero', () => {
    expect(resumoDoGrupoRecolhido([conta(3), conta(1, 'inscrição nova'), conta(0, 'outra')])).toEqual({
      numero: 4,
      ponto: false,
      partes: [{ numero: 3, descricao: 'para revisar' }, { numero: 1, descricao: 'inscrição nova' }],
    });
  });

  it('item sem contagem conta como ausente: a soma só usa os que têm', () => {
    expect(resumoDoGrupoRecolhido([{}, conta(2), { ponto: false }]).numero).toBe(2);
  });

  it('nenhum item com contagem: numero nulo, nunca zero inventado', () => {
    expect(resumoDoGrupoRecolhido([{}, { ponto: false }]).numero).toBeNull();
    expect(resumoDoGrupoRecolhido([]).numero).toBeNull();
  });

  it('contagem presente e zero soma zero (a tela não a mostra)', () => {
    expect(resumoDoGrupoRecolhido([conta(0)])).toEqual({ numero: 0, ponto: false, partes: [] });
  });

  it('o ponto vale com algum item com ponto e sem contagem maior que zero; "inferior" é só da barra do celular', () => {
    expect(resumoDoGrupoRecolhido([{ ponto: true }, {}]).ponto).toBe(true);
    expect(resumoDoGrupoRecolhido([{ ponto: true, ...conta(0) }]).ponto).toBe(true);
    expect(resumoDoGrupoRecolhido([{ ponto: true, ...conta(2) }]).ponto).toBe(false);
    expect(resumoDoGrupoRecolhido([{ ponto: 'inferior' }]).ponto).toBe(false);
    expect(resumoDoGrupoRecolhido([{ ponto: false }]).ponto).toBe(false);
  });
});

describe('rotuloCurtoDoMenu', () => {
  it('usa o curto quando existe e o nome inteiro quando não', () => {
    expect(rotuloCurtoDoMenu({ rotulo: 'Planejamento', rotuloCurto: 'Planos' })).toBe('Planos');
    expect(rotuloCurtoDoMenu({ rotulo: 'Biblioteca' })).toBe('Biblioteca');
  });
});

describe('MENU_DO_TREINADOR', () => {
  it('Início no topo, os grupos na ordem de GRUPOS_DO_MENU e o rodapé por último', () => {
    expect(MENU_DO_TREINADOR[0]).toEqual({ caminho: '/treinador' });
    const doMeio = MENU_DO_TREINADOR.slice(1).filter((m) => !m.rodape);
    const grupos = doMeio.map((m) => m.grupo);
    expect(grupos.every((g) => g !== undefined)).toBe(true);
    // Cada grupo contínuo: a lista não volta a um grupo que já fechou.
    expect(grupos.filter((g, i) => i === 0 || g !== grupos[i - 1])).toEqual([...GRUPOS_DO_MENU]);
    const rodape = MENU_DO_TREINADOR.slice(1 + doMeio.length);
    expect(rodape.every((m) => m.rodape && !m.grupo)).toBe(true);
  });

  it('o menu do dia a dia tem 17 itens, cada um num lugar só (10/12; Sem registro em 14/12; Automações em 22/12; Mensagens em 29/12; Tarefas, só no computador, em 01/01; Foco, também, em 02/01)', () => {
    const porGrupo = (g: GrupoDoMenu) => MENU_DO_TREINADOR.filter((m) => m.grupo === g).map((m) => m.caminho.replace('/treinador/', ''));
    expect(porGrupo('Acompanhamento')).toEqual(['alunos', 'atualizacoes', 'mensagens', 'sem-registro', 'agenda', 'tarefas', 'foco', 'comunidade', 'satisfacao', 'automacoes']);
    expect(porGrupo('Conteúdo')).toEqual(['planejamento', 'biblioteca']);
    expect(porGrupo('Vendas')).toEqual(['interessados', 'vitrine', 'posts']);
    expect(porGrupo('Gestão')).toEqual(['financeiro', 'contratos', 'numeros']);
    expect(MENU_DO_TREINADOR.filter((m) => m.rodape).map((m) => m.caminho)).toEqual(['/treinador/configuracoes', '/treinador/ajuda', '/treinador/novidades', '/treinador/perfil']);
    const caminhos = MENU_DO_TREINADOR.flatMap((m) => [m.caminho, ...(m.tambem ?? [])]);
    expect(new Set(caminhos).size).toBe(caminhos.length);
  });

  it('a barra do celular (Início, Alunos, Planejamento, Biblioteca, Perfil) segue a ordem do menu', () => {
    const barra = ['/treinador', '/treinador/alunos', '/treinador/planejamento', '/treinador/biblioteca', '/treinador/perfil'];
    expect(MENU_DO_TREINADOR.map((m) => m.caminho).filter((c) => barra.includes(c))).toEqual(barra);
  });
});

describe('naOrdemDoMenu', () => {
  it('ordena pelo menu e preenche grupo, rodapé e tambem, mantendo os outros campos', () => {
    const itens = naOrdemDoMenu([
      { caminho: '/treinador/ajuda', rotulo: 'Ajuda' },
      { caminho: '/treinador', rotulo: 'Início' },
      { caminho: '/treinador/numeros', rotulo: 'Números' },
    ]);
    expect(itens).toEqual([
      { caminho: '/treinador', rotulo: 'Início', grupo: undefined },
      { caminho: '/treinador/numeros', rotulo: 'Números', grupo: 'Gestão' },
      { caminho: '/treinador/ajuda', rotulo: 'Ajuda', grupo: undefined, rodape: 'Ajuda' },
    ]);
  });

  it('item fora do menu é erro de programação', () => {
    expect(() => naOrdemDoMenu([{ caminho: '/treinador/xyz' }])).toThrow('/treinador/xyz');
  });
});

describe('posicaoNoMenu', () => {
  it('o próprio item, a tela aberta por ele (tambem) e a subpágina', () => {
    expect(posicaoNoMenu('/treinador/numeros')).toMatchObject({ grupo: 'Gestão', propria: true });
    expect(posicaoNoMenu('/treinador/equipe')).toMatchObject({ rodape: 'Configurações', propria: false });
    expect(posicaoNoMenu('/treinador/importacao/nova')).toMatchObject({ rodape: 'Configurações', propria: false });
    expect(posicaoNoMenu('/treinador/termos')).toMatchObject({ rodape: 'Configurações', propria: false });
    expect(posicaoNoMenu('/treinador/ajuda')).toMatchObject({ rodape: 'Ajuda', propria: true });
    expect(posicaoNoMenu('/treinador/alunos/novo')).toMatchObject({ grupo: 'Acompanhamento', propria: false });
    expect(posicaoNoMenu('/treinador')).toEqual({ grupo: undefined, indice: 0, propria: true });
  });

  it('caminho fora do menu (nem item, nem tambem, nem subpágina) é null; a raiz não vira pai de tudo', () => {
    expect(posicaoNoMenu('/treinador/xyz')).toBeNull();
    expect(posicaoNoMenu('/aluno')).toBeNull();
  });
});

describe('naConta', () => {
  it('as telas do menu da conta, e as subpáginas delas, acendem o botão da conta', () => {
    expect(naConta('/treinador/marca')).toBe(true);
    // Configurações é um atalho próprio (o realce do botão vem do item, no `CartaoDoUsuario`), não uma tela da conta.
    expect(naConta('/treinador/configuracoes')).toBe(false);
    expect(naConta('/treinador/ajustes')).toBe(true);
    expect(naConta('/treinador/minha-conta/faturas')).toBe(true);
    expect(naConta('/treinador')).toBe(false);
    expect(naConta('/treinador/perfil')).toBe(false);
    expect(naConta('/treinador/marcador')).toBe(false);
  });
});

// menu: recolher e submenu (18/11)
describe('itemAtivo', () => {
  it('o caminho e as subpáginas; a raiz exata só no próprio caminho', () => {
    expect(itemAtivo({ caminho: '/treinador/alunos' }, '/treinador/alunos/123', true)).toBe(true);
    expect(itemAtivo({ caminho: '/treinador/alunos' }, '/treinador/alunos-x', true)).toBe(false);
    expect(itemAtivo({ caminho: '/treinador', exato: true }, '/treinador/alunos', true)).toBe(false);
    expect(itemAtivo({ caminho: '/treinador', exato: true }, '/treinador', true)).toBe(true);
  });

  it('tambem vale nos dois; tambemNoCelular só na barra do celular', () => {
    const ajuda = { caminho: '/treinador/ajuda', tambem: ['/treinador/termos'], tambemNoCelular: ['/treinador/equipe'] };
    expect(itemAtivo(ajuda, '/treinador/termos', true)).toBe(true);
    expect(itemAtivo(ajuda, '/treinador/equipe', true)).toBe(false);
    expect(itemAtivo(ajuda, '/treinador/equipe', false)).toBe(true);
  });
});

describe('sinaisDoIconeDoGrupo', () => {
  const itens = [
    { caminho: '/treinador/alunos' },
    { caminho: '/treinador/atualizacoes', ponto: true, contagem: { numero: 1234, descricao: 'para revisar' } },
  ];

  it('atual pelo item da tela aberta; o ponto vale mesmo com contagem e o nome leva a contagem', () => {
    expect(sinaisDoIconeDoGrupo(itens, '/treinador/alunos/1')).toEqual({ atual: true, ponto: true, sinais: ['1.234 para revisar'] });
  });

  it('tela de fora do grupo, sem pendência: nada', () => {
    expect(sinaisDoIconeDoGrupo([{ caminho: '/treinador/alunos' }], '/treinador/meus-dados')).toEqual({ atual: false, ponto: false, sinais: [] });
  });

  it('só o ponto, sem contagem: "pendência"; o "inferior" da barra do celular não conta', () => {
    expect(sinaisDoIconeDoGrupo([{ caminho: '/a', ponto: true }], '/b').sinais).toEqual(['pendência']);
    expect(sinaisDoIconeDoGrupo([{ caminho: '/a', ponto: 'inferior' }], '/b')).toEqual({ atual: false, ponto: false, sinais: [] });
  });
});

describe('topoDoSubmenu', () => {
  it('fica no topo do ícone quando cabe', () => {
    expect(topoDoSubmenu(100, 200, 720)).toBe(100);
  });

  it('sobe o necessário para não passar do pé, com a folga', () => {
    expect(topoDoSubmenu(600, 200, 720)).toBe(512);
  });

  it('nunca acima da folga do topo, mesmo maior que a janela; sem medida, fica no ícone', () => {
    expect(topoDoSubmenu(300, 900, 720)).toBe(8);
    expect(topoDoSubmenu(-20, null, 720)).toBe(8);
    expect(topoDoSubmenu(300, null, 720)).toBe(300);
  });
});

describe('rumoAoSubmenu', () => {
  const submenu = { esquerda: 76, topo: 333, altura: 220 };

  it('travessia diagonal para baixo rumo ao último item do submenu é reconhecida', () => {
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 50, y: 395 }, submenu)).toBe(true);
  });

  it('travessia diagonal para cima quando o submenu foi empurrado por topoDoSubmenu é reconhecida', () => {
    expect(rumoAoSubmenu({ x: 36, y: 520 }, { x: 50, y: 480 }, { esquerda: 76, topo: 340, altura: 220 })).toBe(true);
  });

  it('travessia horizontal direta e entrada até a margem da borda esquerda do submenu são reconhecidas', () => {
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 65, y: 355 }, submenu)).toBe(true);
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 80, y: 355 }, submenu)).toBe(true);
  });

  it('movimento puramente vertical pelo trilho ou com dx <= 1 troca imediatamente', () => {
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 36, y: 400 }, submenu)).toBe(false);
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 37, y: 400 }, submenu)).toBe(false);
  });

  it('movimento para a esquerda nunca mantém o submenu anterior', () => {
    expect(rumoAoSubmenu({ x: 45, y: 355 }, { x: 30, y: 355 }, submenu)).toBe(false);
  });

  it('ponto fora do cone vertical (acima de topo - folga ou abaixo de topo + altura + folga) retorna falso', () => {
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 50, y: 300 }, submenu)).toBe(false);
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 50, y: 580 }, submenu)).toBe(false);
    // Ponto na folga de 16 px acima do topo: aceito com folga padrão, recusado com folga 0.
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 76, y: 325 }, submenu)).toBe(true);
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 76, y: 325 }, submenu, 0)).toBe(false);
  });

  it('submenu com altura <= 0, origem já à direita ou ponto além de esquerda + 4 retornam falso', () => {
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 50, y: 355 }, { esquerda: 76, topo: 333, altura: 0 })).toBe(false);
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 50, y: 355 }, { esquerda: 76, topo: 333, altura: -10 })).toBe(false);
    expect(rumoAoSubmenu({ x: 36, y: 355 }, { x: 81, y: 355 }, submenu)).toBe(false);
    expect(rumoAoSubmenu({ x: 76, y: 355 }, { x: 78, y: 355 }, submenu)).toBe(false);
  });
});
