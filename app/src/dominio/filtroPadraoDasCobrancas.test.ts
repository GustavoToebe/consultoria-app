import { atalhoDasSituacoes, comOAtalho } from './atalhosDeCobrancas';
import {
  enderecoDasCobrancas, escolhaDoVencimento, filtroPadraoDasCobrancas, filtrosDaAbaDeCobrancas, temChaveDasCobrancas,
} from './filtroPadraoDasCobrancas';
import {
  chipsDasCobrancas, cobrancasParaApi, comOVencimento, descricaoDasCobrancas, lerCobrancasDoEndereco, limpoDasCobrancas, SEM_FILTROS_DE_COBRANCAS,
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
    expect(chipsDasCobrancas(f)).toEqual([]);
    expect(descricaoDasCobrancas(f, HOJE, 2)).toBe('A vencer, Vencidas, mês de vencimento 11/2026: 2 cobranças, do vencimento mais antigo ao mais novo. Toque na linha para abrir.');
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

  it('"Todas" em todos os meses grava filtro=nenhum, e o recarregar continua sem filtro', () => {
    // "Limpar filtros" não mexe no padrão: o mês e o segmento são do topo.
    expect(limpoDasCobrancas(filtroPadraoDasCobrancas(HOJE))).toEqual(filtroPadraoDasCobrancas(HOJE));
    const tudoFora = comOVencimento(comOAtalho(filtroPadraoDasCobrancas(HOJE), 'TODAS'), null);
    expect(enderecoDasCobrancas(tudoFora)).toEqual({ filtro: 'nenhum' });
    expect(filtrosDaAbaDeCobrancas(enderecoDasCobrancas(tudoFora), HOJE)).toEqual(SEM_FILTROS_DE_COBRANCAS);
    // Tirar só um mantém o outro no endereço, e a marca não vai junto.
    const semMes = comOVencimento(filtroPadraoDasCobrancas(HOJE), null);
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

  it('o vencimento em vigor vira a escolha do seletor de mês, e volta dela', () => {
    const f = filtroPadraoDasCobrancas(HOJE);
    for (const escolha of [{ mes: '2027-01' }, { proximos7Dias: true as const }, { periodo: { de: '2026-11-01', ate: '2026-11-15' } }, null])
      expect(escolhaDoVencimento(comOVencimento(f, escolha))).toEqual(escolha);
  });
});

describe('situação renegociada', () => {
  it('a renegociada vai à API e ao endereço como as outras', () => {
    const f = { ...SEM_FILTROS_DE_COBRANCAS, situacoes: ['RENEGOCIADA' as const] };
    expect(cobrancasParaApi(f, HOJE).situacoes).toEqual(['RENEGOCIADA']);
    expect(lerCobrancasDoEndereco({ situacao: 'RENEGOCIADA,PAGA' }).situacoes).toEqual(['RENEGOCIADA', 'PAGA']);
  });
});
