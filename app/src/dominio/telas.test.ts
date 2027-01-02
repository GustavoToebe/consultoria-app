import { FUNCIONALIDADES } from './funcionalidadesDoPlano';
import { pode } from './permissoes';
import { MENU_DO_TREINADOR, posicaoNoMenu } from './gruposDoMenu';
import { buscarCartoes, CARTOES_DE_CONFIGURACAO } from './configuracoes';
import { acharNaBusca, alternarFavorito, atalhosPadrao, buscarTelas, chaveDosFavoritos, favoritosVisiveis, legendaDaTela, lerFavoritos, nomeDaTela, semAcento, TELAS, telasDaOrigem, telasPermitidas, tituloDaPagina, voltarAutomatico } from './telas';

const com = (codigos: string[]) => (codigo: string) => pode(codigos, codigo);
const ADMIN = ['PAINEL_VER', 'ALUNO_LER', 'ALUNO_ALTERAR', 'ALUNO_SENSIVEL_LER', 'ATUALIZACAO_LER', 'BIBLIOTECA_LER', 'MODELO_LER', 'MODELO_ALTERAR', 'MARCA_ALTERAR', 'EQUIPE_LER', 'USUARIO_ALTERAR', 'AUDITORIA_LER'];
const ids = (telas: { id: string }[]) => telas.map((t) => t.id);

