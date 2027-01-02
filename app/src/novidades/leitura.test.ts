import { AREAS_DAS_NOVIDADES, dataValida, lerFrontmatter, lerNovidade, lerTodas, moduloGerado, segundosDoTempo } from './leitura';

const arquivo = (frontmatter: string, corpo = '') => `---\n${frontmatter}\n---\n${corpo}`;
const BASE = [
  'id: nov-teste-base',
  'data: 2026-12-08',
  'titulo: "Agenda nova"',
  'tipo: novidade',
  'area: Agenda',
  'status: publicado',
  'resumo: "Resumo fictício."',
].join('\n');

describe('lerFrontmatter', () => {
  it('lê o subconjunto do modelo: aspas, comentário no fim, listas e mapas na linha e lista em bloco', () => {
    const campos = lerFrontmatter([
      'titulo: "Nome: com dois pontos # e cerquilha"   # comentário',
      "area: 'Treino'",
      'video: https://exemplo.test/v#parte',
      'para: [FINANCEIRO_LER, ALUNO_LER]',
      'prs: [12, 13]',
      'destaque: true',
      'capitulos:',
      '  - { tempo: "0:00", titulo: "Começo, com vírgula" }',
      '  - { tempo: "1:05", titulo: Meio }',
    ].join('\n'));
    expect(campos).toEqual({
      titulo: 'Nome: com dois pontos # e cerquilha',
      area: 'Treino',
      video: 'https://exemplo.test/v#parte',
      para: ['FINANCEIRO_LER', 'ALUNO_LER'],
      prs: [12, 13],
      destaque: true,
      capitulos: [{ tempo: '0:00', titulo: 'Começo, com vírgula' }, { tempo: '1:05', titulo: 'Meio' }],
    });
  });

  it('desfaz o escape de aspas do YAML: \\" vira ", \\\\ vira \\ e \'\' vira \' (sem barra na tela)', () => {
    const campos = lerFrontmatter([
      'resumo: "medida caseira (\\"4 colheres de sopa (100 g)\\"), com: dois pontos # e vírgula, ok"   # comentário',
      'titulo: "Barra \\\\ e aspa \\" juntas"',
      "area: 'Aspa simples ''dobrada'''",
      'capitulos:',
      '  - { tempo: "0:00", titulo: "Diz \\"oi\\", e segue" }',
    ].join('\n'));
    expect(campos).toEqual({
      resumo: 'medida caseira ("4 colheres de sopa (100 g)"), com: dois pontos # e vírgula, ok',
      titulo: 'Barra \\ e aspa " juntas',
      area: "Aspa simples 'dobrada'",
      capitulos: [{ tempo: '0:00', titulo: 'Diz "oi", e segue' }],
    });
  });

  it('recusa chave repetida e item de lista sem chave', () => {
    expect(() => lerFrontmatter('id: a\nid: b')).toThrow('chave repetida');
    expect(() => lerFrontmatter('  - solto')).toThrow('item de lista sem chave');
  });
});

describe('datas e tempos', () => {
  it('só aceita data que existe', () => {
    expect(dataValida('2026-02-30')).toBe(false);
    expect(dataValida('2028-02-29')).toBe(true);
    expect(dataValida('2026-13-01')).toBe(false);
    expect(dataValida('26-12-01')).toBe(false);
  });

  it('converte o tempo do capítulo em segundos', () => {
    expect(segundosDoTempo('0:00')).toBe(0);
    expect(segundosDoTempo('1:05')).toBe(65);
    expect(segundosDoTempo('1:02:03')).toBe(3723);
    expect(segundosDoTempo('1:75')).toBeNull();
    expect(segundosDoTempo('abc')).toBeNull();
  });
});

