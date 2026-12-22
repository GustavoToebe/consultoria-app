// permissões em matriz (23/11)
import { CATALOGO_DE_EXEMPLO } from './catalogoDePermissoes.exemplo';
import {
  arranjoDaPagina, contagemNoIndice, LARGURA_DO_INDICE, LARGURA_MINIMA_DA_MATRIZ, textoDoUso, VAO_DAS_COLUNAS, alternarCaixa, alternarSecao, estadoDaCaixa, estadoDaSecao, filtrarMatriz, montarMatriz, MOTIVO_DO_TETO, nivelDoRecurso, perfilAlterado,
  resumoDasPermissoes, rotulosDaMatriz, type CaixaDaMatriz, type SecaoDaMatriz,
} from './matrizDePermissoes';
import { completarPermissoes } from './perfilEquipe';

const matriz = montarMatriz(CATALOGO_DE_EXEMPLO);
const caixas = (secoes: readonly SecaoDaMatriz[]) =>
  secoes.flatMap((s) => s.linhas.flatMap((l) => [...Object.values(l.celulas), ...l.outras].filter((c): c is CaixaDaMatriz => !!c)));
const caixa = (codigo: string) => caixas(matriz).find((c) => c.codigo === codigo)!;
const linha = (recurso: string) => matriz.flatMap((s) => s.linhas).find((l) => l.recurso === recurso)!;
const rotulos = rotulosDaMatriz(matriz);
const todos = () => true;