describe('catálogo de telas', () => {
  it('não repete id e todo caminho começa em /treinador', () => {
    expect(new Set(TELAS.map((t) => t.id)).size).toBe(TELAS.length);
    expect(TELAS.every((t) => t.href.startsWith('/treinador'))).toBe(true);
  });

  it('mostra só o que o perfil pode abrir, com a mesma regra do menu', () => {
    const tudo = telasPermitidas(com(ADMIN));
    expect(ids(tudo)).toEqual(expect.arrayContaining(['inicio', 'novo-aluno', 'novo-modelo', 'convidar-membro', 'atualizacoes-revisar', 'auditoria']));
    const assistente = telasPermitidas(com(['PAINEL_VER', 'ALUNO_LER', 'BIBLIOTECA_LER', 'MODELO_LER']));
    expect(ids(assistente)).toEqual(['inicio', 'alunos', 'planejamento', 'biblioteca', 'numeros', 'ajuda', 'configuracoes', 'novidades', 'meus-dados', 'seguranca', 'ajustes', 'termos', 'metodologias']);
    expect(ids(telasPermitidas(com([])))).toEqual(['ajuda', 'configuracoes', 'novidades', 'meus-dados', 'seguranca', 'ajustes', 'termos']);
  });

  it('Configurações (o hub) é achada por nome e por sinônimo, por qualquer perfil, e dá nome à aba do navegador', () => {
    const sem = telasPermitidas(com([]));
    expect(ids(buscarTelas('configuracoes', sem))[0]).toBe('configuracoes');
    expect(ids(buscarTelas('preferencias', sem))).toContain('configuracoes');
    expect(ids(buscarTelas('ajustes', sem))).toContain('ajustes');
    expect(ids(buscarTelas('aparencia e preferencias', sem))[0]).toBe('ajustes');
    expect(nomeDaTela('/treinador/configuracoes')).toBe('Configurações');
  });

  it('Regras de atenção: dá nome à aba do navegador, mas não entra na busca global (a chave nasce desligada)', () => {
    expect(nomeDaTela('/treinador/regras-de-atencao')).toBe('Regras de atenção');
    expect(tituloDaPagina('/treinador/regras-de-atencao', 'Saraiva Team')).toBe('Regras de atenção · Saraiva Team');
    expect(buscarTelas('regras de atencao', telasPermitidas(com(ADMIN)))).toEqual([]);
  });

  it('Medicação e ergogênicos só aparece e só é achado com ERGOGENICO_LER', () => {
    const sem = telasPermitidas(com(ADMIN));
    expect(ids(sem)).not.toContain('ergogenicos');
    expect(ids(buscarTelas('ergogenicos', sem))).toEqual([]);
    expect(ids(buscarTelas('medicacao', sem))).toEqual([]);
    const com1 = telasPermitidas(com([...ADMIN, 'ERGOGENICO_LER']));
    expect(ids(buscarTelas('medicacao', com1))).toEqual(['ergogenicos']);
    // É atalho para a aba da Biblioteca, não uma tela: não vira favorito.
    expect(ids(favoritosVisiveis(['ergogenicos'], com1))).toEqual([]);
  });

  it('questionários: atalho só com QUESTIONARIO_LER, "Novo questionário" só com ALTERAR; quem só lê questionário vê o Planejamento', () => {
    const leitor = ids(telasPermitidas(com(['QUESTIONARIO_LER'])));
    expect(leitor).toEqual(expect.arrayContaining(['planejamento', 'questionarios']));
    expect(leitor).not.toContain('novo-questionario');
    expect(ids(telasPermitidas(com(['MODELO_LER'])))).not.toContain('questionarios');
    expect(ids(telasPermitidas(com(['QUESTIONARIO_LER', 'QUESTIONARIO_ALTERAR'])))).toContain('novo-questionario');
    expect(ids(telasPermitidas(com(['QUESTIONARIO_LER', 'QUESTIONARIO_ALTERAR'])))).toContain('nova-anamnese');
    expect(leitor).not.toContain('nova-anamnese');
    expect(ids(buscarTelas('check-in', telasPermitidas(com(['QUESTIONARIO_LER']))))).toContain('questionarios');
    expect(ids(favoritosVisiveis(['questionarios'], telasPermitidas(com(['QUESTIONARIO_LER']))))).toEqual([]);
  });

  it('Comunidade só com TREINO_LER (a regra da tela, sem permissão extra no catálogo) e a busca acha por "mural" e "aulões"', () => {
    expect(TELAS.find((t) => t.id === 'comunidade')?.permissao).toBeNull();
    expect(ids(telasPermitidas(com(ADMIN)))).not.toContain('comunidade');
    const leitor = telasPermitidas(com(['TREINO_LER']));
    expect(ids(buscarTelas('mural', leitor))).toEqual(['comunidade']);
    expect(ids(buscarTelas('auloes', leitor))).toEqual(['comunidade']);
    expect(ids(buscarTelas('ranking', leitor))).toEqual([]);
  });

  it('Interessados só com INSCRICAO_LER, e a busca acha por "inscrição" e "link"', () => {
    expect(ids(telasPermitidas(com(ADMIN)))).not.toContain('interessados');
    const atendente = telasPermitidas(com(['INSCRICAO_LER']));
    expect(ids(atendente)).toContain('interessados');
    expect(ids(buscarTelas('inscricao', atendente))).toEqual(['interessados']);
    expect(ids(buscarTelas('link de inscrição', atendente))).toEqual(['interessados']);
    expect(nomeDaTela('/treinador/interessados')).toBe('Interessados');
  });

  it('Agenda pede as mesmas permissões das Atualizações e a busca a acha por "semana"', () => {
    expect(ids(telasPermitidas(com(['ATUALIZACAO_LER'])))).not.toContain('agenda');
    expect(ids(telasPermitidas(com(['ALUNO_SENSIVEL_LER'])))).not.toContain('agenda');
    const completa = telasPermitidas(com(['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER']));
    expect(ids(completa)).toContain('agenda');
    expect(ids(buscarTelas('semana', completa))).toEqual(['agenda']);
    expect(nomeDaTela('/treinador/agenda')).toBe('Agenda');
  });

  it('Agenda também abre só com AGENDA_LER; "Novo compromisso" pede AGENDA_ALTERAR', () => {
    const leitura = telasPermitidas(com(['ALUNO_LER', 'AGENDA_LER']));
    expect(ids(leitura)).toContain('agenda');
    expect(ids(buscarTelas('consultas', leitura))).toEqual(['agenda']);
    expect(ids(buscarTelas('compromisso', leitura))).toEqual(['agenda']);
    const marca = telasPermitidas(com(['ALUNO_LER', 'AGENDA_LER', 'AGENDA_ALTERAR']));
    expect(ids(buscarTelas('marcar consulta', marca))).toEqual(['novo-compromisso']);
  });

  it('Novo evento pede AGENDA_ALTERAR e a busca acha por "criar evento"', () => {
    const sem = telasPermitidas(com(['ALUNO_LER', 'AGENDA_LER']));
    expect(ids(buscarTelas('criar evento', sem))).toEqual([]);
    const marca = telasPermitidas(com(['ALUNO_LER', 'AGENDA_LER', 'AGENDA_ALTERAR']));
    expect(ids(buscarTelas('criar evento', marca))).toEqual(['novo-evento']);
  });

  it('Números pede só PAINEL_VER (como o Início) e a busca acha por "relatório" e "alunos ativos"', () => {
    expect(ids(telasPermitidas(com(['ALUNO_LER'])))).not.toContain('numeros');
    expect(ids(telasPermitidas(com(['ATUALIZACAO_LER', 'ALUNO_SENSIVEL_LER'])))).not.toContain('numeros');
    const painel = telasPermitidas(com(['PAINEL_VER']));
    expect(ids(painel)).toContain('numeros');
    expect(ids(buscarTelas('relatório', painel))).toEqual(['numeros']);
    expect(ids(buscarTelas('alunos ativos', painel))).toEqual(['numeros']);
    expect(nomeDaTela('/treinador/numeros')).toBe('Números');
    expect(tituloDaPagina('/treinador/numeros', 'Saraiva Team')).toBe('Números · Saraiva Team');
  });

  it('Vitrine pede VITRINE_LER e a chave ligada; fica em Vendas e a busca acha por loja e promoção', () => {
    expect(ids(telasPermitidas(com(['VITRINE_LER'])))).not.toContain('vitrine');
    expect(ids(telasPermitidas(com(['ALUNO_LER']), undefined, undefined, false, false, true))).not.toContain('vitrine');
    const tudo = telasPermitidas(com(['VITRINE_LER']), undefined, undefined, false, false, true);
    expect(ids(tudo)).toContain('vitrine');
    expect(ids(buscarTelas('loja', tudo))).toEqual(['vitrine']);
    expect(ids(buscarTelas('promoção', tudo))).toEqual(['vitrine']);
    expect(TELAS.find((t) => t.id === 'vitrine')?.secao).toBe('Vendas');
    expect(nomeDaTela('/treinador/vitrine')).toBe('Vitrine');
  });

  it('Financeiro pede FINANCEIRO_LER e o módulo ligado; some do catálogo e da busca sem um dos dois', () => {
    const pagador = ['ALUNO_LER', 'FINANCEIRO_LER'];
    expect(ids(telasPermitidas(com(pagador)))).not.toContain('financeiro');
    expect(ids(telasPermitidas(com(['ALUNO_LER']), undefined, undefined, true))).not.toContain('financeiro');
    const tudo = telasPermitidas(com(pagador), undefined, undefined, true);
    expect(ids(tudo)).toContain('financeiro');
    expect(ids(buscarTelas('mensalidade', tudo))).toEqual(['financeiro']);
    expect(ids(buscarTelas('inadimplência', tudo))).toEqual(['financeiro']);
    expect(ids(buscarTelas('faturas', tudo))).toEqual([]);
    expect(TELAS.find((t) => t.id === 'financeiro')?.secao).toBe('Gestão');
    expect(nomeDaTela('/treinador/financeiro')).toBe('Financeiro');
    expect(tituloDaPagina('/treinador/financeiro', 'Saraiva Team')).toBe('Financeiro · Saraiva Team');
  });

  it('"faturas" e "assinatura" acham Assinatura e faturas, não o Financeiro', () => {
    const conta = telasPermitidas(com(['CONTA_LER']));
    expect(ids(buscarTelas('faturas', conta))).toEqual(['minha-conta']);
    expect(ids(buscarTelas('assinatura', conta))).toEqual(['minha-conta']);
  });

  it('ação com permissão extra exige a permissão além da tela', () => {
    // Pode ver o planejamento e a equipe, mas não criar modelo nem convidar.
    const leitor = ids(telasPermitidas(com(['MODELO_LER', 'EQUIPE_LER'])));
    expect(leitor).toEqual(expect.arrayContaining(['planejamento', 'equipe']));
    expect(leitor).not.toContain('novo-modelo');
    expect(leitor).not.toContain('convidar-membro');
    // Atualizações pedem também o dado sensível, como na guarda da tela.
    expect(ids(telasPermitidas(com(['ATUALIZACAO_LER'])))).not.toContain('atualizacoes');
  });
});

