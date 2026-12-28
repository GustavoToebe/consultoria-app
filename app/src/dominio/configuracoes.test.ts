import { abaDoPlanejamento, tipoDoPlanejamento } from '../treinador/planejamento/modelos';
import { artigoDaTela } from './ajudaDaTela';
import {
  abreDentro,
  buscarCartoes,
  CARTOES_DE_CONFIGURACAO,
  cartoesVisiveis,
  destinoNaColuna,
  primeiroItemDentro,
  type CartaoDeConfiguracao,
  type ContextoDeConfiguracoes,
  GRUPOS_DE_CONFIGURACAO,
  gruposDeCartoes,
} from './configuracoes';
import { pode, podeAcessarTela } from './permissoes';
import { ehItemEmbutido, itemDoCaminho, ROTA_INTEIRA_DO_ITEM, rotaInteiraDoCaminho } from './rotasDasConfiguracoes';
import { nomeDaTela } from './telas';

const TUDO: ContextoDeConfiguracoes = { pode: () => true, administrador: true, pagamentosHabilitados: true, chaves: { recebimentoOnlineHabilitado: true, overtrainingPayHabilitado: true, whatsappHabilitado: true, contratosHabilitados: true } };
const com = (codigos: string[], resto: Partial<ContextoDeConfiguracoes> = {}): ContextoDeConfiguracoes => ({
  pode: (c) => pode(codigos, c), administrador: false, pagamentosHabilitados: false, chaves: {}, ...resto,
});
const ids = (cartoes: readonly { id: string }[]) => cartoes.map((c) => c.id);
/** O catálogo sem os cartões de chave própria que TUDO não liga (Regras de atenção, Assistente de IA, Domínio de e-mail, Google Agenda): as listas completas não os trazem. */
const SEM_REGRAS = CARTOES_DE_CONFIGURACAO.filter((c) => !['regras-de-atencao', 'assistente-de-ia', 'dominio-de-email', 'google-agenda'].includes(c.id));
const PESSOAIS = ['meus-dados', 'seguranca', 'ajustes', 'termos', 'ajuda'];

describe('catálogo das configurações', () => {
  it('não repete id, usa só grupos conhecidos e todo cartão tem texto', () => {
    expect(new Set(ids(CARTOES_DE_CONFIGURACAO)).size).toBe(CARTOES_DE_CONFIGURACAO.length);
    for (const c of CARTOES_DE_CONFIGURACAO) {
      expect(GRUPOS_DE_CONFIGURACAO).toContain(c.grupo);
      expect(c.titulo.trim()).not.toBe('');
      expect(c.descricao.trim()).not.toBe('');
    }
  });

  it('todo href é aceito por podeAcessarTela com acesso total e todas as chaves (nenhum cartão nasce inalcançável)', () => {
    for (const c of CARTOES_DE_CONFIGURACAO) {
      const caminho = c.href.split('?')[0];
      expect([c.id, podeAcessarTela(caminho, TUDO.pode, true, true)]).toEqual([c.id, true]);
    }
  });

  it('o ?aba= e o ?tipo= dos cartões do Planejamento são os que a tela já lê', () => {
    const abas = { questionarios: 'Atualização', anamneses: 'Anamnese', 'perguntas-inscricao': 'Inscrição' };
    for (const [id, rotulo] of Object.entries(abas)) {
      const href = CARTOES_DE_CONFIGURACAO.find((c) => c.id === id)!.href;
      expect(abaDoPlanejamento(new URLSearchParams(href.split('?')[1]).get('aba') ?? undefined, true, true)).toBe(rotulo);
    }
    const metodologias = CARTOES_DE_CONFIGURACAO.find((c) => c.id === 'metodologias')!.href;
    expect(tipoDoPlanejamento(new URLSearchParams(metodologias.split('?')[1]).get('tipo') ?? undefined)).toBe('METODOLOGIA');
  });
});