describe('montar a matriz a partir do catálogo da API', () => {
  it('cada código do catálogo cai em exatamente uma caixa, na seção dele', () => {
    const codigos = caixas(matriz).map((c) => c.codigo);
    expect(codigos.sort()).toEqual(CATALOGO_DE_EXEMPLO.map((p) => p.codigo).sort());
    expect(matriz.map((s) => s.secao)).toEqual(['Início', 'Alunos', 'Planos', 'Atualizações', 'Conteúdo', 'Consultoria']);
    for (const s of matriz) expect(s.codigos.sort()).toEqual(CATALOGO_DE_EXEMPLO.filter((p) => p.secao === s.secao).map((p) => p.codigo).sort());
  });

  it('linhas por recurso e colunas pelo sufixo: Ver, Criar e editar, Publicar; o resto em Outras com o nome à vista', () => {
    expect(linha('Treino').celulas).toMatchObject({ ver: { codigo: 'TREINO_LER' }, editar: { codigo: 'TREINO_ALTERAR' }, publicar: { codigo: 'TREINO_PUBLICAR' } });
    expect(linha('Cadastro').outras.map((c) => c.nome)).toEqual(['Gerar convite']);
    expect(linha('Privacidade').outras.map((c) => c.nome)).toEqual(['Exportar', 'Anonimizar']);
    expect(linha('Registros').outras.map((c) => c.nome)).toEqual(['Marcar como visto']);
    expect(linha('Modelos').outras.map((c) => c.nome)).toEqual(['Aplicar ao aluno']);
    expect(linha('Painel').celulas.ver?.codigo).toBe('PAINEL_VER');
    // Ação que não existe para o recurso: célula vazia.
    expect(linha('Privacidade').celulas).toEqual({ ver: null, editar: null, publicar: null });
    expect(linha('Pastas').celulas.ver).toBeNull();
  });

  it('nome acessível "recurso: ação" e o texto longo como dica, não como rótulo', () => {
    expect(caixa('TREINO_ALTERAR').rotuloAcessivel).toBe('Treino: criar e editar');
    expect(caixa('ALUNO_CONVITE').rotuloAcessivel).toBe('Cadastro: gerar convite');
    const interessados = caixa('INSCRICAO_ALTERAR');
    expect(interessados.nome).toBe('Criar e editar');
    expect(interessados.dica).toBe('Atender, aceitar e recusar: interessados; configurar o link de inscrição.');
    expect(interessados.dicaAcrescenta).toBe(true);
    // A dica que só repete recurso e coluna fica para o leitor de tela.
    // A descrição que diz o que a caixa faz (01/12, R1128-C42) acrescenta: vira dica à vista.
    expect(caixa('ALUNO_LER').dicaAcrescenta).toBe(true);
    expect(caixa('TREINO_PUBLICAR').dicaAcrescenta).toBe(false);
    expect(caixa('ALUNO_CONVITE').dicaAcrescenta).toBe(false);
    expect(caixa('PAINEL_VER').dicaAcrescenta).toBe(false);
  });

  it('nenhuma célula fixa com duas permissões: ergogênicos em linha própria e as duas da equipe com nomes diferentes', () => {
    expect(linha('Biblioteca').celulas).toMatchObject({ ver: { codigo: 'BIBLIOTECA_LER' }, editar: { codigo: 'BIBLIOTECA_ALTERAR' } });
    expect(linha('Medicação e ergogênicos').celulas).toMatchObject({ ver: { codigo: 'ERGOGENICO_LER' }, editar: { codigo: 'ERGOGENICO_ALTERAR' } });
    // O defeito "Equipe · Criar e editar: equipe" duas vezes: dois códigos com a mesma descrição na API.
    const equipe = linha('Equipe');
    expect(equipe.celulas.ver?.codigo).toBe('EQUIPE_LER');
    expect(equipe.outras.map((c) => [c.codigo, c.rotuloAcessivel])).toEqual([
      ['USUARIO_ALTERAR', 'Equipe: convidar e editar membros'],
      ['PERFIL_ALTERAR', 'Equipe: criar e editar perfis'],
    ]);
    const nomes = caixas(matriz).map((c) => c.rotuloAcessivel);
    expect(new Set(nomes).size).toBe(nomes.length);
  });

  it('código novo da API nunca some: sem lugar livre na linha, vai para Outras com o verbo da descrição', () => {
    const m = montarMatriz([
      ...CATALOGO_DE_EXEMPLO.filter((p) => p.modulo === 'Treino'),
      { codigo: 'TREINO_REVISAR_ALTERAR', secao: 'Planos', modulo: 'Treino', descricao: 'Revisar: treino.', sensivel: false },
      { codigo: 'NOVO_RECURSO', secao: 'Novidades', modulo: 'Algo', descricao: 'Fazer algo: novo.', sensivel: true },
    ]);
    expect(m.flatMap((s) => s.linhas.flatMap((l) => l.outras.map((c) => c.nome)))).toEqual(['Revisar', 'Fazer algo']);
    expect(m.find((s) => s.secao === 'Novidades')?.linhas[0].sensivel).toBe(true);
  });

  it('dado sensível: o selo é do recurso se alguma permissão dele for; cada caixa guarda o seu', () => {
    expect(linha('Dados sensíveis').sensivel).toBe(true);
    expect(linha('Check-in').sensivel).toBe(true);
    expect(caixa('ATUALIZACAO_LER').sensivel).toBe(true);
    expect(caixa('ATUALIZACAO_RESPONDER').sensivel).toBe(false);
    expect(linha('Biblioteca').sensivel).toBe(false);
    expect(linha('Medicação e ergogênicos').sensivel).toBe(true);
  });

  it('selo em todo recurso sensível, inclusive "Dados sensíveis" (11/12: a mesma regra da Privacidade)', () => {
    const comSelo = matriz.flatMap((s) => s.linhas.filter((l) => l.sensivel).map((l) => l.recurso));
    expect(comSelo).toEqual(['Dados sensíveis', 'Privacidade', 'Exames de sangue', 'Check-in', 'Anamnese', 'Fotos antigas', 'Medicação e ergogênicos', 'Financeiro', 'WhatsApp', 'Contratos', 'Satisfação', 'Assistente de IA']);
    expect(linha('Cadastro').sensivel).toBe(false);
  });

  it('as duas da equipe ficam com a dica que a API manda', () => {
    expect(caixa('USUARIO_ALTERAR').dica).toBe('Criar e editar: membros da equipe.');
    expect(caixa('PERFIL_ALTERAR').dica).toBe('Criar e editar: perfis de acesso.');
  });

  it('arranjo da página pela área medida: índice ao lado quando cabe com a matriz; matriz ou blocos na coluna das seções', () => {
    const comIndice = LARGURA_DO_INDICE + VAO_DAS_COLUNAS + LARGURA_MINIMA_DA_MATRIZ;
    expect(arranjoDaPagina(358)).toEqual({ indice: false, forma: 'blocos' }); // celular de 390
    expect(arranjoDaPagina(648)).toEqual({ indice: false, forma: 'blocos' }); // janela de 768, menu em trilho
    expect(arranjoDaPagina(737)).toEqual({ indice: false, forma: 'matriz' }); // janela de 1024 com o menu aberto
    expect(arranjoDaPagina(993)).toEqual({ indice: true, forma: 'matriz' }); // 1280, menu aberto e barra de rolagem
    expect(arranjoDaPagina(1094)).toEqual({ indice: true, forma: 'matriz' }); // 1366
    expect(arranjoDaPagina(3104)).toEqual({ indice: true, forma: 'matriz' }); // 3440
    expect(arranjoDaPagina(comIndice - 1)).toEqual({ indice: false, forma: 'matriz' });
    expect(arranjoDaPagina(comIndice)).toEqual({ indice: true, forma: 'matriz' });
    expect(arranjoDaPagina(LARGURA_MINIMA_DA_MATRIZ - 1).forma).toBe('blocos');
  });

  it('contagem no índice e o uso do perfil', () => {
    expect(contagemNoIndice({ marcadas: 7, total: 13 })).toBe('7/13');
    expect(contagemNoIndice({ marcadas: 0, total: 0 })).toBe('—');
    expect([0, 1, 4].map(textoDoUso)).toEqual(['Nenhum membro usa este perfil', 'Usado por 1 membro', 'Usado por 4 membros']);
  });
});

