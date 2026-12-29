/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { filtrosVisiveis, permissoesDosFiltros, SEM_FILTROS, type FiltrosDeAlunos } from '../dominio/filtrosDeAlunos';
import { SeletoresDosFiltrosDeAlunos } from './SeletoresDosFiltrosDeAlunos';

/**
 * Painel "Filtros de alunos" (`docs/planos/filtros-de-alunos-painel.md`): quais seções aparecem e abrem, a contagem no nome
 * do botão da seção, as duas linhas da Atualização gravando no mesmo filtro e os chips do rascunho. As peças de desenho são
 * dublês que guardam o que recebem; a seção recolhível é a de verdade.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').CLARO, fatorTexto: 1 }) }));

type Recebido = Record<string, unknown> & { rotulo: string };
const recebidos: Record<string, Recebido> = {};
const guardar = (p: Recebido) => { recebidos[p.rotulo] = p; return null; };
jest.mock('../ui/ChipsDeFiltro', () => ({ ChipsMultiplos: (p: Recebido) => guardar(p), ChipsDeUmaOpcao: (p: Recebido) => guardar(p) }));
jest.mock('./filtrosDeAlunos/SegmentoDoFiltro', () => ({ SegmentoDoFiltro: (p: Recebido) => guardar(p) }));
jest.mock('../ui/SelecaoMultiplaSuspensa', () => ({ SelecaoMultiplaSuspensa: (p: Recebido) => guardar(p) }));
// O seletor busca as opções na API (conferido no e2e): aqui guarda o que recebe.
jest.mock('../api/rotas', () => ({ profissoesDosAlunos: jest.fn() }));
jest.mock('./SeletorDeProfissao', () => ({ SeletorDeProfissao: (p: Record<string, unknown>) => guardar({ ...p, rotulo: 'Profissão' }) }));
const rascunho: { chips: { chave: string; texto: string }[]; aoTirar?: (c: string) => void; aoLimpar?: () => void } = { chips: [] };
jest.mock('./filtrosDeAlunos/ChipsDoRascunho', () => ({
  ChipsDoRascunho: (p: typeof rascunho) => { Object.assign(rascunho, p); return null; },
}));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const comTudo = filtrosVisiveis(permissoesDosFiltros(() => true, true));
const f = (extra: Partial<FiltrosDeAlunos>): FiltrosDeAlunos => ({ ...SEM_FILTROS, ...extra });

function montar(filtros: FiltrosDeAlunos, visiveis = comTudo) {
  for (const k of Object.keys(recebidos)) delete recebidos[k];
  const mudancas: FiltrosDeAlunos[] = [];
  let r!: ReactTestRenderer;
  act(() => {
    r = create(<SeletoresDosFiltrosDeAlunos visiveis={visiveis} filtros={filtros} aoMudar={(n) => mudancas.push(n)} responsaveis={[]} usuarioId={null} tags={null} />);
  });
  const secoes = () => r.root.findAll((n) => n.props.accessibilityRole === 'button' && n.props['aria-expanded'] !== undefined && typeof n.type !== 'string')
    .map((b) => ({ nome: b.props.accessibilityLabel as string, aberta: b.props['aria-expanded'] as boolean, tocar: () => { act(() => { b.props.onPress(); }); } }));
  return { r, mudancas, secoes };
}

describe('SeletoresDosFiltrosDeAlunos', () => {
  it('ao abrir: Aluno aberta; as outras fechadas sem filtro ligado e abertas com filtro, com a contagem no nome', () => {
    const { secoes } = montar(f({ acesso: ['SEM', 'COM'], emAtraso: true }));
    expect(secoes().map((s) => [s.nome, s.aberta])).toEqual([
      ['Aluno, 1 filtro ligado', true], ['Acompanhamento', false], ['Plano e pasta', false], ['Financeiro, 1 filtro ligado', true],
    ]);
    // Fechada, o conteúdo nem é montado; abrir mostra o filtro.
    expect(recebidos['Último registro']).toBeUndefined();
    secoes()[1].tocar();
    expect(recebidos['Último registro']).toBeDefined();
  });

  it('profissão: as opções seguem a situação e "Meus alunos" do rascunho e a escolha volta no rascunho', () => {
    const { mudancas } = montar(f({ situacao: 'INATIVO', responsaveis: ['meus'], profissoes: ['Dentista'] }));
    expect(recebidos['Profissão']).toMatchObject({ chave: 'alunos|INATIVO|true', marcadas: ['Dentista'] });
    act(() => { (recebidos['Profissão'].aoMudar as (p: string[]) => void)(['Dentista', 'NAO_INFORMADA']); });
    expect(mudancas.at(-1)?.profissoes).toEqual(['Dentista', 'NAO_INFORMADA']);
  });

  it('seção sem filtro permitido não aparece; a ordem nunca é seção', () => {
    const { secoes } = montar(SEM_FILTROS, filtrosVisiveis(permissoesDosFiltros(() => false)));
    expect(secoes().map((s) => s.nome)).toEqual(['Aluno']);
    expect(recebidos['Ordem']).toBeUndefined();
  });

  it('Estado e Prazo gravam no mesmo filtro, preservando a outra linha, na ordem de FASES', () => {
    const { mudancas } = montar(f({ atualizacao: ['REVISADA', 'NENHUMA'] }));
    expect(recebidos['Estado'].marcados).toEqual(['REVISADA']);
    expect(recebidos['Prazo'].marcados).toEqual(['NENHUMA']);
    act(() => (recebidos['Prazo'].aoMudar as (m: string[]) => void)(['AVISO', 'NENHUMA']));
    expect(mudancas.at(-1)?.atualizacao).toEqual(['AVISO', 'NENHUMA', 'REVISADA']);
    act(() => (recebidos['Estado'].aoMudar as (m: string[]) => void)(['ENVIADA']));
    expect(mudancas.at(-1)?.atualizacao).toEqual(['ENVIADA', 'NENHUMA']);
  });

  it('segmentos e chips de uma escolha voltam ao "nada filtrado" pelo valor certo', () => {
    const { mudancas } = montar(f({ plano: 'COM', registro: 'NUNCA' }));
    expect(recebidos['Plano em uso'].valor).toBe('COM');
    act(() => (recebidos['Plano em uso'].aoMudar as (v: string) => void)('TODOS'));
    expect(mudancas.at(-1)?.plano).toBeNull();
    act(() => (recebidos['Último registro'].aoMudar as (v: string) => void)('TODOS'));
    expect(mudancas.at(-1)?.registro).toBeNull();
    act(() => (recebidos['Pasta'].aoMudar as (m: string[]) => void)(['A_RENOVAR']));
    expect(mudancas.at(-1)?.pastaARenovar).toBe(true);
  });

  it('chips do rascunho: o ✕ tira só aquele valor e "Limpar tudo" mantém a ordem', () => {
    const { mudancas } = montar(f({ acesso: ['SEM', 'COM'], ordem: 'ATRASO' }));
    expect(rascunho.chips.map((c) => c.texto)).toEqual(['Sem acesso', 'Com acesso']);
    act(() => rascunho.aoTirar?.('acesso:SEM'));
    expect(mudancas.at(-1)?.acesso).toEqual(['COM']);
    act(() => rascunho.aoLimpar?.());
    expect(mudancas.at(-1)).toEqual(f({ ordem: 'ATRASO' }));
  });
});