describe('funcionalidades do plano no catálogo', () => {
  it('sem a lista (pacote antigo ou offline), tudo segue como antes', () => {
    expect(ids(telasPermitidas(com(ADMIN), TELAS, undefined))).toContain('convidar-membro');
  });

  it('EQUIPE desligada: "Convidar membro" some da lista e da busca, e a tela Equipe continua', () => {
    const liberadas = ['MOBILIDADE', 'PDF'];
    const permitidas = telasPermitidas(com(ADMIN), TELAS, liberadas);
    expect(ids(permitidas)).not.toContain('convidar-membro');
    expect(ids(permitidas)).toContain('equipe');
    expect(buscarTelas('convidar', permitidas)).toEqual([]);
    expect(ids(buscarTelas('equipe', permitidas))).toContain('equipe');
  });

  it('EQUIPE ligada mantém "Convidar membro"; desligar outra funcionalidade não mexe nele', () => {
    expect(ids(telasPermitidas(com(ADMIN), TELAS, ['EQUIPE']))).toContain('convidar-membro');
    expect(ids(telasPermitidas(com(ADMIN), TELAS, ['EQUIPE']))).toContain('novo-modelo');
  });

  it('Documentos (PDF): só o administrador com MARCA_ALTERAR e com PDF no plano; a busca acha por pdf, tema e modelo', () => {
    const admin = (liberadas?: string[]) => ids(telasPermitidas(com(ADMIN), TELAS, liberadas, false, true));
    expect(admin()).toContain('documentos-pdf');
    expect(admin(['PDF'])).toContain('documentos-pdf');
    expect(admin(['MOBILIDADE', 'EQUIPE'])).not.toContain('documentos-pdf');
    expect(ids(telasPermitidas(com(ADMIN)))).not.toContain('documentos-pdf');
    expect(ids(telasPermitidas(com(ADMIN.filter((p) => p !== 'MARCA_ALTERAR')), TELAS, undefined, false, true))).not.toContain('documentos-pdf');
    const permitidas = telasPermitidas(com(ADMIN), TELAS, undefined, false, true);
    for (const termo of ['pdf', 'documentos', 'tema do pdf', 'modelo']) expect(ids(buscarTelas(termo, permitidas))).toContain('documentos-pdf');
    expect(TELAS.find((t) => t.id === 'documentos-pdf')?.secao).toBe('Configurações');
    expect(nomeDaTela('/treinador/documentos')).toBe('Documentos (PDF)');
    expect(voltarAutomatico('/treinador/documentos', true)).toBe('/treinador/perfil');
  });

  it('todo item do catálogo que declara funcionalidade usa um código conhecido', () => {
    for (const t of TELAS) {
      if (t.funcionalidade !== undefined) expect(FUNCIONALIDADES as readonly string[]).toContain(t.funcionalidade);
    }
  });
});

