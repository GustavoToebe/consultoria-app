import { conferirMobilidade, mobilidadeLida, mudarItemLido, nomesDosModelos, secoesConferidas } from './conferirMobilidade';
import { lerMobilidadeDeTexto } from './importarMobilidadeDeTexto';

jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const lida = () => mobilidadeLida(lerMobilidadeDeTexto('Página 1\nAquecimento\nGato-camelo – 2x10 cada lado\nPonte de glúteo\nMobilidade de quadril\n90/90 3x30s'));

describe('conferirMobilidade', () => {
  it('marca o que não veio no texto, sem inventar, e guarda o que não foi reconhecido', () => {
    const l = lida();
    const [aquecimento] = conferirMobilidade(l);
    expect(aquecimento.titulo).toBe('Aquecimento');
    expect(aquecimento.itens.map((i) => [i.nome, i.detalhe, i.duvidas])).toEqual([
      ['Gato-camelo', '2x10 cada lado', []],
      ['Ponte de glúteo', null, ['Sem prescrição']],
    ]);
    expect(l.ignoradas).toEqual(['Página 1']);
  });

  it('corrige o item, mantém o nome do texto e tira os ignorados e a seção que ficou vazia', () => {
    let l = lida();
    const [ponte] = l.secoes[0].itens.slice(1);
    l = mudarItemLido(l, ponte.uid, { nome: 'Ponte', prescricao: '2x12' });
    expect(conferirMobilidade(l)[0].itens[1]).toMatchObject({ nome: 'Ponte', termo: 'Ponte de glúteo', duvidas: [] });
    l = { ...l, ignorados: [l.secoes[1].itens[0].uid] };
    expect(secoesConferidas(l).map((s) => s.itens.map((i) => i.nome))).toEqual([['Gato-camelo', 'Ponte']]);
  });

  it('não corta a lista das linhas não reconhecidas: nada some sem aviso', () => {
    const linhas = Array.from({ length: 12 }, (_, i) => `Página ${i + 1}`);
    expect(lerMobilidadeDeTexto(linhas.join('\n')).ignoradas).toHaveLength(12);
  });
});

it('sugere os nomes dos modelos, sem repetir, com o primeiro vídeo do YouTube', () => {
  const modelo = (itens: object[]) => ({ conteudo: { secoes: [{ uid: 's', titulo: 'A', itens }] } });
  const nomes = nomesDosModelos([
    modelo([{ nome: 'Gato-camelo' }, { nome: 'Ponte', videoUrl: 'https://exemplo.invalid/video' }]),
    modelo([{ nome: 'Gato-camelo', videoUrl: 'https://youtu.be/exemploFict' }, { nome: ' ' }]),
  ]);
  expect([...nomes]).toEqual([['Gato-camelo', 'https://youtu.be/exemploFict'], ['Ponte', '']]);
});