describe('cartoesVisiveis', () => {
  it('perfil com tudo vê tudo, e a lista segue a ordem do catálogo', () => {
    expect(ids(cartoesVisiveis(TUDO))).toEqual(ids(SEM_REGRAS));
  });

  it('sem nenhuma permissão ficam só os cartões pessoais, e os grupos vazios somem', () => {
    const vistos = cartoesVisiveis(com([]));
    expect(ids(vistos)).toEqual(PESSOAIS);
    // A Ajuda mudou de lugar (menu da conta; no celular, Perfil): só aparece na busca, não na lista.
    expect(gruposDeCartoes(buscarCartoes('', vistos)).map((g) => g.grupo)).toEqual(['Sua conta', 'Privacidade']);
  });

  it('sem a permissão do destino ou a extra, o cartão some', () => {
    expect(ids(cartoesVisiveis(com(['CONTA_LER'])))).toContain('minha-conta');
    expect(ids(cartoesVisiveis(com([])))).not.toContain('minha-conta');
    expect(ids(cartoesVisiveis(com(['EQUIPE_LER'])))).toEqual(expect.arrayContaining(['equipe-membros', 'equipe-perfis']));
    expect(ids(cartoesVisiveis(com(['EQUIPE_LER'])))).not.toContain('auditoria');
    expect(ids(cartoesVisiveis(com(['AUDITORIA_LER'])))).toContain('auditoria');
    // O Planejamento abre com QUESTIONARIO_LER, mas Metodologias pede MODELO_LER.
    const soQuestionarios = ids(cartoesVisiveis(com(['QUESTIONARIO_LER'])));
    expect(soQuestionarios).toEqual(expect.arrayContaining(['questionarios', 'anamneses', 'perguntas-inscricao']));
    expect(soQuestionarios).not.toContain('metodologias');
    const soModelos = ids(cartoesVisiveis(com(['MODELO_LER'])));
    expect(soModelos).toContain('metodologias');
    expect(soModelos).not.toContain('questionarios');
    expect(ids(cartoesVisiveis(com(['INSCRICAO_LER'])))).toContain('interessados');
  });

  it('Tags dos alunos: abre com ALUNO_LER (a guarda da lista de alunos) e a busca acha por etiqueta', () => {
    expect(ids(cartoesVisiveis(com(['ALUNO_LER'])))).toContain('tags-dos-alunos');
    expect(ids(cartoesVisiveis(com(['ALUNO_ALTERAR'])))).not.toContain('tags-dos-alunos');
    expect(ids(buscarCartoes('etiquetas', CARTOES_DE_CONFIGURACAO))).toEqual(['tags-dos-alunos']);
  });

  it('importação: um cartão só (10/12), com qualquer das quatro de escrita; as abas da planilha completa e do dicionário a página confere', () => {
    expect(ids(cartoesVisiveis(com(['BIBLIOTECA_ALTERAR'])))).toEqual(expect.arrayContaining(['importacao']));
    expect(ids(cartoesVisiveis(com(['ALUNO_ALTERAR'])))).toEqual(expect.arrayContaining(['importacao']));
    expect(CARTOES_DE_CONFIGURACAO.filter((c) => c.grupo === 'Dados').map((c) => c.id)).toEqual(['importacao']);
  });

  it('a busca acha a planilha completa e o dicionário no cartão da Importação', () => {
    expect(ids(buscarCartoes('apelidos', CARTOES_DE_CONFIGURACAO))).toEqual(['importacao']);
    expect(ids(buscarCartoes('planilha completa', CARTOES_DE_CONFIGURACAO))).toEqual(['importacao']);
    expect(ids(buscarCartoes('dicionario', CARTOES_DE_CONFIGURACAO))).toEqual(['importacao']);
  });

  it('Marca, Contato, Padrões do acompanhamento e Editor de treino são só do administrador: precisam da guarda da Marca e de MARCA_ALTERAR', () => {
    for (const id of ['marca', 'contato', 'padroes-do-acompanhamento', 'editor-de-treino']) {
      expect(ids(cartoesVisiveis(com(['MARCA_ALTERAR'])))).not.toContain(id);
      expect(ids(cartoesVisiveis(com([], { administrador: true })))).not.toContain(id);
      expect(ids(cartoesVisiveis(com(['MARCA_ALTERAR'], { administrador: true })))).toContain(id);
    }
    // Telas só de Configurações (27/11): o endereço do cartão é o embutido (no celular abrem nele mesmo).
    expect(CARTOES_DE_CONFIGURACAO.find((c) => c.id === 'contato')).toMatchObject({ grupo: 'Consultoria', href: '/treinador/configuracoes/contato' });
    expect(CARTOES_DE_CONFIGURACAO.find((c) => c.id === 'padroes-do-acompanhamento'))
      .toMatchObject({ grupo: 'Acompanhamento', href: '/treinador/configuracoes/padroes-do-acompanhamento' });
    expect(CARTOES_DE_CONFIGURACAO.find((c) => c.id === 'editor-de-treino'))
      .toMatchObject({ grupo: 'Consultoria', titulo: 'Editor de treino', href: '/treinador/configuracoes/editor-de-treino', permissao: 'MARCA_ALTERAR' });
    expect(rotaInteiraDoCaminho('/treinador/configuracoes/editor-de-treino')).toBe('/treinador/marca');
    expect(ids(buscarCartoes('modo simples', CARTOES_DE_CONFIGURACAO))).toEqual(['editor-de-treino']);
  });

  it('Aviso para quem sumiu: tela só de Configurações, só do administrador com MARCA_ALTERAR (a regra da Marca; o Financeiro não basta)', () => {
    expect(CARTOES_DE_CONFIGURACAO.find((c) => c.id === 'reengajamento'))
      .toMatchObject({ grupo: 'Acompanhamento', href: '/treinador/configuracoes/reengajamento', permissao: 'MARCA_ALTERAR' });
    expect(ids(cartoesVisiveis(com(['MARCA_ALTERAR'], { administrador: true })))).toContain('reengajamento');
    expect(ids(cartoesVisiveis(com(['MARCA_ALTERAR'])))).not.toContain('reengajamento');
    expect(ids(cartoesVisiveis(com(['FINANCEIRO_LER', 'FINANCEIRO_ALTERAR'], { administrador: true, pagamentosHabilitados: true })))).not.toContain('reengajamento');
    expect(rotaInteiraDoCaminho('/treinador/configuracoes/reengajamento')).toBe('/treinador/marca');
    expect(ids(buscarCartoes('sem registro', CARTOES_DE_CONFIGURACAO))).toContain('reengajamento');
  });

  it('trava "Só os próprios alunos": Auditoria e a Importação somem (a API as fecha)', () => {
    const membro = com(['AUDITORIA_LER', 'ALUNO_ALTERAR', 'EQUIPE_LER']);
    const comTrava = ids(cartoesVisiveis({ ...membro, soAlunosProprios: true }));
    for (const id of ['auditoria', 'importacao']) {
      expect(ids(cartoesVisiveis(membro))).toContain(id);
      expect(comTrava).not.toContain(id);
    }
    expect(comTrava).toContain('equipe-membros');
  });

  it('Documentos (PDF): administrador com MARCA_ALTERAR e o PDF no plano; a busca acha por pdf e tema', () => {
    const admin = com(['MARCA_ALTERAR'], { administrador: true });
    expect(ids(cartoesVisiveis(admin))).toContain('documentos-pdf');
    expect(ids(cartoesVisiveis({ ...admin, liberadas: ['PDF'] }))).toContain('documentos-pdf');
    expect(ids(cartoesVisiveis({ ...admin, liberadas: ['MOBILIDADE', 'EQUIPE'] }))).not.toContain('documentos-pdf');
    expect(ids(cartoesVisiveis(com(['MARCA_ALTERAR'])))).not.toContain('documentos-pdf');
    expect(ids(cartoesVisiveis(com([], { administrador: true })))).not.toContain('documentos-pdf');
    expect(ids(buscarCartoes('pdf', cartoesVisiveis(admin)))).toEqual(['documentos-pdf']);
    expect(ids(buscarCartoes('tema do pdf', cartoesVisiveis(admin)))).toEqual(['documentos-pdf']);
  });

  it('Financeiro: precisa do módulo ligado e de FINANCEIRO_LER; o Recebimento vale sem a chave da InfinitePay', () => {
    const financeiro = ['financeiro-planos', 'financeiro-lembretes', 'financeiro-recebimento'];
    expect(ids(cartoesVisiveis(com(['FINANCEIRO_LER'])))).not.toEqual(expect.arrayContaining(financeiro));
    expect(ids(cartoesVisiveis(com([], { pagamentosHabilitados: true })))).not.toContain('financeiro-planos');
    const ligado = com(['FINANCEIRO_LER'], { pagamentosHabilitados: true });
    // Pix, link próprio e Manual não dependem da InfinitePay: a aba aparece com a chave ausente ou desligada.
    expect(ids(cartoesVisiveis(ligado))).toEqual(expect.arrayContaining(financeiro));
    expect(ids(cartoesVisiveis({ ...ligado, chaves: { recebimentoOnlineHabilitado: false } }))).toContain('financeiro-recebimento');
    expect(ids(cartoesVisiveis({ ...ligado, chaves: { recebimentoOnlineHabilitado: true } }))).toContain('financeiro-recebimento');
    expect(ids(cartoesVisiveis(com(['FINANCEIRO_LER'], { pagamentosHabilitados: false })))).not.toContain('financeiro-recebimento');
    expect(ids(cartoesVisiveis({ ...ligado, chaves: { overtrainingPayHabilitado: false } }))).not.toContain('financeiro-homologacao');
    expect(ids(cartoesVisiveis({ ...ligado, chaves: { overtrainingPayHabilitado: true } }))).toContain('financeiro-homologacao');
  });

  it('o cartão do recebimento fala das formas, não só da InfinitePay, e a busca acha Pix e link próprio', () => {
    const cartao = CARTOES_DE_CONFIGURACAO.find((c) => c.id === 'financeiro-recebimento')!;
    expect(cartao.chave).toBeUndefined();
    expect(cartao.descricao).toMatch(/Pix/);
    expect(ids(buscarCartoes('chave pix', CARTOES_DE_CONFIGURACAO))).toContain('financeiro-recebimento');
    expect(ids(buscarCartoes('link proprio', CARTOES_DE_CONFIGURACAO))).toContain('financeiro-recebimento');
  });

  it('cartão com chave: chave desligada ou ausente o esconde mesmo com acesso total', () => {
    const teste: CartaoDeConfiguracao[] = [
      { id: 'c', grupo: 'Financeiro', titulo: 'C', descricao: 'c', href: '/treinador/ajuda', palavras: [], chave: 'recebimentoOnlineHabilitado' },
    ];
    expect(ids(cartoesVisiveis({ ...TUDO, chaves: {} }, teste))).toEqual([]);
    expect(ids(cartoesVisiveis({ ...TUDO, chaves: { recebimentoOnlineHabilitado: false } }, teste))).toEqual([]);
    expect(ids(cartoesVisiveis({ ...TUDO, chaves: { recebimentoOnlineHabilitado: true } }, teste))).toEqual(['c']);
  });

  it('Contratos (27/11): precisa de CONTRATO_LER e da chave contratosHabilitados, sem depender do financeiro', () => {
    const chave = { contratosHabilitados: true };
    expect(ids(cartoesVisiveis(com(['CONTRATO_LER'], { chaves: chave })))).toContain('contratos');
    expect(ids(cartoesVisiveis(com(['CONTRATO_LER'], { chaves: { contratosHabilitados: false } })))).not.toContain('contratos');
    expect(ids(cartoesVisiveis(com(['CONTRATO_LER'])))).not.toContain('contratos');
    expect(ids(cartoesVisiveis(com(['CONTRATO_ALTERAR'], { chaves: chave })))).not.toContain('contratos');
    expect(ids(buscarCartoes('assinatura', CARTOES_DE_CONFIGURACAO))).toContain('contratos');
    expect(ids(buscarCartoes('prestacao de servico', CARTOES_DE_CONFIGURACAO))).toEqual(['contratos']);
    const c = CARTOES_DE_CONFIGURACAO.find((x) => x.id === 'contratos')!;
    // Mora em Gestão › Contratos (10/12): só a busca de Configurações o mostra, com o caminho novo.
    expect([c.grupo, c.lugar, c.titulo, c.href]).toEqual(['Mudaram de lugar', 'Gestão › Contratos', 'Contratos', '/treinador/contratos']);
    expect(ROTA_INTEIRA_DO_ITEM.contratos).toBe('/treinador/contratos');
    expect(podeAcessarTela('/treinador/configuracoes/contratos', (p) => p === 'CONTRATO_LER')).toBe(true);
    expect(podeAcessarTela('/treinador/contratos', () => false)).toBe(false);
  });

  it('Regras de atenção: ATUALIZACAO_LER + ALUNO_SENSIVEL_LER e a chave regrasAtencaoHabilitada', () => {
    const duas = com(['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'], { chaves: { regrasAtencaoHabilitada: true } });
    expect(ids(cartoesVisiveis(duas))).toContain('regras-de-atencao');
    expect(ids(cartoesVisiveis({ ...duas, chaves: { regrasAtencaoHabilitada: false } }))).not.toContain('regras-de-atencao');
    expect(ids(cartoesVisiveis({ ...duas, chaves: {} }))).not.toContain('regras-de-atencao');
    expect(ids(cartoesVisiveis(com(['ATUALIZACAO_LER'], { chaves: { regrasAtencaoHabilitada: true } })))).not.toContain('regras-de-atencao');
    // Só a sensível também não: o destino (`podeAcessarTela`) pede ATUALIZACAO_LER, então o cartão nunca leva ao 403 do GET.
    expect(ids(cartoesVisiveis(com(['ALUNO_SENSIVEL_LER'], { chaves: { regrasAtencaoHabilitada: true } })))).not.toContain('regras-de-atencao');
    expect(ids(buscarCartoes('me avise', CARTOES_DE_CONFIGURACAO))).toContain('regras-de-atencao');
  });

  it('Assistente de IA: AGENTE_USAR e a chave agenteHabilitado', () => {
    const usa = com(['AGENTE_USAR'], { chaves: { agenteHabilitado: true } });
    expect(ids(cartoesVisiveis(usa))).toContain('assistente-de-ia');
    expect(ids(cartoesVisiveis({ ...usa, chaves: {} }))).not.toContain('assistente-de-ia');
    expect(ids(cartoesVisiveis(com(['MARCA_ALTERAR'], { chaves: { agenteHabilitado: true } })))).not.toContain('assistente-de-ia');
  });

  it('funcionalidade fora do plano esconde o cartão; sem a lista (pacote antigo, offline), vale tudo', () => {
    const teste: CartaoDeConfiguracao[] = [
      { id: 'a', grupo: 'Equipe', titulo: 'A', descricao: 'a', href: '/treinador/ajuda', palavras: [], funcionalidade: 'EQUIPE' },
      { id: 'b', grupo: 'Equipe', titulo: 'B', descricao: 'b', href: '/treinador/ajuda', palavras: [] },
    ];
    expect(ids(cartoesVisiveis({ ...TUDO, liberadas: ['PDF'] }, teste))).toEqual(['b']);
    expect(ids(cartoesVisiveis({ ...TUDO, liberadas: ['EQUIPE'] }, teste))).toEqual(['a', 'b']);
    expect(ids(cartoesVisiveis({ ...TUDO, liberadas: undefined }, teste))).toEqual(['a', 'b']);
    expect(ids(cartoesVisiveis({ ...TUDO, liberadas: [] }, teste))).toEqual(['b']);
  });
});

