/* eslint-disable @typescript-eslint/no-require-imports */
import type { TipoDeRegistroDeCardio } from '../../api/tipos';
import { imagemDoCardio, type LinhaDoHoje, type RegistroDaImagem } from '../../dominio/cartaoDoCardio';
import { fundosDisponiveis, type FundoDoCartao, type Proporcao } from '../../dominio/cartaoDoTreino';
import { LAYOUTS_DO_CARDIO, type LayoutDoCardio } from '../../dominio/layoutsDoCartao';
import { TIPOS_DE_REGISTRO } from '../../dominio/registroDeCardio';
import { CartaoDoCardio, inicioDosTextosDoCardio, rotuloDoCartaoDoCardio, type DadosDoCartaoDoCardio } from './CartaoDoCardio';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
type No = import('react-test-renderer').ReactTestRendererJSON;

/** A imagem do cardio desenhada nos dois layouts, formatos e em cada fundo. Só dados fictícios; os de saúde vão na entrada para provar que não saem. */
const registro = (tipo: TipoDeRegistroDeCardio = 'CORRIDA_AO_AR_LIVRE', extra: Partial<RegistroDaImagem> = {}) =>
  ({ data: '2026-12-21', tipo, duracaoSeg: 1800, distanciaM: 5230, removido: false, batimentoMedio: 157, calorias: 4321, esforco: 9, ...extra }) as RegistroDaImagem;
const linhas = (n: number): LinhaDoHoje[] => Array.from({ length: n }, (_, i) => ({ tipo: i ? 'BIKE' : 'FORCA', nome: `Atividade ${i + 1}`, texto: '12 km · 30:00 · 24 km/h' }));
const BASE: DadosDoCartaoDoCardio = {
  nomeDaConsultoria: 'Equipe Teste', corPrimaria: '#C62828', logo: null, foto: 'data:image/jpeg;base64,QUJD', via: true,
  cardio: imagemDoCardio(registro()), hoje: linhas(3), tituloDoHoje: 'Hoje teve', linhaDoDia: 'Segunda · 21/12',
};
const ALTURA: Record<Proporcao, number> = { '9:16': 640, '4:5': 450 };
const PROPORCOES = ['9:16', '4:5'] as const;

function desenho(d: DadosDoCartaoDoCardio, layout: LayoutDoCardio, fundo: FundoDoCartao, proporcao: Proporcao) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => { raiz = Renderer.create(<CartaoDoCardio dados={d} layout={layout} fundo={fundo} proporcao={proporcao} largura={360} />); });
  const um = (v: unknown) => Number(Array.isArray(v) ? v[0] : v);
  const textos: { texto: string; x: number; y: number; tamanho: number; contorno: boolean }[] = [];
  let fundoCheio = false;
  const visitar = (no: No | string, pai: No | null) => {
    if (typeof no === 'string') return;
    if (no.type === 'RNSVGRect' && um(no.props.width) === 360 && um(no.props.height) === ALTURA[proporcao]) fundoCheio = true;
    if (no.type === 'RNSVGTSpan' && typeof no.props.content === 'string') {
      const p = pai!.props as { x: unknown; y: unknown; stroke?: unknown; font: { fontSize: unknown } };
      textos.push({ texto: no.props.content, x: um(p.x), y: um(p.y), tamanho: Number(p.font.fontSize), contorno: !!p.stroke });
    }
    for (const f of no.children ?? []) visitar(f, no);
  };
  visitar(raiz.toJSON() as No, null);
  return { textos: textos.filter((t) => !t.contorno), contornos: textos.filter((t) => t.contorno), fundoCheio };
}

it('em cada layout, fundo e formato: consultoria em cima, "Overtraining" embaixo, nada fora da margem nem "—"', () => {
  for (const { id } of LAYOUTS_DO_CARDIO) for (const proporcao of PROPORCOES) for (const fundo of fundosDisponiveis(true)) {
    const { textos } = desenho({ ...BASE, hoje: linhas(9) }, id, fundo, proporcao);
    expect(textos.find((e) => e.texto === 'EQUIPE TESTE')!.y).toBeLessThan(60);
    expect(textos.find((e) => e.texto === 'Overtraining')!.y).toBeGreaterThan(ALTURA[proporcao] - 40);
    for (const e of textos) {
      expect(e.y - e.tamanho).toBeGreaterThanOrEqual(20);
      expect(e.y).toBeLessThanOrEqual(ALTURA[proporcao] - 24);
      expect(e.x).toBeGreaterThanOrEqual(24);
      expect(e.x).toBeLessThanOrEqual(336);
      expect(e.texto).not.toMatch(/—|…/);
    }
  }
});

