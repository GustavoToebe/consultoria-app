import type { SessaoDetalhe } from '../servicos/importacaoAssistida';
import { dietaDoArquivo, ehRecusaDaLeitura, RecusaDaLeitura, treinoDoArquivo } from './arquivoNoEditor';

jest.mock('./uid', () => {
  let n = 0;
  return { ...jest.requireActual('./uid'), novoUid: () => `novo-${++n}` };
});

const refeicao = { uid: 'r1', nome: 'Café', horario: null, opcoes: [{ uid: 'o1', nome: 'Opção 1', itens: [{ uid: 'i1', nome: 'Ovo', quantidade: 2, unidade: 'un', manual: true }] }] };
const dieta = { refeicoes: [refeicao], variacoes: [] };
const treino = (nomeDoExercicio: string) => ({ sessoes: [{ uid: 's1', nome: 'A', exercicios: [{ uid: 'e1', nome: nomeDoExercicio, series: [] }] }] });
const grupo = (extra: Record<string, unknown>) => ({ id: 'g', estado: 'PRONTO', avisos: ['Texto cortado.'], ...extra });
const sessao = (grupos: unknown[], arquivos: unknown[] = [{ id: 'a', erroCodigo: null }]) => ({ id: 's', estado: 'REVISANDO', grupos, arquivos }) as unknown as SessaoDetalhe;

describe('dietaDoArquivo', () => {
  it('traz a dieta do único grupo que tem refeição, com os avisos da leitura', () => {
    const r = dietaDoArquivo(sessao([grupo({ dieta }), grupo({ dieta: { refeicoes: [], variacoes: [] } })]));
    expect(r).toMatchObject({ ok: true, avisos: ['Texto cortado.'] });
  });
  it('recusa arquivo com mais de uma pessoa em vez de escolher uma', () => {
    const r = dietaDoArquivo(sessao([grupo({ dieta }), grupo({ id: 'g2', dieta })]));
    expect(r).toMatchObject({ ok: false, motivo: 'VARIAS_PESSOAS', mensagem: expect.stringContaining('Use a importação assistida') });
  });
  it('diz que o arquivo não foi lido quando ele deu erro, antes de dizer que não há dieta', () => {
    const r = dietaDoArquivo(sessao([], [{ id: 'a', erroCodigo: 'PDF_PROTEGIDO_POR_SENHA' }]));
    expect(r).toMatchObject({ ok: false, motivo: 'ARQUIVO_NAO_LIDO' });
    expect(r.ok ? '' : r.mensagem).toContain('senha');
  });
  it('sem dieta nenhuma, diz que não achou', () => {
    expect(dietaDoArquivo(sessao([grupo({ treino: treino('Supino') })]))).toMatchObject({ ok: false, motivo: 'SEM_CONTEUDO' });
  });
  it('ignora grupo que o servidor marcou como ignorado', () => {
    expect(dietaDoArquivo(sessao([grupo({ dieta, estado: 'IGNORADO' })]))).toMatchObject({ ok: false, motivo: 'SEM_CONTEUDO' });
  });
});

describe('treinoDoArquivo', () => {
  it('devolve as divisões com uids novos (o rascunho nunca reaproveita o uid do arquivo lido)', () => {
    const r = treinoDoArquivo(sessao([grupo({ treino: treino('Supino') })]));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.conteudo).toHaveLength(1);
    expect(r.conteudo[0].uid).not.toBe('s1');
    expect(r.conteudo[0].exercicios[0].uid).not.toBe('e1');
    expect(r.conteudo[0].exercicios[0].nome).toBe('Supino');
  });
  it('treino sem exercício não conta como achado', () => {
    const vazio = { sessoes: [{ uid: 's1', nome: 'A', exercicios: [] }] };
    expect(treinoDoArquivo(sessao([grupo({ treino: vazio })]))).toMatchObject({ ok: false, motivo: 'SEM_CONTEUDO' });
  });
  it('recusa mais de uma pessoa', () => {
    expect(treinoDoArquivo(sessao([grupo({ treino: treino('A') }), grupo({ id: 'g2', treino: treino('B') })]))).toMatchObject({ ok: false, motivo: 'VARIAS_PESSOAS', mensagem: expect.stringContaining('Use a importação assistida') });
  });
});

describe('ehRecusaDaLeitura', () => {
  it('só reconhece a recusa com texto próprio, não um Error comum', () => {
    expect(ehRecusaDaLeitura(new RecusaDaLeitura('Use a importação assistida.'))).toBe(true);
    expect(ehRecusaDaLeitura(new Error('x'))).toBe(false);
    expect(ehRecusaDaLeitura(null)).toBe(false);
  });
});