describe('gruposDeCartoes', () => {
  it('agrupa na ordem dos grupos, mantém a ordem dos cartões e descarta grupo vazio', () => {
    const grupos = gruposDeCartoes(cartoesVisiveis(TUDO));
    expect(grupos.map((g) => g.grupo)).toEqual([...GRUPOS_DE_CONFIGURACAO]);
    expect(ids(grupos.flatMap((g) => g.cartoes))).toEqual(ids(SEM_REGRAS));
    expect(gruposDeCartoes([])).toEqual([]);
    const soAlguns = CARTOES_DE_CONFIGURACAO.filter((c) => c.grupo === 'Privacidade' || c.grupo === 'Equipe');
    expect(gruposDeCartoes(soAlguns).map((g) => g.grupo)).toEqual(['Equipe', 'Privacidade']);
  });

  it('a lista (busca vazia) tem só ajustes: Sua conta, Consultoria, Equipe, Acompanhamento, Inscrição, Financeiro, Dados e Privacidade (10/12)', () => {
    const lista = gruposDeCartoes(buscarCartoes('', cartoesVisiveis(TUDO)));
    expect(lista.map((g) => g.grupo)).toEqual(['Sua conta', 'Consultoria', 'Equipe', 'Acompanhamento', 'Inscrição', 'Financeiro', 'Dados', 'Privacidade']);
    const porGrupo = Object.fromEntries(lista.map((g) => [g.grupo, ids(g.cartoes)]));
    expect(porGrupo['Sua conta']).toEqual(['meus-dados', 'seguranca', 'ajustes', 'reserva-online']);
    expect(porGrupo.Consultoria).toEqual(['marca', 'contato', 'whatsapp-oficial', 'layouts', 'documentos-pdf', 'editor-de-treino', 'minha-conta']);
    expect(porGrupo.Equipe).toEqual(['equipe-membros', 'equipe-perfis', 'auditoria']);
    expect(porGrupo.Acompanhamento).toEqual(['reengajamento', 'gamificacao', 'padroes-do-acompanhamento', 'tags-dos-alunos']);
    expect(porGrupo['Inscrição']).toEqual(['interessados']);
    expect(porGrupo.Dados).toEqual(['importacao']);
    expect(porGrupo.Privacidade).toEqual(['termos']);
    for (const id of ['metodologias', 'anamneses', 'questionarios', 'perguntas-inscricao', 'contratos', 'ajuda']) expect(lista.flatMap((g) => ids(g.cartoes))).not.toContain(id);
  });

  it('os itens que mudaram de lugar aparecem na busca com o caminho novo e levam direto à casa nova', () => {
    const achado = (texto: string) => buscarCartoes(texto, cartoesVisiveis(TUDO));
    expect(achado('metodologias').map((c) => [c.id, c.lugar, destinoNaColuna(c)])).toEqual([['metodologias', 'Planejamento › Treino', '/treinador/planejamento?aba=treino&tipo=metodologia']]);
    expect(achado('anamnese').map((c) => c.lugar)).toContain('Planejamento › Formulários');
    expect(achado('formularios').map((c) => c.id)).toEqual(['anamneses', 'questionarios', 'perguntas-inscricao']);
    expect(achado('contratos').map((c) => destinoNaColuna(c))).toContain('/treinador/contratos');
    expect(achado('ajuda').map((c) => c.lugar)).toContain('Menu da conta › Ajuda (no celular, Perfil)');
    expect(abreDentro(CARTOES_DE_CONFIGURACAO.find((c) => c.id === 'metodologias')!)).toBe(false);
    // A permissão de antes vale no lugar novo: sem MODELO_LER, nada de metodologias.
    expect(ids(buscarCartoes('metodologias', cartoesVisiveis(com(['QUESTIONARIO_LER']))))).toEqual([]);
  });
});