it('Cardio: a distância é o maior número, com tempo e ritmo; sem distância, o tempo; todo tipo tem ícone', () => {
  const { textos } = desenho(BASE, 'cardio', 'escuro', '9:16');
  const maior = [...textos].sort((a, b) => b.tamanho - a.tamanho)[0]!;
  expect(maior.texto).toBe('5,23');
  expect(textos.map((t) => t.texto)).toEqual(expect.arrayContaining(['Corrida ao ar livre', 'km', '30:00', 'Tempo', '5:44 min/km', 'Ritmo', 'Segunda · 21/12']));
  for (const { codigo } of TIPOS_DE_REGISTRO) {
    const sem = desenho({ ...BASE, cardio: imagemDoCardio(registro(codigo, { distanciaM: null, duracaoSeg: 3900 })) }, 'cardio', 'escuro', '4:5').textos;
    expect([...sem].sort((a, b) => b.tamanho - a.tamanho)[0]!.texto).toBe('1:05:00');
    expect(sem.map((t) => t.texto)).not.toContain('Tempo');
  }
});

it('Hoje teve: o que não cabe vira "+ N", igual no desenho e no leitor de tela', () => {
  for (const [proporcao, n] of [['9:16', 6], ['4:5', 9]] as const) {
    const d = { ...BASE, hoje: linhas(n) };
    const ts = desenho(d, 'hoje', 'foto', proporcao).textos.map((t) => t.texto);
    const mostradas = ts.filter((t) => t.startsWith('Atividade')).length;
    expect(ts.find((t) => t.startsWith('+ ')) ?? null).toBe(proporcao === '9:16' ? null : `+ ${n - mostradas} atividades`);
    if (proporcao === '4:5') expect(rotuloDoCartaoDoCardio(d, 'hoje', 'foto', proporcao)).toContain(`e mais ${n - mostradas} atividades`);
  }
});

it('transparente: nada atrás do texto e todo texto com contorno; os outros fundos são cheios', () => {
  for (const { id } of LAYOUTS_DO_CARDIO) {
    const t = desenho(BASE, id, 'transparente', '9:16');
    expect(t.fundoCheio).toBe(false);
    // As iniciais ficam na placa branca da logo.
    expect(t.contornos.map((c) => c.texto).sort()).toEqual(t.textos.map((c) => c.texto).filter((x) => x !== 'ET').sort());
    expect(desenho(BASE, id, 'escuro', '9:16').fundoCheio).toBe(true);
  }
});

it('nenhum dado de saúde no desenho nem no leitor de tela', () => {
  for (const { id } of LAYOUTS_DO_CARDIO) {
    const tudo = desenho(BASE, id, 'escuro', '9:16').textos.map((t) => t.texto).join(' ') + rotuloDoCartaoDoCardio(BASE, id, 'escuro', '9:16');
    expect(tudo).not.toMatch(/157|4321|batimento|caloria|esfor/i);
  }
});

it('leitor de tela e "Ajustar foto"', () => {
  expect(rotuloDoCartaoDoCardio(BASE, 'cardio', 'transparente', '4:5')).toBe(
    'Imagem do cardio, layout Cardio, fundo Transparente, Feed 4:5: Corrida ao ar livre, Segunda · 21/12. Distância 5,23 km, Tempo 30:00, Ritmo 5:44 min/km. Equipe Teste.',
  );
  for (const { id } of LAYOUTS_DO_CARDIO) for (const p of PROPORCOES) {
    expect(inicioDosTextosDoCardio(BASE, id, p)).toBeGreaterThan(0.1);
    expect(inicioDosTextosDoCardio(BASE, id, p)).toBeLessThan(0.85);
  }
});
