import { arranjoDaBarra, dataSemAnoCorrente, infoDoPlano, motivoSemPublicar, periodoDoPlano, quandoPublicado, seloDoEditor, visibilidadeDoPlano } from './barraDoEditor';

const AGORA = new Date(2026, 9, 19, 20, 0);

describe('seloDoEditor', () => {
  it('o que acontece agora vem antes da publicação', () => {
    expect(seloDoEditor('pendente', null, { versao: 3, alterado: false })).toEqual({ texto: 'Alterações não salvas', tipo: 'neutro', naoSalvo: true });
    expect(seloDoEditor('salvando', null, null).texto).toBe('Salvando…');
    expect(seloDoEditor('erro', null, null).tipo).toBe('perigo');
    expect(seloDoEditor('conflito', null, null).texto).toBe('Alterado em outra aba');
    expect(seloDoEditor('dataInvalida', null, null).tipo).toBe('perigo');
  });

  it('modelo não tem publicação: só salvo', () => {
    expect(seloDoEditor('salvo', null, null)).toEqual({ texto: 'Salvo', tipo: 'sucesso' });
    expect(seloDoEditor('salvo', new Date(2026, 9, 19, 9, 5), null).texto).toBe('Salvo às 09:05');
  });

  it('plano salvo diz a relação com o que o aluno vê', () => {
    // Salvo e sem erro é neutro, como "Alterações não salvas" (que só ganha o marcador de edição).
    expect(seloDoEditor('salvo', null, { versao: 0, alterado: false })).toEqual({ texto: 'Ainda não publicado', tipo: 'neutro' });
    expect(seloDoEditor('salvo', null, { versao: 2, alterado: true })).toEqual({ texto: 'Alterações não publicadas', tipo: 'neutro' });
    expect(seloDoEditor('salvo', null, { versao: 2, alterado: false })).toEqual({ texto: 'Publicado v2', tipo: 'sucesso' });
  });

  it('salvo nesta tela e ainda não publicado mostra a hora', () => {
    expect(seloDoEditor('salvo', new Date(2026, 9, 19, 14, 30), { versao: 1, alterado: true }).texto).toBe('Salvo às 14:30');
    // Publicou depois de salvar: vale a publicação.
    expect(seloDoEditor('salvo', new Date(2026, 9, 19, 14, 30), { versao: 2, alterado: false }).texto).toBe('Publicado v2');
  });
});

describe('motivoSemPublicar', () => {
  const publicado = { versao: 2, alterado: false, ativo: true };

  it('publicado, ativo e sem alteração: desabilitado com o motivo', () => {
    expect(motivoSemPublicar('salvo', publicado)).toBe('Nada novo para publicar: o aluno já vê a v2.');
  });

  it('alteração (salva ou por salvar), nunca publicado ou plano inativo: habilitado', () => {
    expect(motivoSemPublicar('salvo', { ...publicado, alterado: true })).toBeUndefined();
    expect(motivoSemPublicar('pendente', publicado)).toBeUndefined();
    expect(motivoSemPublicar('erro', publicado)).toBeUndefined();
    expect(motivoSemPublicar('salvo', { ...publicado, versao: 0 })).toBeUndefined();
    expect(motivoSemPublicar('salvo', { ...publicado, ativo: false })).toBeUndefined();
  });
});

describe('infoDoPlano', () => {
  it('omite o ano corrente', () => {
    expect(dataSemAnoCorrente('19/10/2026', AGORA)).toBe('19/10');
    expect(dataSemAnoCorrente('19/10/2027', AGORA)).toBe('19/10/2027');
    expect(dataSemAnoCorrente('', AGORA)).toBe('');
  });

  it('período e publicação numa linha', () => {
    const publicado = new Date(2026, 9, 19, 18, 32).toISOString();
    expect(quandoPublicado(publicado, AGORA)).toBe('19/10 às 18:32');
    expect(infoDoPlano({ inicio: '19/10/2026', fim: '03/11/2026', daPasta: true, publicadoEm: publicado }, AGORA))
      .toBe('19/10 a 03/11 (da pasta) · publicado em 19/10 às 18:32');
    expect(infoDoPlano({ inicio: '', fim: '', daPasta: false, publicadoEm: null }, AGORA)).toBe('O aluno ainda não vê');
    expect(infoDoPlano({ inicio: '01/11/2026', fim: '', daPasta: false, publicadoEm: null }, AGORA)).toBe('01/11 a — · o aluno ainda não vê');
  });
});

describe('periodoDoPlano e visibilidadeDoPlano (faixa do editor de treino)', () => {
  it('o período sozinho, com a pasta depois do ponto', () => {
    expect(periodoDoPlano({ inicio: '08/12/2026', fim: '22/12/2026', daPasta: true }, AGORA)).toBe('08/12 a 22/12 · da pasta');
    expect(periodoDoPlano({ inicio: '01/11/2026', fim: '', daPasta: false }, AGORA)).toBe('01/11 a —');
    expect(periodoDoPlano({ inicio: '', fim: '', daPasta: true }, AGORA)).toBe('');
  });

  it('o que o aluno vê: nunca publicado, agendado, alterado e publicado', () => {
    const publicadoEm = new Date(2026, 9, 19, 18, 32).toISOString();
    const base = { versao: 3, alterado: false, publicadoEm, agendado: null };
    expect(visibilidadeDoPlano({ ...base, versao: 0, publicadoEm: null }, AGORA)).toEqual({ texto: 'O aluno ainda não vê', tipo: 'neutro' });
    expect(visibilidadeDoPlano({ ...base, alterado: true, agendado: 'Agendado para 30/11' }, AGORA)).toEqual({ texto: 'Publicado v3 · agendado para 30/11', tipo: 'neutro' });
    expect(visibilidadeDoPlano({ ...base, alterado: true }, AGORA)).toEqual({ texto: 'Alterações não publicadas', tipo: 'neutro' });
    expect(visibilidadeDoPlano(base, AGORA)).toEqual({ texto: 'Publicado v3 em 19/10 às 18:32', tipo: 'sucesso' });
    expect(visibilidadeDoPlano({ ...base, publicadoEm: null }, AGORA).texto).toBe('Publicado v3');
  });
});

describe('arranjoDaBarra', () => {
  it('Conferir vira ícones e depois "Mais ações"; só na janela estreita a barra tem duas linhas', () => {
    expect([3100, 1648, 1326, 1008, 904, 648].map((l) => arranjoDaBarra(l, 1))).toEqual(['rotulos', 'rotulos', 'icones', 'icones', 'mais', 'duasLinhas']);
  });
  it('o texto grande muda de arranjo antes', () => {
    expect(arranjoDaBarra(1108, 1.15)).toBe('mais');
    // Texto menor não promete caber mais.
    expect(arranjoDaBarra(1500, 0.9)).toBe('icones');
  });
});