describe('caixas travadas: dependência e teto', () => {
  it('marcada por outra fica travada com "Necessária para …"; desmarcar a que depende libera', () => {
    let marcadas = completarPermissoes(['TREINO_PUBLICAR']);
    const ler = () => estadoDaCaixa('TREINO_LER', new Set(marcadas), true, rotulos);
    expect(ler()).toEqual({ marcada: true, travada: true, motivo: 'Necessária para Treino: criar e editar e Treino: publicar.' });
    expect(estadoDaCaixa('TREINO_ALTERAR', new Set(marcadas), true, rotulos).motivo).toBe('Necessária para Treino: publicar.');
    marcadas = alternarCaixa(marcadas, 'TREINO_PUBLICAR', false);
    expect(estadoDaCaixa('TREINO_ALTERAR', new Set(marcadas), true, rotulos)).toEqual({ marcada: true, travada: false, motivo: null });
    marcadas = alternarCaixa(marcadas, 'TREINO_ALTERAR', false);
    expect(ler()).toEqual({ marcada: true, travada: false, motivo: null });
  });

  it('três dependentes: lista com vírgula e "e"', () => {
    const marcadas = new Set(completarPermissoes(['ALUNO_ALTERAR', 'ALUNO_CONVITE', 'PASTA_ALTERAR']));
    expect(estadoDaCaixa('ALUNO_LER', marcadas, true, rotulos).motivo).toBe('Necessária para Cadastro: criar e editar, Cadastro: gerar convite e Pastas: criar e editar.');
  });

  it('acima do teto de quem edita: travada com o motivo, marcada ou não', () => {
    expect(estadoDaCaixa('FINANCEIRO_LER', new Set(), false, rotulos)).toEqual({ marcada: false, travada: true, motivo: MOTIVO_DO_TETO });
  });

  it('marcar uma caixa leva junto o que ela exige (ergogênicos pedem a biblioteca, como na API)', () => {
    expect(alternarCaixa([], 'ERGOGENICO_ALTERAR', true).sort()).toEqual(['BIBLIOTECA_LER', 'ERGOGENICO_ALTERAR', 'ERGOGENICO_LER']);
  });
});