describe('buscarCartoes', () => {
  const todos = [...CARTOES_DE_CONFIGURACAO];

  it('texto vazio ou só espaços devolve todos os que moram aqui, na mesma ordem', () => {
    const daqui = ids(todos.filter((c) => !c.lugar));
    expect(ids(buscarCartoes('', todos))).toEqual(daqui);
    expect(ids(buscarCartoes('   ', todos))).toEqual(daqui);
  });

  it('ignora acento e maiúscula no título', () => {
    expect(ids(buscarCartoes('SEGURANCA', todos))).toContain('seguranca');
    expect(ids(buscarCartoes('aparência', todos))).toContain('ajustes');
  });

  it('acha pela descrição', () => {
    expect(ids(buscarCartoes('verificacao em duas', todos))).toContain('seguranca');
    expect(ids(buscarCartoes('Quero ser aluno', todos))).toContain('perguntas-inscricao');
  });

  it('acha por sinônimo, sem acento', () => {
    expect(ids(buscarCartoes('2fa', todos))).toEqual(['seguranca']);
    expect(ids(buscarCartoes('Questionário padrão', todos))).toContain('questionarios');
    expect(ids(buscarCartoes('pix', todos))).toContain('financeiro-recebimento');
    expect(ids(buscarCartoes('remetente', todos))).toEqual(['contato']);
    expect(ids(buscarCartoes('Responder para', todos))).toEqual(['contato']);
    expect(ids(buscarCartoes('WhatsApp', todos))).toContain('contato');
    expect(ids(buscarCartoes('instagram', todos))).toEqual(['contato']);
  });

  it('os campos que saíram da Marca (27/11) são achados no lugar novo, e a Marca só pela identidade', () => {
    for (const termo of ['meta do peso', 'dias de atualizacao', 'nova atualização', 'fases do ciclo', 'acompanhamento']) {
      expect([termo, ids(buscarCartoes(termo, todos))]).toEqual([termo, ['padroes-do-acompanhamento']]);
    }
    for (const termo of ['remetente', 'redes sociais']) expect(ids(buscarCartoes(termo, todos))).toEqual(['contato']);
    for (const termo of ['logo', 'paleta', 'tema padrao']) expect(ids(buscarCartoes(termo, todos))).toContain('marca');
    expect(ids(buscarCartoes('logo', todos))).not.toContain('contato');
  });

  it('cada palavra precisa aparecer (E), em qualquer ordem', () => {
    expect(ids(buscarCartoes('equipe permissoes', todos))).toEqual(['equipe-perfis']);
    expect(ids(buscarCartoes('permissoes equipe', todos))).toEqual(['equipe-perfis']);
    expect(buscarCartoes('equipe batata', todos)).toEqual([]);
  });

  it('sem resultado devolve lista vazia', () => {
    expect(buscarCartoes('zzzzzz', todos)).toEqual([]);
  });

  it('não reordena: o resultado é um recorte do catálogo na ordem original', () => {
    const achados = ids(buscarCartoes('equipe', todos));
    expect(achados).toEqual(ids(todos).filter((id) => achados.includes(id)));
  });

  it('só procura entre os cartões recebidos (os que o perfil não vê não são achados)', () => {
    expect(buscarCartoes('marca', cartoesVisiveis(com([])))).toEqual([]);
    expect(ids(buscarCartoes('marca', cartoesVisiveis(TUDO)))).toContain('marca');
  });
});