describe('busca de telas', () => {
  const permitidas = telasPermitidas(com(ADMIN));
  it('ignora acento, caixa e usa sinônimos', () => {
    expect(semAcento('Atualizações')).toBe('atualizacoes');
    expect(ids(buscarTelas('ATUALIZAÇÕES', permitidas))[0]).toBe('atualizacoes');
    expect(ids(buscarTelas('exercicios', permitidas))).toEqual(['biblioteca', 'importacao']);
    expect(ids(buscarTelas('check-in', permitidas))).toEqual(expect.arrayContaining(['atualizacoes', 'atualizacoes-revisar']));
    expect(ids(buscarTelas('criar modelo', permitidas))[0]).toBe('novo-modelo');
  });
  it('exige todas as palavras e começa por quem inicia com o texto', () => {
    expect(ids(buscarTelas('novo', permitidas)).slice(0, 2)).toEqual(['novo-aluno', 'novo-modelo']);
    expect(buscarTelas('novo xyz', permitidas)).toEqual([]);
    expect(ids(buscarTelas('atualizacoes para', permitidas))).toEqual(['atualizacoes-revisar']);
  });
  it('texto vazio não devolve nada e o que o perfil não pode abrir nunca aparece', () => {
    expect(buscarTelas('   ', permitidas)).toEqual([]);
    const semEquipe = telasPermitidas(com(['PAINEL_VER']));
    expect(buscarTelas('convidar', semEquipe)).toEqual([]);
    expect(buscarTelas('equipe', semEquipe)).toEqual([]);
  });
  it('"senha" acha Meus dados e Segurança; "sair" não abre tela', () => {
    expect(ids(buscarTelas('senha', permitidas))).toEqual(expect.arrayContaining(['meus-dados', 'seguranca']));
    expect(buscarTelas('sair', permitidas)).toEqual([]);
  });
  it('não procura alunos pelo nome', () => {
    expect(buscarTelas('Maria', permitidas)).toEqual([]);
  });
});