describe('"Marcar toda a seção" com estado parcial e contagem', () => {
  const planos = matriz.find((s) => s.secao === 'Planos')!.codigos;
  it('vazia, parcial e cheia; a contagem é do que quem edita pode atribuir', () => {
    expect(estadoDaSecao(planos, new Set(), todos)).toEqual({ marcadas: 0, total: 7, valor: false });
    expect(estadoDaSecao(planos, new Set(['TREINO_LER', 'DIETA_LER']), todos)).toEqual({ marcadas: 2, total: 7, valor: 'misto' });
    expect(estadoDaSecao(planos, new Set(planos), todos).valor).toBe(true);
    expect(estadoDaSecao(planos, new Set(['TREINO_LER']), (c) => c.startsWith('TREINO'))).toEqual({ marcadas: 1, total: 3, valor: 'misto' });
  });

  it('parcial marca tudo (e o que a seção exige de fora); cheia desmarca', () => {
    const cheia = alternarSecao(['TREINO_LER'], planos, todos, 'misto');
    expect(cheia).toEqual(expect.arrayContaining([...planos, 'ALUNO_LER']));
    expect(alternarSecao(cheia, planos, todos, true)).toEqual(['ALUNO_LER']);
  });

  it('desmarcar a seção mantém, travado, o que outra seção ainda exige', () => {
    const alunos = matriz.find((s) => s.secao === 'Alunos')!.codigos;
    const atuais = completarPermissoes([...alunos, 'ATUALIZACAO_LER']);
    const depois = alternarSecao(atuais, alunos, todos, true);
    expect(depois.sort()).toEqual(['ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'ATUALIZACAO_LER']);
    expect(estadoDaSecao(alunos, new Set(depois), todos).valor).toBe('misto');
    expect(estadoDaCaixa('ALUNO_SENSIVEL_LER', new Set(depois), true, rotulos).motivo).toBe('Necessária para Check-in: ver.');
  });

  it('só mexe no que quem edita pode atribuir', () => {
    const conteudo = matriz.find((s) => s.secao === 'Conteúdo')!.codigos;
    const semErgogenico = (c: string) => !c.startsWith('ERGOGENICO');
    expect(alternarSecao([], conteudo, semErgogenico, false)).not.toContain('ERGOGENICO_LER');
  });
});

describe('resumo vivo, filtro e alteração', () => {
  it('"14 permissões · 3 com dado sensível", singular e códigos fora do catálogo ignorados', () => {
    const marcadas = new Set(completarPermissoes(['TREINO_PUBLICAR', 'ATUALIZACAO_RESPONDER', 'DESCONHECIDO']));
    expect(resumoDasPermissoes(marcadas, CATALOGO_DE_EXEMPLO)).toMatchObject({ total: 7, sensiveis: 2, texto: '7 permissões · 2 com dado sensível' });
    expect(resumoDasPermissoes(new Set(['PAINEL_VER']), CATALOGO_DE_EXEMPLO).texto).toBe('1 permissão · 0 com dado sensível');
  });

  it('filtra sem acento por recurso, ação ou dica; a seção que casa pelo nome fica inteira; a contagem continua da seção', () => {
    const recursos = (t: string) => filtrarMatriz(matriz, t).flatMap((s) => s.linhas.map((l) => l.recurso));
    expect(recursos('medicacao')).toEqual(['Medicação e ergogênicos']);
    expect(recursos('link de inscri')).toEqual(['Interessados']);
    expect(recursos('anonimizar')).toEqual(['Privacidade']);
    expect(recursos('dado sensivel')).toEqual(['Dados sensíveis', 'Privacidade', 'Exames de sangue', 'Check-in', 'Anamnese', 'Fotos antigas', 'Medicação e ergogênicos', 'Financeiro', 'WhatsApp', 'Contratos', 'Satisfação', 'Assistente de IA']);
    expect(recursos('planos')).toEqual(expect.arrayContaining(['Pastas', 'Treino', 'Dieta', 'Financeiro']));
    expect(filtrarMatriz(matriz, 'medicacao')[0].codigos).toHaveLength(10);
    expect(filtrarMatriz(matriz, 'nada disso')).toEqual([]);
    expect(filtrarMatriz(matriz, '  ')).toHaveLength(matriz.length);
  });

  it('nível do recurso em palavras: sem acesso, só vê, vê e edita, vê, edita e publica (R1128-C42)', () => {
    expect(nivelDoRecurso(linha('Treino'), new Set())).toBe('Sem acesso');
    expect(nivelDoRecurso(linha('Treino'), new Set(['TREINO_LER']))).toBe('Só vê');
    expect(nivelDoRecurso(linha('Treino'), new Set(['TREINO_LER', 'TREINO_ALTERAR']))).toBe('Vê e edita');
    expect(nivelDoRecurso(linha('Treino'), new Set(['TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR']))).toBe('Vê, edita e publica');
    // Desmarcar "Criar e editar" mantém "Ver": o nível diz "Só vê", não "Sem acesso".
    expect(nivelDoRecurso(linha('Treino'), new Set(alternarCaixa(['TREINO_LER', 'TREINO_ALTERAR'], 'TREINO_ALTERAR', false)))).toBe('Só vê');
    expect(nivelDoRecurso(linha('Auditoria'), new Set(['AUDITORIA_LER']))).toBe('Vê');
    // Todo recurso tem o nível (11/12): Pastas só tem "Criar e editar"; Privacidade e Registros, ações em "Outras".
    expect(nivelDoRecurso(linha('Pastas'), new Set())).toBe('Sem acesso');
    expect(nivelDoRecurso(linha('Pastas'), new Set(['PASTA_ALTERAR', 'ALUNO_LER']))).toBe('Edita');
    expect(nivelDoRecurso(linha('Privacidade'), new Set())).toBe('Sem acesso');
    expect(nivelDoRecurso(linha('Privacidade'), new Set(['ALUNO_EXPORTAR']))).toBe('1 de 2 ações');
    expect(nivelDoRecurso(linha('Privacidade'), new Set(['ALUNO_EXPORTAR', 'ALUNO_ANONIMIZAR']))).toBe('2 de 2 ações');
    expect(nivelDoRecurso({ celulas: { ver: null, editar: null, publicar: null }, outras: [caixa('ALUNO_EXPORTAR')] }, new Set(['ALUNO_EXPORTAR']))).toBe('Com acesso');
    expect(nivelDoRecurso({ celulas: { ver: null, editar: null, publicar: null }, outras: [] }, new Set())).toBe('Sem acesso');
    expect(matriz.flatMap((s) => s.linhas.map((l) => nivelDoRecurso(l, new Set())))).not.toContain(null);
  });

  it('alterado: nome, descrição, situação, só os próprios alunos ou o conjunto de permissões (a ordem não conta)', () => {
    const inicial = { nome: 'Estagiário', descricao: '', ativo: true, soAlunosProprios: false, permissoes: ['ALUNO_LER', 'TREINO_LER'] };
    expect(perfilAlterado(inicial, { ...inicial, soAlunosProprios: true })).toBe(true);
    expect(perfilAlterado(inicial, { ...inicial, permissoes: ['TREINO_LER', 'ALUNO_LER'] })).toBe(false);
    expect(perfilAlterado(inicial, { ...inicial, permissoes: ['ALUNO_LER'] })).toBe(true);
    expect(perfilAlterado(inicial, { ...inicial, ativo: false })).toBe(true);
    expect(perfilAlterado(inicial, { ...inicial, nome: 'Estagiária' })).toBe(true);
  });
});