describe('lerNovidade', () => {
  it('arquivo válido, com BOM e CRLF, vira a novidade com os padrões', () => {
    const conteudo = `﻿${arquivo(BASE, 'Corpo **forte**.')}`.replace(/\n/g, '\r\n');
    const { novidade, problemas } = lerNovidade('2026-12-08-agenda.md', conteudo);
    expect(problemas).toEqual([]);
    expect(novidade).toMatchObject({ id: 'nov-teste-base', destaque: false, para: [], prs: [], link: null, video: null, capitulos: [], corpo: 'Corpo **forte**.' });
  });

  it('`publico` vale treinador sem a chave, aceita os três e recusa outro valor', () => {
    const ler = (linha: string) => lerNovidade('2026-12-08-agenda.md', arquivo(`${BASE}${linha}`));
    expect(ler('').novidade?.publico).toBe('treinador');
    for (const publico of ['treinador', 'aluno', 'interno']) expect(ler(`\npublico: ${publico}`).novidade?.publico).toBe(publico);
    expect(ler('\npublico: todos').problemas.some((p) => p.includes('publico:'))).toBe(true);
  });

  it('a nova (de 02/01/2027 em diante) diz para quem é; as já publicadas ficam como estão', () => {
    const ler = (data: string, linha = '') => lerNovidade(`${data}-agenda.md`, arquivo(`${BASE.replace('2026-12-08', data)}${linha}`));
    expect(ler('2027-01-01').novidade?.publico).toBe('treinador');
    expect(ler('2027-01-02').problemas.some((p) => p.includes('publico:'))).toBe(true);
    for (const publico of ['treinador', 'aluno', 'interno']) expect(ler('2027-01-02', `\npublico: ${publico}`).problemas).toEqual([]);
  });

  it('a interna não vai para o módulo do app', () => {
    const { novidade } = lerNovidade('2026-12-08-agenda.md', arquivo(`${BASE}\npublico: interno`));
    expect(moduloGerado([novidade!])).not.toContain('nov-teste-base');
  });

  it('a seta, que a fonte não tem, vira ">" no título, no resumo e no corpo', () => {
    const { novidade } = lerNovidade('2026-12-08-agenda.md', arquivo(BASE.replace('Resumo fictício.', 'Ajustes → Agenda.').replace('Agenda nova', 'Ajustes → Agenda'), 'Abra **Ajustes → Agenda**.'));
    expect([novidade?.titulo, novidade?.resumo, novidade?.corpo]).toEqual(['Ajustes > Agenda', 'Ajustes > Agenda.', 'Abra **Ajustes > Agenda**.']);
  });

  it('aponta cada problema sem lançar erro', () => {
    const { novidade, problemas } = lerNovidade('2026-12-09-agenda.md', arquivo([
      'id: Nov_Errado', 'data: 2026-12-08', 'titulo: ""', 'tipo: novo', 'area: Agenda', 'status: pronto', 'resumo: ""',
      'para: [financeiro]', 'link: https://fora.test', 'video: http://inseguro.test', 'extra: 1',
    ].join('\n'), '<b>html</b> [x](javascript:alert)'));
    expect(novidade).toBeNull();
    expect(problemas.join('\n')).toEqual(expect.stringContaining('chave desconhecida: extra'));
    for (const trecho of ['id:', 'difere da data do nome', 'titulo:', 'tipo:', 'status:', 'resumo:', 'para:', 'link:', 'video:', 'sem HTML', 'javascript:alert']) {
      expect(problemas.some((p) => p.includes(trecho))).toBe(true);
    }
  });

  it('texto com \\" escapado de sobra (aspas simples, corpo) é problema: ele apareceria com a barra na tela', () => {
    const certo = lerNovidade('2026-12-08-a.md', arquivo(BASE.replace('"Resumo fictício."', '"Diz \\"oi\\"."'), 'Corpo.'));
    expect(certo.problemas).toEqual([]);
    expect(certo.novidade?.resumo).toBe('Diz "oi".');
    const errado = lerNovidade('2026-12-08-a.md', arquivo(BASE.replace('"Agenda nova"', "'Agenda \\\"nova\\\"'"), 'Corpo com \\"aspas\\".'));
    expect(errado.novidade).toBeNull();
    expect(errado.problemas.some((p) => p.startsWith('titulo:') && p.includes('escapado'))).toBe(true);
    expect(errado.problemas.some((p) => p.startsWith('corpo:') && p.includes('escapado'))).toBe(true);
  });

  it('capítulo pede vídeo, tempo válido e ordem crescente', () => {
    const sem = lerNovidade('2026-12-08-a.md', arquivo(`${BASE}\ncapitulos:\n  - { tempo: "0:10", titulo: A }`));
    expect(sem.problemas).toContain('capitulos: só com video');
    const fora = lerNovidade('2026-12-08-a.md', arquivo(`${BASE}\nvideo: https://youtu.be/abc\ncapitulos:\n  - { tempo: "1:00", titulo: A }\n  - { tempo: "0:30", titulo: B }`));
    expect(fora.problemas.some((p) => p.includes('maior que o do capítulo anterior'))).toBe(true);
    const ok = lerNovidade('2026-12-08-a.md', arquivo(`${BASE}\nvideo: https://youtu.be/abc\ncapitulos:\n  - { tempo: "0:00", titulo: A }\n  - { tempo: "1:05", titulo: B }`));
    expect(ok.novidade?.capitulos).toEqual([{ tempo: '0:00', segundos: 0, titulo: 'A' }, { tempo: '1:05', segundos: 65, titulo: 'B' }]);
  });

  it('nome fora do formato e falta de frontmatter são problemas', () => {
    expect(lerNovidade('agenda.md', arquivo(BASE)).problemas[0]).toContain('nome do arquivo');
    expect(lerNovidade('2026-12-08-a.md', 'sem frontmatter').problemas.at(-1)).toContain('frontmatter');
  });
});

describe('lerTodas', () => {
  it('ordena do mais novo para o mais antigo e invalida os dois arquivos de id repetido', () => {
    const outra = BASE.replace('nov-teste-base', 'nov-teste-outra').replace('2026-12-08', '2026-11-01');
    const { novidades, problemas } = lerTodas([
      { nome: '2026-11-01-outra.md', conteudo: arquivo(outra) },
      { nome: '2026-12-08-a.md', conteudo: arquivo(BASE) },
      { nome: '2026-12-08-b.md', conteudo: arquivo(BASE) },
      { nome: '2026-12-08-c.md', conteudo: arquivo(BASE.replace('nov-teste-base', 'nov-teste-c')) },
    ]);
    expect(novidades.map((n) => n.id)).toEqual(['nov-teste-c', 'nov-teste-outra']);
    expect(problemas.filter((p) => p.mensagem.startsWith('id repetido')).map((p) => p.arquivo)).toEqual(['2026-12-08-a.md', '2026-12-08-b.md']);
  });
});

describe('área da novidade', () => {
  it('só vale uma da lista fixa: "Treinos", "Treino " e sem acento quebram, a forma certa passa', () => {
    const com = (area: string) => lerNovidade('2026-12-08-a.md', arquivo(BASE.replace('area: Agenda', `area: ${area}`), 'Corpo.'));
    expect(com('Treino').problemas).toEqual([]);
    for (const errada of ['Treinos', 'Configuracoes', 'Dietas', 'treino']) {
      expect(com(errada).problemas.some((p) => p.startsWith('area:') && p.includes(errada))).toBe(true);
    }
  });

  it('a lista não repete nem varia singular/plural ou acento', () => {
    const normal = (a: string) => a.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/s$/, '');
    expect(new Set(AREAS_DAS_NOVIDADES.map(normal)).size).toBe(AREAS_DAS_NOVIDADES.length);
  });
});