describe('itens que abrem dentro de Configurações (coluna da direita)', () => {
  it('cada item embutido é um cartão do catálogo; o href leva à rota inteira (com o `?aba=` do item) ou, na tela só de Configurações, ao próprio endereço', () => {
    for (const [id, rota] of Object.entries(ROTA_INTEIRA_DO_ITEM)) {
      // A planilha completa e o dicionário viraram abas da Importação (10/12): o endereço antigo só redireciona (`TelaDoItem`).
      if (id === 'planilha-completa' || id === 'dicionario-da-importacao') continue;
      const href = CARTOES_DE_CONFIGURACAO.find((c) => c.id === id)?.href;
      const propria = ['contato', 'padroes-do-acompanhamento', 'editor-de-treino', 'reengajamento', 'gamificacao', 'assistente-de-ia'].includes(id);
      expect([id, href?.split('?')[0]]).toEqual([id, propria ? `/treinador/configuracoes/${id}` : rota]);
    }
  });

  it('todo cartão que mora aqui abre dentro de Configurações, também os das telas do menu principal (28/11)', () => {
    expect(ids(CARTOES_DE_CONFIGURACAO.filter((c) => !abreDentro(c)))).toEqual(ids(CARTOES_DE_CONFIGURACAO.filter((c) => c.lugar)));
    expect(Object.keys(ROTA_INTEIRA_DO_ITEM).filter((id) => id !== 'planilha-completa' && id !== 'dicionario-da-importacao').sort()).toEqual(ids(CARTOES_DE_CONFIGURACAO).sort());
    const porId = (id: string) => CARTOES_DE_CONFIGURACAO.find((c) => c.id === id)!;
    expect(destinoNaColuna(porId('marca'))).toBe('/treinador/configuracoes/marca');
    expect(destinoNaColuna(porId('auditoria'))).toBe('/treinador/configuracoes/auditoria');
    expect(destinoNaColuna(porId('equipe-perfis'))).toBe('/treinador/configuracoes/equipe-perfis');
    expect(destinoNaColuna(porId('financeiro-lembretes'))).toBe('/treinador/configuracoes/financeiro-lembretes');
    // O cartão que um dia nascer sem tela embutida continua abrindo a tela inteira dele.
    expect(destinoNaColuna({ id: 'novo-sem-tela', href: '/treinador/alunos' })).toBe('/treinador/alunos');
  });

  it('sem item, abre o primeiro que abre dentro (Meus dados); sem nenhum, nada', () => {
    expect(primeiroItemDentro(cartoesVisiveis(com([])))?.id).toBe('meus-dados');
    expect(primeiroItemDentro([{ ...CARTOES_DE_CONFIGURACAO[0], id: 'novo-sem-tela' }])).toBeNull();
  });

  it('o caminho embutido vira a rota inteira; o resto não', () => {
    expect(itemDoCaminho('/treinador/configuracoes/marca')).toBe('marca');
    expect(itemDoCaminho('/treinador/configuracoes/auditoria')).toBe('auditoria');
    expect(itemDoCaminho('/treinador/configuracoes')).toBeNull();
    expect(itemDoCaminho('/treinador/configuracoes/marca/x')).toBeNull();
    expect(rotaInteiraDoCaminho('/treinador/configuracoes/contato')).toBe('/treinador/marca');
    expect(rotaInteiraDoCaminho('/treinador/configuracoes/padroes-do-acompanhamento')).toBe('/treinador/marca');
    expect(rotaInteiraDoCaminho('/treinador/configuracoes/auditoria')).toBe('/treinador/auditoria');
    expect(rotaInteiraDoCaminho('/treinador/configuracoes/financeiro-planos')).toBe('/treinador/financeiro');
    expect(rotaInteiraDoCaminho('/treinador/configuracoes/xyz')).toBeNull();
    expect(rotaInteiraDoCaminho('/treinador/marca')).toBeNull();
    expect(ehItemEmbutido('toString')).toBe(false);
  });

  it('a guarda do item embutido é a da rota inteira, e id desconhecido falha fechado', () => {
    expect(podeAcessarTela('/treinador/configuracoes/meus-dados', () => false)).toBe(true);
    expect(podeAcessarTela('/treinador/configuracoes/marca', () => true, false, false)).toBe(false);
    expect(podeAcessarTela('/treinador/configuracoes/marca', () => true, false, true)).toBe(true);
    expect(podeAcessarTela('/treinador/configuracoes/padroes-do-acompanhamento', () => true, false, false)).toBe(false);
    expect(podeAcessarTela('/treinador/configuracoes/padroes-do-acompanhamento', () => true, false, true)).toBe(true);
    expect(podeAcessarTela('/treinador/configuracoes/minha-conta', (c) => c === 'CONTA_LER')).toBe(true);
    expect(podeAcessarTela('/treinador/configuracoes/minha-conta', () => false)).toBe(false);
    expect(podeAcessarTela('/treinador/configuracoes/tags-dos-alunos', (c) => c === 'ALUNO_LER')).toBe(true);
    // Os itens das telas do menu principal (28/11): a guarda da tela inteira, com as mesmas chaves.
    expect(podeAcessarTela('/treinador/configuracoes/auditoria', (c) => c === 'AUDITORIA_LER')).toBe(podeAcessarTela('/treinador/auditoria', (c) => c === 'AUDITORIA_LER'));
    expect(podeAcessarTela('/treinador/configuracoes/auditoria', () => false)).toBe(false);
    expect(podeAcessarTela('/treinador/configuracoes/financeiro-planos', () => true, false, true)).toBe(false);
    expect(podeAcessarTela('/treinador/configuracoes/financeiro-planos', () => true, true, true)).toBe(true);
    expect(podeAcessarTela('/treinador/configuracoes/equipe-membros', () => false)).toBe(false);
    expect(podeAcessarTela('/treinador/configuracoes/xyz', () => true, true, true)).toBe(false);
  });

  it('o "Saiba mais" e o título da aba são os da tela inteira', () => {
    expect(artigoDaTela('/treinador/configuracoes/seguranca')).toBeNull();
    expect(artigoDaTela('/treinador/configuracoes/meus-dados')).toBeNull();
    expect(artigoDaTela('/treinador/configuracoes/termos')).toBe('/treinador/ajuda?secao=privacidade');
    expect(artigoDaTela('/treinador/configuracoes/marca')).toBe(artigoDaTela('/treinador/marca'));
    expect(artigoDaTela('/treinador/configuracoes')).toBe('/treinador/ajuda?secao=consultoria');
    expect(nomeDaTela('/treinador/configuracoes/seguranca')).toBe('Segurança');
    expect(nomeDaTela('/treinador/configuracoes/minha-conta')).toBe('Assinatura e faturas');
    expect(nomeDaTela('/treinador/configuracoes')).toBe('Configurações');
    // Item que abre só uma parte de uma tela do menu: o nome é o do item (o h1 à direita); a tela inteira, o dela.
    expect(nomeDaTela('/treinador/configuracoes/equipe-perfis')).toBe('Perfis e permissões');
    expect(nomeDaTela('/treinador/configuracoes/financeiro-lembretes')).toBe('Lembretes de cobrança');
    expect(nomeDaTela('/treinador/configuracoes/auditoria')).toBe(nomeDaTela('/treinador/auditoria'));
    expect(artigoDaTela('/treinador/configuracoes/auditoria')).toBe(artigoDaTela('/treinador/auditoria'));
  });

  it('o item "Aniversários dos alunos" saiu (a opção mora no bloco do Início)', () => {
    expect(ids(CARTOES_DE_CONFIGURACAO)).not.toContain('aniversarios');
    expect(buscarCartoes('aniversario', CARTOES_DE_CONFIGURACAO)).toEqual([]);
  });
});
