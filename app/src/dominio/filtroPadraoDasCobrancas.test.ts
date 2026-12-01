import { atalhoDasSituacoes } from './atalhosDeCobrancas';
import {
  mesesDoFiltro, enderecoDasCobrancas, filtroPadraoDasCobrancas, filtrosDaAbaDeCobrancas, temChaveDasCobrancas,
} from './filtroPadraoDasCobrancas';
import {
  chipsDasCobrancas, cobrancasParaApi, descricaoDasCobrancas, lerCobrancasDoEndereco, limpoDasCobrancas, SEM_FILTROS_DE_COBRANCAS,
  semOFiltroDeCobrancas, textoDasSituacoes,
} from './filtrosDoFinanceiro';

// Filtro padrão das cobranças (19/11; "A receber" no lugar de "Ativas" em 30/11).
const HOJE = '2026-11-19';
const ALUNO = '00000000-0000-4000-8000-000000000001';

describe('filtro padrão das cobranças', () => {
  it('não existe mais "Ativas": as três de antes viram a lista das situações', () => {
    expect(textoDasSituacoes(['CONTESTADA', 'A_VENCER', 'PAGA'])).toBe('A vencer, Pagas, Contestadas');
    expect(textoDasSituacoes(['A_VENCER', 'PAGA'])).toBe('A vencer, Pagas');
  });

  it('sem chave no endereço: A receber (A vencer + Vencidas) e o mês de vencimento de Brasília, que vai à API como vencimento do mês inteiro', () => {
    const f = filtrosDaAbaDeCobrancas({}, HOJE);
    expect(f).toEqual(filtroPadraoDasCobrancas(HOJE));
    expect(f.mesVencimento).toBe('2026-11');
    expect(cobrancasParaApi(f, HOJE)).toMatchObject({ situacoes: ['A_VENCER', 'VENCIDA'], de: '2026-11-01', ate: '2026-11-30' });
    expect(chipsDasCobrancas(f, HOJE).map((c) => c.texto)).toEqual(['Situação: A vencer, Vencidas', 'Mês de vencimento: 11/2026']);
    expect(descricaoDasCobrancas(f, HOJE, 2)).toBe('A vencer, Vencidas, mês de vencimento 11/2026: 2 cobranças, por vencimento. Toque na linha para abrir.');
    // Fevereiro de ano bissexto e virada do ano.
    expect(cobrancasParaApi(filtroPadraoDasCobrancas('2028-02-10'), '2028-02-10')).toMatchObject({ de: '2028-02-01', ate: '2028-02-29' });
  });

  it('quem chega com filtro próprio fica com ele (Início, ficha), mesmo com valor desconhecido', () => {
    expect(filtrosDaAbaDeCobrancas({ situacao: 'VENCIDA' }, HOJE)).toEqual({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['VENCIDA'] });
    expect(filtrosDaAbaDeCobrancas({ alunoId: ALUNO }, HOJE)).toEqual({ ...SEM_FILTROS_DE_COBRANCAS, alunoId: ALUNO });
    expect(filtrosDaAbaDeCobrancas({ situacao: 'QUALQUER' }, HOJE)).toEqual(SEM_FILTROS_DE_COBRANCAS);
    // Link antigo com "Em aberto" (ABERTA) abre no atalho A receber, sem o mês do padrão (a mesma lista na API).
    for (const antigo of ['ABERTA', 'aberta', 'ABERTA,VENCIDA', 'VENCIDA,ABERTA']) {
      const f = filtrosDaAbaDeCobrancas({ situacao: antigo }, HOJE);
      expect({ ...f, situacoes: [...f.situacoes].sort() }).toEqual({ ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['A_VENCER', 'VENCIDA'] });
      expect(atalhoDasSituacoes(f.situacoes)).toBe('A_RECEBER');
    }
    expect(temChaveDasCobrancas({ vencimento: 'PROXIMOS_7_DIAS' })).toBe(true);
    expect(temChaveDasCobrancas({})).toBe(false);
  });

  it('tirar todos grava filtro=nenhum, e o recarregar continua sem filtro', () => {
    const tudoFora = limpoDasCobrancas(filtroPadraoDasCobrancas(HOJE));
    expect(enderecoDasCobrancas(tudoFora)).toEqual({ filtro: 'nenhum' });
    expect(filtrosDaAbaDeCobrancas(enderecoDasCobrancas(tudoFora), HOJE)).toEqual(SEM_FILTROS_DE_COBRANCAS);
    // Tirar só um mantém o outro no endereço, e a marca não vai junto.
    const semMes = semOFiltroDeCobrancas(filtroPadraoDasCobrancas(HOJE), 'mesVencimento');
    expect(enderecoDasCobrancas(semMes)).toEqual({ situacao: 'A_VENCER,VENCIDA' });
    expect(filtrosDaAbaDeCobrancas(enderecoDasCobrancas(semMes), HOJE)).toEqual(semMes);
    const semSituacao = semOFiltroDeCobrancas(filtroPadraoDasCobrancas(HOJE), 'situacao');
    expect(enderecoDasCobrancas(semSituacao)).toEqual({ mesVencimento: '2026-11' });
  });

  it('mês de vencimento no endereço: só mês válido, e o vencimento do endereço vale mais', () => {
    expect(lerCobrancasDoEndereco({ mesVencimento: '2026-10' }).mesVencimento).toBe('2026-10');
    for (const ruim of ['2026-13', '2026-1', '10/2026', '']) expect(lerCobrancasDoEndereco({ mesVencimento: ruim }).mesVencimento).toBeNull();
    expect(lerCobrancasDoEndereco({ mesVencimento: '2026-10', vencimento: 'PROXIMOS_7_DIAS' }).mesVencimento).toBeNull();
    expect(lerCobrancasDoEndereco({ mesVencimento: '2026-10', de: '2026-10-05' }).mesVencimento).toBeNull();
  });

  it('os meses do painel: o mês seguinte, o atual e 11 anteriores, em MM/AAAA; a escolhida de fora entra no fim', () => {
    const meses = mesesDoFiltro('2026-01-15');
    expect(meses).toHaveLength(13);
    expect(meses.slice(0, 3)).toEqual([
      { valor: '2026-02', rotulo: '02/2026' }, { valor: '2026-01', rotulo: '01/2026' }, { valor: '2025-12', rotulo: '12/2025' },
    ]);
    expect(meses.at(-1)?.valor).toBe('2025-02');
    expect(mesesDoFiltro('2026-01-15', '2024-05').at(-1)).toEqual({ valor: '2024-05', rotulo: '05/2024' });
    expect(mesesDoFiltro('2026-01-15', '2026-01')).toHaveLength(13);
  });
});

describe('situação renegociada', () => {
  it('a renegociada vai à API e ao endereço como as outras', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['RENEGOCIADA' as const] };
    expect(cobrancasParaApi(f, HOJE).situacoes).toEqual(['RENEGOCIADA']);
    expect(lerCobrancasDoEndereco({ situacao: 'RENEGOCIADA,PAGA' }).situacoes).toEqual(['RENEGOCIADA', 'PAGA']);
  });
});
