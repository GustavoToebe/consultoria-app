/* eslint-disable @typescript-eslint/no-require-imports */
import type { ExercicioPlano, Serie } from '../../api/tipos';
import { exercicio, rir, serie } from '../../dominio/exemplosDeTreino.apoioTeste';
import { CONFIGURACAO_PADRAO } from '../../dominio/metodologiaPadrao';
import { aplicarLinhaSimples } from '../../dominio/modoSimples';
import { MENSAGEM_DE_REPS_INVALIDAS, opcaoDeReps, SimplesLinhaDeSeries } from './SimplesLinhaDeSeries';

/**
 * Linha do modo Simples: cada controle passa por `aplicarLinhaSimples` e sai pelo `aoMudar` do cartão; repetição ilegível
 * não vira opção (a lista mostra a mensagem e nada é gravado); cardio só tem a Duração. Os controles viram marcadores com
 * as props, para o teste chamar `aoMudar` e `digitado.opcao` direto.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('@rn-primitives/slot', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/label', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('@rn-primitives/portal', () => jest.requireActual('../../aluno/primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../../tema/tokens').ESCURO, variante: 'escuro', bordas: { bloco: 2, item: 1 }, fatorTexto: 1, preferencias: { corDasSeries: 'TIPO' } }),
}));
jest.mock('./CamposBasicos', () => ({
  ErroDoCampo: ({ mensagem }: { mensagem?: string | null }) => (mensagem ? require('react').createElement(require('react-native').Text, null, `erro ${mensagem}`) : null),
  AvisoDoCampo: ({ mensagem }: { mensagem?: string | null }) => (mensagem ? require('react').createElement(require('react-native').Text, null, `aviso ${mensagem}`) : null),
}));
// A tabela do avançado entra só pela constante da largura: as peças dela ficam de fora.
jest.mock('../FolhaDeAcoes', () => ({ FolhaDeAcoes: () => null }));
jest.mock('../../ui/ArrasteDaLista', () => ({ LARGURA_DA_ALCA: 24, useArrasteDaLista: () => ({}), AlcaDeArraste: () => null, ItemArrastavel: () => null }));
jest.mock('../../ui/unidadeDeCargaEmUso', () => ({ useUnidadeDeCarga: () => 'kg' }));
jest.mock('../../ui/Selo', () => ({
  Selo: ({ texto }: { texto: string }) => require('react').createElement(require('react-native').Text, null, `selo ${texto}`),
}));
jest.mock('../../ui/EscolhaSuspensa', () => ({
  EscolhaSuspensa: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `escolha ${p.rotulo}`, escolha: p }),
}));
// O texto do RIR vem da folha "RIR (opcional)": as peças dela (lista, folha, botão) ficam de fora.
jest.mock('./CargaERirDaSerie', () => ({ EscolhaDoRir: () => null }));
jest.mock('../../ui/Folha', () => ({ LARGURA_FOLHA: 600, Folha: () => null }));
jest.mock('../../ui/Botao', () => ({ Botao: () => null }));
jest.mock('../../ui/DicaDeTexto', () => ({
  DicaDeTexto: ({ rotulo, texto }: { rotulo: string; texto: string }) => require('react').createElement(require('react-native').View, { testID: `dica ${rotulo}`, texto }),
}));
jest.mock('../../ui/Campos', () => ({
  CampoNumerico: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: `campo ${p.rotulo}`, campo: p }),
}));
jest.mock('../../dominio/modoSimples', () => {
  const real = jest.requireActual('../../dominio/modoSimples');
  return { ...real, aplicarLinhaSimples: jest.fn(real.aplicarLinhaSimples) };
});

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type Raiz = import('react-test-renderer').ReactTestRenderer;
const aplicar = aplicarLinhaSimples as jest.Mock;

interface PropsDaEscolha { rotulo: string; rotuloAcessivel?: string; valor: unknown; textoVazio?: string; aoMudar: (v: unknown) => void; digitado?: { opcao: (t: string) => unknown } }

function montar(e: ExercicioPlano) {
  const mudancas: ExercicioPlano[] = [];
  let raiz!: Raiz;
  Renderer.act(() => {
    raiz = Renderer.create(<SimplesLinhaDeSeries exercicio={e} config={CONFIGURACAO_PADRAO} semCarga={false} aoMudar={(x) => mudancas.push(x)} />);
  });
  return { raiz, mudancas };
}
const escolha = (raiz: Raiz, rotulo: string) => raiz.root.findByProps({ testID: `escolha ${rotulo}` }).props.escolha as PropsDaEscolha;
const textos = (raiz: Raiz) => raiz.root.findAll((n) => typeof n.props.children === 'string').map((n) => n.props.children as string);

const supino = exercicio('ex', { nome: 'Supino', series: [serie('s1', { repsMin: 8, repsMax: 10, descansoSegundos: 90 }), serie('s2', { repsMin: 8, repsMax: 10, descansoSegundos: 90 })] });

beforeEach(() => aplicar.mockClear());

describe('SimplesLinhaDeSeries: força', () => {
  it('o grupo e os controles têm o nome com o texto visível', () => {
    const { raiz } = montar(supino);
    const grupo = raiz.root.findByProps({ testID: 'linha-simples' });
    expect(grupo.props['aria-label']).toBe('Séries de Supino: 2 séries de WS, 8 a 10 repetições, descanso 90 s');
    expect(escolha(raiz, 'Séries').rotuloAcessivel).toBe('Séries de Supino');
    expect(escolha(raiz, 'Repetições').rotuloAcessivel).toBe('Repetições de Supino');
    expect(escolha(raiz, 'Descanso').rotuloAcessivel).toBe('Descanso de Supino');
    expect(textos(raiz)).toContain('selo WS');
    expect(textos(raiz)).toContain('—');
  });

  it('mudar as séries aplica a linha com a quantidade nova (uids preservados)', () => {
    const { raiz, mudancas } = montar(supino);
    Renderer.act(() => escolha(raiz, 'Séries').aoMudar(4));
    expect(aplicar).toHaveBeenCalledWith(supino, expect.objectContaining({ quantidade: 4, repsTexto: '8 a 10', descansoSegundos: 90 }), CONFIGURACAO_PADRAO);
    expect(mudancas[0].series.map((s: Serie) => s.uid).slice(0, 2)).toEqual(['s1', 's2']);
    expect(mudancas[0].series).toHaveLength(4);
  });

  it('repetições: a escolhida vai para todas; "8-10" vira "8 a 10"; ilegível não vira opção e mostra a mensagem', () => {
    const { raiz, mudancas } = montar(supino);
    const reps = escolha(raiz, 'Repetições');
    expect(reps.digitado?.opcao('8-10')).toEqual({ valor: '8 a 10', rotulo: '8 a 10' });
    expect(reps.digitado?.opcao('abc')).toBeNull();
    expect(opcaoDeReps('12 a 8')).toBeNull();
    expect(reps.textoVazio).toBe(MENSAGEM_DE_REPS_INVALIDAS);
    expect(aplicar).not.toHaveBeenCalled();
    Renderer.act(() => reps.aoMudar('12 a 15'));
    expect(aplicar).toHaveBeenCalledWith(supino, expect.objectContaining({ repsTexto: '12 a 15' }), CONFIGURACAO_PADRAO);
    expect(mudancas[0].series.every((s: Serie) => s.repsMin === 12 && s.repsMax === 15)).toBe(true);
  });

  it('sem séries (exercício recém-criado): escolher as repetições cria uma série com elas', () => {
    const novo = exercicio('n', { nome: 'Remada', series: [] });
    const { raiz, mudancas } = montar(novo);
    expect(escolha(raiz, 'Séries').valor).toBe(0);
    Renderer.act(() => escolha(raiz, 'Repetições').aoMudar('8 a 10'));
    expect(mudancas[0].series).toHaveLength(1);
    expect(mudancas[0].series[0]).toEqual(expect.objectContaining({ repsMin: 8, repsMax: 10 }));
  });

  it('a repetição gravada fora dos atalhos continua à vista na lista', () => {
    const { raiz } = montar({ ...supino, series: supino.series.map((s) => ({ ...s, repsMin: 7, repsMax: 9 })) });
    expect(escolha(raiz, 'Repetições').valor).toBe('7 a 9');
    expect((raiz.root.findByProps({ testID: 'escolha Repetições' }).props.escolha as { opcoes: { valor: string }[] }).opcoes.map((o) => o.valor)).toContain('7 a 9');
  });

  it('descanso "Nenhum" grava nulo em todas, sem pendência (fora do cluster o descanso é opcional, como hoje)', () => {
    const { raiz, mudancas } = montar(supino);
    Renderer.act(() => escolha(raiz, 'Descanso').aoMudar(null));
    expect(aplicar).toHaveBeenCalledWith(supino, expect.objectContaining({ descansoSegundos: null }), CONFIGURACAO_PADRAO);
    expect(mudancas[0].series.every((s: Serie) => s.descansoSegundos === null)).toBe(true);
    const sem = montar(mudancas[0]);
    expect(escolha(sem.raiz, 'Descanso').valor).toBeNull();
    expect(textos(sem.raiz).some((t) => t.includes('Falta o descanso'))).toBe(false);
  });

  it('estreita (390): sem cabeçalho, a carga em texto em cima', () => {
    const { raiz } = montar(supino);
    Renderer.act(() => raiz.root.findAll((n) => typeof n.props.onLayout === 'function')[0].props.onLayout({ nativeEvent: { layout: { width: 320 } } }));
    expect(textos(raiz)).toContain('Carga: —');
    expect(textos(raiz)).not.toContain('Reps');
  });
});

describe('SimplesLinhaDeSeries: RIR (D19 revista)', () => {
  const comRir = (valor: number) => ({ ...supino, series: supino.series.map((s) => ({ ...s, esforco: rir(valor) })) });
  const largura = (raiz: Raiz, width: number) => Renderer.act(() => raiz.root.findAll((n) => typeof n.props.onLayout === 'function')[0].props.onLayout({ nativeEvent: { layout: { width } } }));

  it('RIR 0 aparece como "0 (Falha)" na linha, no nome do grupo e com o ⓘ; os outros, o número', () => {
    const { raiz } = montar(comRir(0));
    largura(raiz, 900);
    expect(textos(raiz)).toEqual(expect.arrayContaining(['RIR', '0 (Falha)']));
    expect(raiz.root.findByProps({ testID: 'linha-simples' }).props['aria-label']).toBe('Séries de Supino: 2 séries de WS, 8 a 10 repetições, descanso 90 s, RIR 0 (Falha)');
    expect(raiz.root.findByProps({ testID: 'dica Sobre o RIR' }).props.texto).toMatch(/^RIR é quantas repetições/);
    expect(textos(montar(comRir(2)).raiz)).toContain('2');
  });

  it('sem RIR, nada de RIR (nem a coluna, nem o ⓘ)', () => {
    const { raiz } = montar(supino);
    largura(raiz, 900);
    expect(textos(raiz).some((t) => t.includes('RIR'))).toBe(false);
    expect(raiz.root.findAll((n) => n.props.testID === 'dica Sobre o RIR')).toHaveLength(0);
  });

  it('mudar a linha mantém o RIR em todas as séries (a nova também)', () => {
    const { raiz, mudancas } = montar(comRir(1));
    Renderer.act(() => escolha(raiz, 'Séries').aoMudar(3));
    expect(mudancas[0].series.map((s: Serie) => s.esforco?.rir)).toEqual([1, 1, 1]);
  });

  it('com o RIR a linha só fica em colunas onde tudo cabe; abaixo disso, empilha com "RIR: …"', () => {
    const r = montar(comRir(0));
    largura(r.raiz, 560);
    expect(textos(r.raiz)).toContain('RIR: 0 (Falha)');
    expect(textos(r.raiz)).not.toContain('Reps');
    // Sem RIR, 560 continua em colunas, como antes.
    const s = montar(supino);
    largura(s.raiz, 560);
    expect(textos(s.raiz)).toContain('Reps');
    largura(r.raiz, 760);
    expect(textos(r.raiz)).toContain('Reps');
    expect(textos(r.raiz)).toContain('0 (Falha)');
  });
});

describe('SimplesLinhaDeSeries: cardio', () => {
  it('só a Duração, que vai para o bloco; sem séries, cria a primeira', () => {
    const esteira = exercicio('c', { nome: 'Esteira', modalidade: 'CARDIO', series: [] });
    const { raiz, mudancas } = montar(esteira);
    expect(raiz.root.findAll((n) => String(n.props.testID ?? '').startsWith('escolha '))).toHaveLength(0);
    const duracao = raiz.root.findByProps({ testID: 'campo Duração' }).props.campo as { rotuloAcessivel: string; aoMudar: (v: number | null) => void };
    expect(duracao.rotuloAcessivel).toBe('Duração de Esteira');
    Renderer.act(() => duracao.aoMudar(30));
    expect(mudancas[0].series).toHaveLength(1);
    expect(mudancas[0].series[0].cardio?.duracaoMin).toBe(30);
  });
});