describe('favoritos e legenda da busca', () => {
  const permitidas = telasPermitidas(com(ADMIN), TELAS, undefined, false, true);
  it('cada tela fica na seção da casa dela: Vendas, Gestão, Configurações (as da conta e as que moram lá) e Ajuda', () => {
    const secao = (id: string) => TELAS.find((t) => t.id === id)?.secao;
    expect(['interessados', 'vitrine', 'financeiro', 'contratos', 'numeros'].map(secao)).toEqual(['Vendas', 'Vendas', 'Gestão', 'Gestão', 'Gestão']);
    expect(['satisfacao', 'planejamento', 'metodologias', 'anamneses'].map(secao)).toEqual(['Acompanhamento', 'Conteúdo', 'Conteúdo', 'Conteúdo']);
    expect(['meus-dados', 'seguranca', 'minha-conta', 'marca', 'ajustes', 'configuracoes', 'equipe', 'auditoria', 'importacao', 'layouts', 'termos'].every((id) => secao(id) === 'Configurações')).toBe(true);
    expect(secao('ajuda')).toBe('Ajuda');
  });
  it('todo item do menu lateral tem a tela no catálogo, no mesmo grupo, e toda tela do catálogo cai num lugar do menu', () => {
    for (const lugar of MENU_DO_TREINADOR) {
      if (lugar.caminho === '/treinador/perfil') continue; // só no celular e no tablet nativo; as telas dele estão no catálogo
      if (['/treinador/tarefas', '/treinador/foco'].includes(lugar.caminho)) continue; // só no app de computador: o catálogo também é o da web
      const tela = TELAS.find((t) => !t.acao && t.href === lugar.caminho);
      expect(tela).toBeDefined();
      expect(tela?.secao).toBe(lugar.grupo ?? lugar.rodape ?? null);
    }
    for (const t of TELAS) expect(posicaoNoMenu(t.href.split('?')[0])).not.toBeNull();
  });
  it('legenda da busca: o grupo, "Ação · grupo" e "Tela inicial" no Início', () => {
    const porId = (id: string) => TELAS.find((t) => t.id === id)!;
    expect(legendaDaTela(porId('inicio'))).toBe('Tela inicial');
    expect(legendaDaTela(porId('alunos'))).toBe('Acompanhamento');
    expect(legendaDaTela(porId('novo-aluno'))).toBe('Ação · Acompanhamento');
    expect(legendaDaTela(porId('planilha-completa'))).toBe('Ação · Configurações › Importação');
    expect(legendaDaTela(porId('marca'))).toBe('Configurações');
    // Itens que mudaram de casa (10/12): a legenda diz onde moram agora.
    expect(legendaDaTela(porId('metodologias'))).toBe('Ação · Planejamento › Treino');
    expect(legendaDaTela(porId('anamneses'))).toBe('Ação · Planejamento › Formulários');
    expect(legendaDaTela(porId('equipe'))).toBe('Configurações › Equipe');
    expect(legendaDaTela(porId('layouts'))).toBe('Configurações › Consultoria');
    expect(legendaDaTela(porId('contratos'))).toBe('Gestão');
  });
  it('a busca acha pelo nome do grupo e pelo lugar', () => {
    expect(ids(buscarTelas('gestao', telasPermitidas(com(['PAINEL_VER']))))).toEqual(['numeros']);
    expect(ids(buscarTelas('metodologias', telasPermitidas(com(['MODELO_LER']))))).toEqual(['metodologias']);
    expect(ids(buscarTelas('metodologias', telasPermitidas(com(['QUESTIONARIO_LER']))))).toEqual([]);
    expect(ids(buscarTelas('formularios', telasPermitidas(com(['QUESTIONARIO_LER', 'QUESTIONARIO_ALTERAR']))))).toEqual(expect.arrayContaining(['anamneses', 'questionarios', 'perguntas-inscricao']));
    expect(ids(buscarTelas('dicionario', telasPermitidas(com(['ALUNO_ALTERAR']))))).toEqual(expect.arrayContaining(['dicionario-da-importacao']));
  });
  it('busca vazia sem favoritos sugere atalhos que o perfil pode abrir', () => {
    expect(ids(atalhosPadrao(permitidas))).toEqual(['atualizacoes-revisar', 'alunos', 'novo-aluno', 'planejamento', 'ajuda']);
    expect(ids(atalhosPadrao(telasPermitidas(com([]))))).toEqual(['ajuda']);
  });
  it('favoritos mantêm a ordem em que foram marcados', () => {
    let lista: string[] = [];
    lista = alternarFavorito(lista, 'equipe');
    lista = alternarFavorito(lista, 'alunos');
    lista = alternarFavorito(lista, 'biblioteca');
    expect(ids(favoritosVisiveis(lista, permitidas))).toEqual(['equipe', 'alunos', 'biblioteca']);
    lista = alternarFavorito(lista, 'alunos');
    expect(lista).toEqual(['equipe', 'biblioteca']);
    lista = alternarFavorito(lista, 'alunos');
    expect(lista).toEqual(['equipe', 'biblioteca', 'alunos']);
  });
  it('os favoritos são guardados pelo id: os já marcados continuam valendo com os grupos novos (D24)', () => {
    const antigos = ['inicio', 'alunos', 'atualizacoes', 'agenda', 'numeros', 'biblioteca', 'planejamento', 'equipe', 'auditoria', 'importacao', 'ajuda', 'termos', 'meus-dados', 'seguranca', 'marca', 'ajustes'];
    expect(ids(favoritosVisiveis(antigos, permitidas))).toEqual(antigos);
  });
  it('favorito sem permissão, repetido, de ação ou desconhecido não aparece', () => {
    const poucas = telasPermitidas(com(['PAINEL_VER', 'ALUNO_LER']));
    expect(ids(favoritosVisiveis(['equipe', 'alunos', 'alunos', 'novo-aluno', 'xyz', 'inicio'], poucas))).toEqual(['alunos', 'inicio']);
  });
  it('guarda por usuário, na chave treinos:<usuarioId>:favoritos', () => {
    expect(chaveDosFavoritos('u1')).toBe('treinos:u1:favoritos');
  });
  it('lê o JSON salvo sem quebrar com lixo', () => {
    expect(lerFavoritos('["a","b"]')).toEqual(['a', 'b']);
    expect(lerFavoritos('["a",3,null]')).toEqual(['a']);
    expect(lerFavoritos('{"a":1}')).toEqual([]);
    expect(lerFavoritos('não é json')).toEqual([]);
    expect(lerFavoritos(null)).toEqual([]);
  });
});

