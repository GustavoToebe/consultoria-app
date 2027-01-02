import { abrirPlano, alvosDoItem, catalogoDaInstalacao, moduloDesligadoDaTela, PERMISSOES_DO_PLANO, pode, podeAcessarTela, podeChamarApi, podeNaSessao, rotaDaVisualizacao, rotaDoEditor, rotaDoEditorDoModelo, rotaDoModelo, telaForaDaTrava, visualizacaoDoEditor } from './permissoes';

const ADMIN_SEM_CONTA = ['PAINEL_VER','ALUNO_LER','EQUIPE_LER','MARCA_ALTERAR','AUDITORIA_LER'];
describe('navegação de membros da equipe', () => {
  const assistente = ['PAINEL_VER','ALUNO_LER','ALUNO_ALTERAR','TREINO_LER','DIETA_LER','BIBLIOTECA_LER','MODELO_LER'];
  const acesso = (codigos: string[]) => (codigo: string) => pode(codigos, codigo);
  it('permite a ficha, a biblioteca e a leitura dos planos e do modelo, mas impede telas administrativas do Assistente', () => {
    const tem = acesso(assistente);
    expect(podeAcessarTela('/treinador/alunos/um-id', tem)).toBe(true);
    expect(podeAcessarTela('/treinador/alunos/um-id/relatorio', (c) => c === 'ALUNO_LER')).toBe(false);
    expect(podeAcessarTela('/treinador/alunos/um-id/relatorio', (c) => c === 'ALUNO_LER' || c === 'REGISTRO_LER')).toBe(true);
    expect(podeAcessarTela('/treinador/biblioteca', tem)).toBe(true);
    // Só ler abre a rota do plano e do modelo em leitura (R1130-C26); o editor só monta com o *_ALTERAR (a rota decide).
    for (const caminho of ['/treinador/treinos/um-id','/treinador/dietas/um-id','/treinador/mobilidades/um-id','/treinador/planejamento/modelo/um-id']) {
      expect(podeAcessarTela(caminho, tem)).toBe(true);
    }
    for (const caminho of ['/treinador/marca','/treinador/equipe','/treinador/auditoria','/treinador/atualizacoes/um-id']) {
      expect(podeAcessarTela(caminho, tem)).toBe(false);
    }
  });
  it('Exercícios sem ligação pede publicar treino e ler a biblioteca', () => {
    expect(podeAcessarTela('/treinador/biblioteca/sem-ligacao', acesso(['TREINO_PUBLICAR','BIBLIOTECA_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/biblioteca/sem-ligacao', acesso(['BIBLIOTECA_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/biblioteca/sem-ligacao', acesso(['TREINO_PUBLICAR']))).toBe(false);
  });
  it('sem ler o plano, a rota do plano não abre', () => {
    const tem = acesso(['PAINEL_VER','ALUNO_LER','DIETA_LER']);
    expect(podeAcessarTela('/treinador/dietas/um-id', tem)).toBe(true);
    expect(podeAcessarTela('/treinador/treinos/um-id', tem)).toBe(false);
    expect(podeAcessarTela('/treinador/mobilidades/um-id', tem)).toBe(false);
  });
  it('exige leitura sensível para as respostas e falha fechado sem perfil ou em rota desconhecida', () => {
    expect(podeAcessarTela('/treinador/atualizacoes', acesso(['ATUALIZACAO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/atualizacoes', acesso(['ATUALIZACAO_LER','ALUNO_SENSIVEL_LER']))).toBe(true);
    expect(pode(undefined,'ALUNO_LER')).toBe(false);
    expect(podeAcessarTela('/treinador/desconhecido', () => true)).toBe(false);
    // Página do perfil de acesso (11/12): pede PERFIL_ALTERAR; só ler a equipe não abre.
    expect(podeAcessarTela('/treinador/equipe/perfis/novo', acesso(['EQUIPE_LER','PERFIL_ALTERAR']))).toBe(true);
    expect(podeAcessarTela('/treinador/equipe/perfis/um-id', acesso(['EQUIPE_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/perfil', acesso([]))).toBe(true);
    expect(podeAcessarTela('/treinador/ajuda', acesso([]))).toBe(true);
  });
  it('Configurações (o hub) abre para todo membro, mesmo sem nenhuma permissão', () => {
    expect(podeAcessarTela('/treinador/configuracoes', acesso([]))).toBe(true);
    expect(podeAcessarTela('/treinador/configuracoes', () => false)).toBe(true);
  });
  it('a Agenda abre com as permissões das Atualizações ou com AGENDA_LER (compromissos presenciais)', () => {
    expect(podeAcessarTela('/treinador/agenda', acesso(['AGENDA_LER','ALUNO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/atualizacoes', acesso(['AGENDA_LER','ALUNO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/agenda', acesso(['ATUALIZACAO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/agenda', acesso(['ALUNO_SENSIVEL_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/agenda', acesso(['PAINEL_VER','ALUNO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/agenda', acesso(['ATUALIZACAO_LER','ALUNO_SENSIVEL_LER']))).toBe(true);
  });
  it('Interessados e o link direto de uma inscrição pedem INSCRICAO_LER', () => {
    expect(podeAcessarTela('/treinador/interessados', acesso(['INSCRICAO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/interessados/um-id', acesso(['INSCRICAO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/interessados/um-id', acesso(['ALUNO_LER']))).toBe(false);
  });

  it('Números pede só PAINEL_VER (a permissão de quem vê o painel)', () => {
    expect(podeAcessarTela('/treinador/numeros', acesso(['PAINEL_VER']))).toBe(true);
    expect(podeAcessarTela('/treinador/numeros', acesso(['ATUALIZACAO_LER','ALUNO_SENSIVEL_LER','ALUNO_LER','CONTA_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/numeros', acesso([]))).toBe(false);
  });
  it('Regras de atenção abrem com ATUALIZACAO_LER e ALUNO_SENSIVEL_LER (editar é conferido na tela e na API)', () => {
    expect(podeAcessarTela('/treinador/regras-de-atencao', acesso(['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/regras-de-atencao', acesso(['ATUALIZACAO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/regras-de-atencao', acesso(['REGRA_ATENCAO_ALTERAR', 'ALUNO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/regras-de-atencao/x', acesso(['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER']))).toBe(false);
  });

  it('Financeiro pede FINANCEIRO_LER e o módulo de pagamentos ligado', () => {
    expect(podeAcessarTela('/treinador/financeiro', acesso(['FINANCEIRO_LER','ALUNO_LER']), true)).toBe(true);
    expect(podeAcessarTela('/treinador/financeiro', acesso(['FINANCEIRO_LER','ALUNO_LER']), false)).toBe(false);
    expect(podeAcessarTela('/treinador/financeiro', acesso(['FINANCEIRO_LER','ALUNO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/financeiro', acesso(['ALUNO_LER','PAINEL_VER']), true)).toBe(false);
    expect(podeAcessarTela('/treinador/financeiro', acesso(['FINANCEIRO_ALTERAR']), true)).toBe(false);
  });
  it('Marca só abre para o perfil Administrador, mesmo com a permissão de marca', () => {
    expect(podeAcessarTela('/treinador/marca', acesso(['MARCA_ALTERAR']))).toBe(false);
    expect(podeAcessarTela('/treinador/marca', acesso(['MARCA_ALTERAR']), false, true)).toBe(true);
    expect(podeAcessarTela('/treinador/marca', acesso([]), false, true)).toBe(true);
  });
  it('Documentos (PDF) pede o Administrador e MARCA_ALTERAR, os dois', () => {
    expect(podeAcessarTela('/treinador/documentos', acesso(['MARCA_ALTERAR']))).toBe(false);
    expect(podeAcessarTela('/treinador/documentos', acesso([]), false, true)).toBe(false);
    expect(podeAcessarTela('/treinador/documentos', acesso(['MARCA_ALTERAR']), false, true)).toBe(true);
    expect(podeAcessarTela('/treinador/documentos/outra', acesso(['MARCA_ALTERAR']), false, true)).toBe(false);
  });
  it('Personalizar documentos pede o mesmo (Administrador e MARCA_ALTERAR)', () => {
    expect(podeAcessarTela('/treinador/documentos/personalizar', acesso(['MARCA_ALTERAR']))).toBe(false);
    expect(podeAcessarTela('/treinador/documentos/personalizar', acesso([]), false, true)).toBe(false);
    expect(podeAcessarTela('/treinador/documentos/personalizar', acesso(['MARCA_ALTERAR']), false, true)).toBe(true);
  });
  it('Meus dados e Ajustes são de todos; Assinatura e faturas exige CONTA_LER', () => {
    expect(podeAcessarTela('/treinador/meus-dados', acesso([]))).toBe(true);
    expect(podeAcessarTela('/treinador/ajustes', acesso([]))).toBe(true);
    expect(podeAcessarTela('/treinador/minha-conta', acesso(ADMIN_SEM_CONTA))).toBe(false);
    expect(podeAcessarTela('/treinador/minha-conta', acesso(['CONTA_LER']))).toBe(true);
  });
  it('Planejamento abre com modelos ou questionários; o editor de questionário só com QUESTIONARIO_LER; o de modelo com MODELO_LER', () => {
    expect(podeAcessarTela('/treinador/planejamento', acesso(['QUESTIONARIO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/planejamento', acesso(['MODELO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/planejamento', acesso(['ALUNO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/planejamento/questionario/um-id', acesso(['QUESTIONARIO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/planejamento/questionario/um-id', acesso(['MODELO_LER','MODELO_ALTERAR']))).toBe(false);
    expect(podeAcessarTela('/treinador/planejamento/modelo/um-id', acesso(['QUESTIONARIO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/planejamento/modelo/um-id', acesso(['MODELO_LER','MODELO_ALTERAR']))).toBe(true);
    // Só ver também abre (R1130-C26): a rota mostra o modelo em leitura.
    expect(podeAcessarTela('/treinador/planejamento/modelo/um-id', acesso(['MODELO_LER']))).toBe(true);
    // Subrota que não é nenhuma das conhecidas não se abre só com questionário.
    expect(podeAcessarTela('/treinador/planejamento/outra', acesso(['QUESTIONARIO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/planejamento/outra', acesso(['MODELO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/receitas', acesso(['QUESTIONARIO_LER']))).toBe(true);
  });
  it('mobilidade usa as permissões do treino, não as da dieta; abre com ler (leitura, R1130-C26)', () => {
    expect(podeAcessarTela('/treinador/mobilidades/um-id', acesso(['TREINO_LER','TREINO_ALTERAR']))).toBe(true);
    expect(podeAcessarTela('/treinador/mobilidades/um-id', acesso(['TREINO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/treinos/um-id', acesso(['TREINO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/mobilidades/um-id', acesso(['DIETA_LER','DIETA_ALTERAR']))).toBe(false);
    expect(PERMISSOES_DO_PLANO.mobilidade).toEqual(PERMISSOES_DO_PLANO.treino);
    expect(PERMISSOES_DO_PLANO.dieta).toEqual({ ler: 'DIETA_LER', alterar: 'DIETA_ALTERAR', publicar: 'DIETA_PUBLICAR' });
  });
  it('treinos concluídos do Início pedem REGISTRO_LER e ALUNO_LER (a guarda do bloco e da API), não a dos planos', () => {
    expect(podeAcessarTela('/treinador/treinos-concluidos', acesso(['REGISTRO_LER','ALUNO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/treinos-concluidos', acesso(['REGISTRO_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/treinos-concluidos', acesso(['TREINO_LER','ALUNO_LER']))).toBe(false);
  });
  it('a importação assistida pede ALUNO_ALTERAR, a mesma permissão da API', () => {
    expect(podeAcessarTela('/treinador/importacao/assistida', acesso(['ALUNO_ALTERAR']))).toBe(true);
    expect(podeAcessarTela('/treinador/importacao/assistida', acesso(['ALUNO_LER','BIBLIOTECA_ALTERAR','ALUNO_SENSIVEL_ALTERAR']))).toBe(false);
    expect(podeAcessarTela('/treinador/importacao/assistida', acesso([]))).toBe(false);
  });
  it('a Comunidade abre com TREINO_LER, a permissão de leitura da API', () => {
    expect(podeAcessarTela('/treinador/comunidade', acesso(['TREINO_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/comunidade', acesso(['ALUNO_LER','TREINO_ALTERAR']))).toBe(false);
    // Moderar (COMUNIDADE_MODERAR) só vale dentro da tela; quem abre continua sendo a leitura.
    expect(podeAcessarTela('/treinador/comunidade', acesso(['COMUNIDADE_MODERAR']))).toBe(false);
  });
  it('Layouts abre só com LAYOUT_LER (inclusive dentro de Configurações)', () => {
    expect(podeAcessarTela('/treinador/layouts', acesso(['LAYOUT_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/layouts', acesso(['LAYOUT_ALTERAR']))).toBe(false);
    expect(podeAcessarTela('/treinador/configuracoes/layouts', acesso(['LAYOUT_LER']))).toBe(true);
    expect(podeAcessarTela('/treinador/configuracoes/layouts', acesso([]))).toBe(false);
  });
});

describe('módulo desligado (C4)', () => {
  it('Financeiro com os pagamentos desligados diz que o módulo está desligado, para qualquer perfil', () => {
    expect(moduloDesligadoDaTela('/treinador/financeiro', false)).toEqual({ titulo: 'Recurso desativado', texto: 'Os pagamentos não estão ativos nesta instalação do app.' });
    expect(moduloDesligadoDaTela('/treinador/financeiro')).not.toBeNull();
  });
  it('com os pagamentos ligados, ou em outra tela, não há módulo desligado (vale a permissão)', () => {
    expect(moduloDesligadoDaTela('/treinador/financeiro', true)).toBeNull();
    expect(moduloDesligadoDaTela('/treinador/equipe', false)).toBeNull();
  });
});

describe('Mensagens (WhatsApp)', () => {
  const permissoes = ['ALUNO_LER', 'WHATSAPP_CONVERSAS_VER', 'WHATSAPP_CONVERSAS_RESPONDER'];
  const abre = (perfil: Parameters<typeof podeNaSessao>[0]) => podeAcessarTela('/treinador/mensagens', (c) => podeNaSessao(perfil, c));
  it('só abre com a chave ligada e a permissão, e nunca na sessão de suporte', () => {
    expect(abre({ permissoes, whatsappConversasHabilitado: true })).toBe(true);
    expect(abre({ permissoes })).toBe(false);
    expect(abre({ permissoes, whatsappConversasHabilitado: false })).toBe(false);
    expect(abre({ permissoes: ['ALUNO_LER'], whatsappConversasHabilitado: true })).toBe(false);
    expect(abre({ permissoes, whatsappConversasHabilitado: true, suporte: { operador: 'x' } })).toBe(false);
    expect(abre(null)).toBe(false);
    // As outras permissões não dependem da chave.
    expect(podeNaSessao({ permissoes }, 'ALUNO_LER')).toBe(true);
  });
  it('com a chave desligada diz que o recurso está desativado e o editor de perfis não mostra as permissões', () => {
    expect(moduloDesligadoDaTela('/treinador/mensagens')?.titulo).toBe('Recurso desativado');
    expect(moduloDesligadoDaTela('/treinador/mensagens', false, false, true)).toBeNull();
    const catalogo = permissoes.map((codigo) => ({ codigo }));
    expect(catalogoDaInstalacao(catalogo, false)).toEqual([{ codigo: 'ALUNO_LER' }]);
    expect(catalogoDaInstalacao(catalogo, true)).toHaveLength(3);
  });
});

describe('Vitrine', () => {
  const acesso = (codigos: string[]) => (codigo: string) => pode(codigos, codigo);
  it('pede VITRINE_LER e a chave ligada; ALTERAR sozinha não abre', () => {
    expect(podeAcessarTela('/treinador/vitrine', acesso(['VITRINE_LER']), false, false, true)).toBe(true);
    expect(podeAcessarTela('/treinador/vitrine', acesso(['VITRINE_LER']))).toBe(false);
    expect(podeAcessarTela('/treinador/vitrine', acesso(['VITRINE_LER']), true, true, false)).toBe(false);
    expect(podeAcessarTela('/treinador/vitrine', acesso(['ALUNO_LER', 'VITRINE_ALTERAR']), false, false, true)).toBe(false);
  });
  it('chave desligada diz que o recurso está desativado, sem culpar a permissão', () => {
    expect(moduloDesligadoDaTela('/treinador/vitrine', true, false)).toEqual({ titulo: 'Recurso desativado', texto: 'A vitrine não está ativa nesta instalação do app.' });
    expect(moduloDesligadoDaTela('/treinador/vitrine')).not.toBeNull();
    expect(moduloDesligadoDaTela('/treinador/vitrine', false, true)).toBeNull();
    expect(moduloDesligadoDaTela('/treinador/financeiro', true, false)).toBeNull();
  });
});

describe('trava "Só os próprios alunos" (D7 da API, decisão de 01/12)', () => {
  const tudo = (_: string) => true;
  it('fecha Números, Auditoria e Importação (e subrotas); o resto segue a regra de sempre', () => {
    for (const c of ['/treinador/numeros', '/treinador/auditoria', '/treinador/importacao', '/treinador/importacao/nova', '/treinador/importacao/assistida', '/treinador/configuracoes/auditoria', '/treinador/configuracoes/importacao']) {
      expect(podeAcessarTela(c, tudo, true, false, false, true)).toBe(false);
      expect(podeAcessarTela(c, tudo, true, false, false, false)).toBe(true);
    }
    for (const c of ['/treinador/alunos', '/treinador/equipe', '/treinador/financeiro', '/treinador']) expect(podeAcessarTela(c, tudo, true, false, false, true)).toBe(true);
    expect(telaForaDaTrava('/treinador/numerosx')).toBe(false);
  });

  it('não chama as rotas da API que a trava fecha (conferências, exportação e Movimentações do Financeiro inclusive)', () => {
    for (const r of ['/financeiro/conferencias', '/financeiro/conferencias/c1/conferido', '/financeiro/exportacao', '/financeiro/exportacao/selecionadas', '/financeiro/lancamentos', '/financeiro/contas', '/financeiro/transferencias', '/financeiro/categorias', '/financeiro/extrato', '/financeiro/a-pagar', '/financeiro/resultado', '/financeiro/exportacao/resultado', '/financeiro/numeros', '/financeiro/alunos-em-atraso', '/numeros', '/auditoria', '/importacoes', '/satisfacao/pedir', '/satisfacao/pedir/previa']) {
      expect(podeChamarApi(r, true)).toBe(false);
      expect(podeChamarApi(r, false)).toBe(true);
    }
    for (const r of ['/financeiro/lancamentos', '/financeiro/lancamentos/categorias', '/inscricoes/indicadores']) expect(podeChamarApi(r, true)).toBe(false);
    for (const r of ['/financeiro/cobrancas', '/financeiro/painel', '/financeiro/inadimplentes/por-aluno', '/financeiro/exportacaox']) expect(podeChamarApi(r, true)).toBe(true);
  });
});

describe('visualização × editor (Frente 4, modo somente leitura)', () => {
  const acesso = (codigos: string[]) => (codigo: string) => pode(codigos, codigo);
  const EDITORES = [
    ['/treinador/treinos/um-id', 'TREINO_LER', 'TREINO_ALTERAR'],
    ['/treinador/dietas/um-id', 'DIETA_LER', 'DIETA_ALTERAR'],
    ['/treinador/mobilidades/um-id', 'TREINO_LER', 'TREINO_ALTERAR'],
    ['/treinador/planejamento/modelo/um-id', 'MODELO_LER', 'MODELO_ALTERAR'],
  ] as const;
  it.each(EDITORES)('%s abre com o ler; o …/editar pede também o alterar', (ver, ler, alterar) => {
    expect(podeAcessarTela(ver, acesso([ler]))).toBe(true);
    expect(podeAcessarTela(`${ver}/editar`, acesso([ler]))).toBe(false);
    expect(podeAcessarTela(`${ver}/editar/`, acesso([ler]))).toBe(false); // barra no fim não escapa da guarda
    expect(podeAcessarTela(`${ver}/editar`, acesso([ler, alterar]))).toBe(true);
    // O alterar sozinho não abre nem o editor: a regra da visualização vem junto (a API pede o ler em todo GET).
    expect(podeAcessarTela(ver, acesso([alterar]))).toBe(false);
    expect(podeAcessarTela(`${ver}/editar`, acesso([alterar]))).toBe(false);
  });
  it('mobilidade edita com o alterar do treino, nunca com o da dieta', () => {
    expect(podeAcessarTela('/treinador/mobilidades/um-id/editar', acesso(['TREINO_LER', 'DIETA_ALTERAR']))).toBe(false);
    expect(podeAcessarTela('/treinador/dietas/um-id/editar', acesso(['DIETA_LER', 'TREINO_ALTERAR']))).toBe(false);
  });
  it('quem só vê e abre o …/editar vai à visualização (D4): o caminho de editor sabe qual é a dele', () => {
    for (const [ver] of EDITORES) expect(visualizacaoDoEditor(`${ver}/editar`)).toBe(ver);
    for (const [ver] of EDITORES) expect(visualizacaoDoEditor(`${ver}/editar/`)).toBe(ver);
    expect(visualizacaoDoEditor('/treinador/treinos/um-id')).toBeNull();
    expect(visualizacaoDoEditor('/treinador/treinos/um-id/editar/mais')).toBeNull();
    expect(visualizacaoDoEditor('/treinador/planejamento/questionario/um-id/editar')).toBeNull();
    expect(visualizacaoDoEditor('/treinador/alunos/um-id/editar')).toBeNull();
  });
  it('as rotas de cada item: visualização no /:id e editor no /:id/editar', () => {
    expect(rotaDaVisualizacao('treino', 'p1')).toBe('/treinador/treinos/p1');
    expect(rotaDoEditor('dieta', 'p1')).toBe('/treinador/dietas/p1/editar');
    expect(rotaDoEditor('mobilidade', 'p1')).toBe('/treinador/mobilidades/p1/editar');
    expect(rotaDoModelo('m1')).toBe('/treinador/planejamento/modelo/m1');
    expect(rotaDoEditorDoModelo('m1')).toBe('/treinador/planejamento/modelo/m1/editar');
  });
  it('na lista, o nome abre a visualização e "Editar" só aparece para quem pode (D6)', () => {
    expect(alvosDoItem('/v', '/e', true)).toEqual({ ver: '/v', editar: '/e' });
    expect(alvosDoItem('/v', '/e', false)).toEqual({ ver: '/v', editar: null });
  });
  it('"Abrir no editor" da atualização: quem edita vai ao editor; quem só vê, à visualização com "Abrir"', () => {
    expect(abrirPlano('treino', 'p1', acesso(['TREINO_LER', 'TREINO_ALTERAR']))).toEqual({ rotulo: 'Abrir no editor', href: '/treinador/treinos/p1/editar' });
    expect(abrirPlano('treino', 'p1', acesso(['TREINO_LER']))).toEqual({ rotulo: 'Abrir', href: '/treinador/treinos/p1' });
    expect(abrirPlano('dieta', 'p1', acesso(['DIETA_LER', 'TREINO_ALTERAR']))).toEqual({ rotulo: 'Abrir', href: '/treinador/dietas/p1' });
  });
});