describe('nome da tela atual', () => {
  it('Contato e Padrões do acompanhamento têm o próprio nome, não o da Marca de quem herdam a guarda', () => {
    expect(nomeDaTela('/treinador/biblioteca/sem-ligacao')).toBe('Exercícios sem ligação');
    expect(nomeDaTela('/treinador/configuracoes/contato')).toBe('Contato');
    expect(nomeDaTela('/treinador/configuracoes/padroes-do-acompanhamento')).toBe('Padrões do acompanhamento');
    expect(nomeDaTela('/treinador/configuracoes/editor-de-treino')).toBe('Editor de treino');
    expect(nomeDaTela('/treinador/configuracoes/marca')).toBe('Marca');
    expect(tituloDaPagina('/treinador/configuracoes/contato', 'Consultoria Fictícia')).toBe('Contato · Consultoria Fictícia');
  });

  it('acha a tela do catálogo, também nas subpáginas, e as telas de edição', () => {
    expect(nomeDaTela('/treinador')).toBe('Início');
    expect(nomeDaTela('/treinador/alunos')).toBe('Alunos');
    expect(nomeDaTela('/treinador/alunos/um-id')).toBe('Alunos');
    expect(nomeDaTela('/treinador/atualizacoes/um-id')).toBe('Atualizações');
    expect(nomeDaTela('/treinador/treinos/um-id')).toBe('Plano de treino');
    expect(nomeDaTela('/treinador/planejamento/modelo/um-id')).toBe('Modelo');
    expect(nomeDaTela('/treinador/planejamento/questionario/um-id')).toBe('Questionário');
    expect(nomeDaTela('/treinador/planejamento')).toBe('Planejamento');
    expect(nomeDaTela('/treinador/perfil')).toBe('Perfil');
    expect(nomeDaTela('/treinador/meus-dados')).toBe('Meus dados');
    expect(nomeDaTela('/treinador/ajustes')).toBe('Aparência e preferências');
    expect(nomeDaTela('/treinador/minha-conta')).toBe('Assinatura e faturas');
    expect(nomeDaTela('/treinador/desconhecido')).toBeNull();
  });
});

describe('voltar e item aceso fora da barra inferior', () => {
  it('com a barra inferior, a tela aberta pelo Perfil, pelo Início, por Configurações ou pela Conta volta para lá', () => {
    expect(voltarAutomatico('/treinador/ajuda', true)).toBe('/treinador/perfil');
    expect(voltarAutomatico('/treinador/configuracoes', true)).toBe('/treinador/perfil');
    // Moram em Configurações (10/12).
    expect(voltarAutomatico('/treinador/equipe', true)).toBe('/treinador/configuracoes');
    expect(voltarAutomatico('/treinador/termos', true)).toBe('/treinador/configuracoes');
    expect(voltarAutomatico('/treinador/importacao', true)).toBe('/treinador/configuracoes');
    expect(voltarAutomatico('/treinador/atualizacoes', true)).toBe('/treinador');
    expect(voltarAutomatico('/aluno/ajuda', true)).toBe('/aluno/conta');
  });
  it('no PC não há seta; telas da barra e detalhes não ganham seta automática', () => {
    expect(voltarAutomatico('/treinador/equipe', false)).toBeUndefined();
    expect(voltarAutomatico('/treinador/alunos', true)).toBeUndefined();
    expect(voltarAutomatico('/treinador/atualizacoes/um-id', true)).toBeUndefined();
  });
  it('lista as telas que acendem cada origem', () => {
    expect(telasDaOrigem('/aluno/conta')).toEqual(['/aluno/ciclo', '/aluno/exames', '/aluno/mensagens', '/aluno/ajuda', '/aluno/avaliacao', '/aluno/termos']);
    expect(telasDaOrigem('/treinador')).toEqual(['/treinador/atualizacoes', '/treinador/mensagens', '/treinador/sem-registro', '/treinador/agenda', '/treinador/tarefas', '/treinador/foco', '/treinador/numeros']);
    expect(voltarAutomatico('/treinador/numeros', true)).toBe('/treinador');
    expect(voltarAutomatico('/treinador/agenda', true)).toBe('/treinador');
    expect(voltarAutomatico('/treinador/agenda', false)).toBeUndefined();
    expect(telasDaOrigem('/treinador/perfil')).toContain('/treinador/interessados');
    expect(telasDaOrigem('/treinador/perfil')).toContain('/treinador/financeiro');
    expect(voltarAutomatico('/treinador/financeiro', true)).toBe('/treinador/perfil');
    // Telas só de Configurações (27/11): a seta do celular volta à lista de Configurações; no PC não há seta.
    expect(voltarAutomatico('/treinador/configuracoes/contato', true)).toBe('/treinador/configuracoes');
    expect(voltarAutomatico('/treinador/configuracoes/padroes-do-acompanhamento', true)).toBe('/treinador/configuracoes');
    expect(voltarAutomatico('/treinador/configuracoes/editor-de-treino', true)).toBe('/treinador/configuracoes');
    expect(voltarAutomatico('/treinador/configuracoes/contato', false)).toBeUndefined();
    expect(voltarAutomatico('/treinador/configuracoes/marca', true)).toBeUndefined();
  });
});

describe('título da aba do navegador', () => {
  it('"Tela · Consultoria" logado e "Tela · Overtraining" sem consultoria', () => {
    expect(tituloDaPagina('/treinador/alunos/um-id', 'Saraiva Team')).toBe('Alunos · Saraiva Team');
    expect(tituloDaPagina('/aluno', 'Saraiva Team')).toBe('Início · Saraiva Team');
    expect(tituloDaPagina('/aluno/sessao/x/y', 'Saraiva Team')).toBe('Treino do dia · Saraiva Team');
    expect(tituloDaPagina('/aluno/cardio', 'Saraiva Team')).toBe('Cardio · Saraiva Team');
    expect(tituloDaPagina('/aluno/cardio/registrar', 'Saraiva Team')).toBe('Outro cardio · Saraiva Team');
    expect(tituloDaPagina('/aluno/cardio/imagem', 'Saraiva Team')).toBe('Imagem do cardio · Saraiva Team');
    expect(tituloDaPagina('/aluno/conquistas/imagem', 'Saraiva Team')).toBe('Imagem da conquista · Saraiva Team');
    expect(tituloDaPagina('/entrar', null)).toBe('Entrar · Overtraining');
    expect(tituloDaPagina('/aluno/entrar', null)).toBe('Entrar · Overtraining');
    expect(tituloDaPagina('/treinador/entrar', null)).toBe('Entrar · Overtraining');
    expect(tituloDaPagina('/convite-equipe', null)).toBe('Convite da equipe · Overtraining');
    expect(tituloDaPagina('/cadastro-confirmar', null)).toBe('Confirmar cadastro · Overtraining');
    expect(tituloDaPagina('/retirar-avaliacao', null)).toBe('Retirar avaliação ou fotos · Overtraining');
    expect(tituloDaPagina('/inscricao/abc', 'Saraiva Team')).toBe('Inscrição · Saraiva Team');
    expect(tituloDaPagina('/consultorias', null)).toBe('Consultorias · Overtraining');
    expect(tituloDaPagina('/loja/abc', null)).toBe('Loja · Overtraining');
  });
  it('páginas públicas de privacidade, termos e exclusão da conta têm título, mas não entram na busca de telas', () => {
    expect(tituloDaPagina('/privacidade', null)).toBe('Privacidade · Overtraining');
    expect(tituloDaPagina('/termos-de-uso', null)).toBe('Termos de uso · Overtraining');
    expect(tituloDaPagina('/excluir-conta', null)).toBe('Excluir conta · Overtraining');
    expect(TELAS.some((t) => ['/privacidade', '/termos-de-uso', '/excluir-conta'].includes(t.href))).toBe(false);
  });
  it('tela desconhecida fica só com o nome', () => {
    expect(tituloDaPagina('/qualquer', '  ')).toBe('Overtraining');
    expect(tituloDaPagina('/treinador/xyz', 'Saraiva Team')).toBe('Saraiva Team');
  });
});

describe('busca com a trava "Só os próprios alunos"', () => {
  it('Números, Auditoria e Importação somem da busca; sem a trava continuam', () => {
    const tudo = ['PAINEL_VER', 'AUDITORIA_LER', 'ALUNO_LER', 'ALUNO_ALTERAR', 'EQUIPE_LER'];
    const sem = ids(telasPermitidas(com(tudo), undefined, undefined, false, false, false, false));
    const comTrava = ids(telasPermitidas(com(tudo), undefined, undefined, false, false, false, true));
    for (const id of ['numeros', 'auditoria', 'importacao']) {
      expect(sem).toContain(id);
      expect(comTrava).not.toContain(id);
    }
    expect(comTrava).toContain('alunos');
  });
});

describe('elo na busca de telas e configurações', () => {
  it('"elo" só casa como palavra; os nomes antigos acham o elo', () => {
    expect(acharNaBusca('modelos pelo elogio', 'elo')).toBeNull();
    expect(acharNaBusca('o seu elo', 'patente')).toEqual({ inicio: 6, tamanho: 3 });
    expect(acharNaBusca('modelos', 'mode')).toEqual({ inicio: 0, tamanho: 4 });
    for (const termo of ['elo', 'patente', 'rank', 'nível']) {
      expect(buscarCartoes(termo, CARTOES_DE_CONFIGURACAO).map((c) => c.id)).toContain('gamificacao');
    }
    expect(buscarCartoes('elo', CARTOES_DE_CONFIGURACAO).map((c) => c.id)).toEqual(['gamificacao']);
  });
});
