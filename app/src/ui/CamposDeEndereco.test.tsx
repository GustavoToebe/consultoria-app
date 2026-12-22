/* eslint-disable @typescript-eslint/no-require-imports */
import { useState } from 'react';
import { StyleSheet } from 'react-native';

import { CAMPOS_OBRIGATORIOS_DO_ENDERECO, ENDERECO_VAZIO, errosDoEndereco, type CampoDoEndereco, type EnderecoNoForm } from '../dominio/cadastroDoAluno';
import { CamposDeEndereco, GRADE_A_PARTIR_DE, GRADE_MEDIA_A_PARTIR_DE, larguraDaCelula } from './CamposDeEndereco';

jest.mock('../api/rotas', () => ({ buscarCep: jest.fn() }));
jest.mock('./Texto', () => ({ Texto: () => null }));
jest.mock('./EscolhaEmFolha', () => ({
  EscolhaEmFolha: (p: { rotulo: string }) => require('react').createElement(require('react-native').View, { testID: p.rotulo, ...p }),
}));
// O campo de verdade fica no e2e; aqui basta saber quem chama `aoMudar` e `onBlur` com o quê.
jest.mock('./Campo', () => ({
  MensagemDeErro: (p: { erro: string }) => require('react').createElement(require('react-native').View, { testID: 'mensagem-de-erro', ...p }),
  Campo: (p: { rotulo: string; valor: string }) => require('react').createElement(require('react-native').View, { testID: p.rotulo, ...p }),
}));

const { buscarCep } = require('../api/rotas') as { buscarCep: jest.Mock };
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');

interface CampoMock { aoMudar: (t: string) => void; onBlur?: () => void; valor: string }
let ultimo: EnderecoNoForm;

function Pai({ inicial }: { inicial: EnderecoNoForm }) {
  const [valor, setValor] = useState(inicial);
  return <CamposDeEndereco valor={valor} aoMudar={(v) => { ultimo = v; setValor(v); }} />;
}

async function montar(inicial: EnderecoNoForm = ENDERECO_VAZIO) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  await Renderer.act(async () => { raiz = Renderer.create(<Pai inicial={inicial} />); });
  const campo = (rotulo: string) => raiz.root.findByProps({ testID: rotulo }).props as CampoMock;
  return { campo, agir: (fn: () => void) => Renderer.act(async () => { fn(); await Promise.resolve(); }) };
}

beforeEach(() => buscarCep.mockReset());

describe('CamposDeEndereco', () => {
  it('várias mudanças no mesmo ciclo (autofill) partem do valor mais recente: nenhuma se perde', async () => {
    buscarCep.mockReturnValue(new Promise(() => undefined));
    const { campo, agir } = await montar();
    await agir(() => {
      // Sem renderizar entre as chamadas, como o Chrome faz: cada uma vê o `valor` do render anterior.
      campo('Complemento (opcional)').aoMudar('Casa ponto de referência');
      campo('Cidade *').aoMudar('Cidade Exemplo');
      campo('Bairro (opcional)').aoMudar('Bairro Exemplo');
      campo('Rua, avenida… *').aoMudar('Rua Exemplo');
      campo('CEP *').aoMudar('01310100');
    });
    expect(ultimo).toEqual({ ...ENDERECO_VAZIO, cep: '01310-100', logradouro: 'Rua Exemplo', complemento: 'Casa ponto de referência', bairro: 'Bairro Exemplo', cidade: 'Cidade Exemplo' });
  });

  it('o resultado da busca de CEP não apaga o que foi preenchido depois', async () => {
    let resolver!: (v: { logradouro: string; bairro: string; cidade: string; uf: string }) => void;
    buscarCep.mockReturnValue(new Promise((r) => { resolver = r; }));
    const { campo, agir } = await montar();
    await agir(() => campo('CEP *').aoMudar('01310100'));
    await agir(() => { campo('Complemento (opcional)').aoMudar('Sala 2'); campo('Número *').aoMudar('88'); });
    await agir(() => resolver({ logradouro: 'Rua Exemplo', bairro: 'Bairro Exemplo', cidade: 'Cidade Exemplo', uf: 'PR' }));
    expect(ultimo).toEqual({ cep: '01310-100', logradouro: 'Rua Exemplo', numero: '88', complemento: 'Sala 2', bairro: 'Bairro Exemplo', cidade: 'Cidade Exemplo', uf: 'PR' });
  });

  it('rua com número que chega de uma vez (autofill, colar) separa o número, se o campo Número está vazio', async () => {
    const { campo, agir } = await montar();
    await agir(() => campo('Rua, avenida… *').aoMudar('Rua Exemplo, 3420'));
    expect(ultimo).toMatchObject({ logradouro: 'Rua Exemplo', numero: '3420' });
  });

  it('rua com número que chega de uma vez não troca o número já digitado', async () => {
    const { campo, agir } = await montar({ ...ENDERECO_VAZIO, numero: '88' });
    await agir(() => campo('Rua, avenida… *').aoMudar('Rua Exemplo, 3420'));
    expect(ultimo).toMatchObject({ logradouro: 'Rua Exemplo, 3420', numero: '88' });
  });

  it('digitando a rua tecla a tecla o texto não muda; ao sair do campo o número é separado', async () => {
    const { campo, agir } = await montar();
    for (const texto of ['R', 'Ru', 'Rua', 'Rua ', 'Rua E', 'Rua Ex', 'Rua Exemplo', 'Rua Exemplo,', 'Rua Exemplo, ', 'Rua Exemplo, 1', 'Rua Exemplo, 12']) {
      await agir(() => campo('Rua, avenida… *').aoMudar(texto));
      expect(ultimo.logradouro).toBe(texto);
      expect(ultimo.numero).toBe('');
    }
    await agir(() => campo('Rua, avenida… *').onBlur?.());
    expect(ultimo).toMatchObject({ logradouro: 'Rua Exemplo', numero: '12' });
  });

  it('"Avenida 9 de Julho" não é separada', async () => {
    const { campo, agir } = await montar();
    await agir(() => campo('Rua, avenida… *').aoMudar('Avenida 9 de Julho'));
    await agir(() => campo('Rua, avenida… *').onBlur?.());
    expect(ultimo).toMatchObject({ logradouro: 'Avenida 9 de Julho', numero: '' });
  });
});

/** Rótulo de cada campo, na ordem da grade (a do Tab). */
const ROTULOS: Record<CampoDoEndereco, string> = {
  cep: 'CEP *', logradouro: 'Rua, avenida… *', numero: 'Número *', complemento: 'Complemento (opcional)', bairro: 'Bairro (opcional)', cidade: 'Cidade *', uf: 'UF *',
};

describe('CamposDeEndereco: grade, UF e obrigatórios', () => {
  async function montarCom(props: Partial<Parameters<typeof CamposDeEndereco>[0]> = {}) {
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    await Renderer.act(async () => { raiz = Renderer.create(<CamposDeEndereco valor={ENDERECO_VAZIO} aoMudar={() => undefined} {...props} />); });
    const grade = raiz.root.findByProps({ testID: 'grade-do-endereco' });
    const medir = (width: number) => Renderer.act(async () => { grade.props.onLayout({ nativeEvent: { layout: { width, height: 0, x: 0, y: 0 } } }); });
    /** Largura da célula do campo (o primeiro ancestral com `width`); `undefined` = largura toda (empilhado). */
    const larguraDe = (rotulo: string) => {
      let no: import('react-test-renderer').ReactTestInstance | null = raiz.root.findAllByProps({ testID: rotulo })[0];
      while (no && no !== grade) {
        const w = (StyleSheet.flatten(no.props.style) as { width?: number } | undefined)?.width;
        if (w !== undefined) return w;
        no = no.parent;
      }
      return undefined;
    };
    return { raiz, grade, medir, larguraDe };
  }

  it('cada linha da grade soma a largura medida (menos o pixel de folga) e as colunas se alinham', () => {
    const [l, vao] = [1000, 12];
    const col = larguraDaCelula(l, 1, vao);
    expect(larguraDaCelula(l, 1, vao) + vao + larguraDaCelula(l, 3, vao)).toBeCloseTo(l - 1);
    expect(2 * (col + vao) + larguraDaCelula(l, 2, vao)).toBeCloseTo(l - 1);
    // A borda direita do Número (coluna 1) é a do CEP; a do Complemento (coluna 2) cai onde começa a 3ª coluna da Rua.
    expect(larguraDaCelula(l, 2, vao)).toBeCloseTo(2 * col + vao);
  });

  it('larga: CEP 1 · Rua 3 / Número 1 · Complemento 1 · Bairro 2 / Cidade 3 · UF 1', async () => {
    const { medir, larguraDe, grade } = await montarCom();
    await medir(1000);
    const span = (n: number) => larguraDaCelula(1000, n, 12);
    expect(StyleSheet.flatten(grade.props.style)).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' });
    const esperado: [string, number][] = [['CEP *', 1], ['Rua, avenida… *', 3], ['Número *', 1], ['Complemento (opcional)', 1], ['Bairro (opcional)', 2], ['Cidade *', 3], ['UF *', 1]];
    for (const [rotulo, n] of esperado) expect([rotulo, larguraDe(rotulo)]).toEqual([rotulo, span(n)]);
  });

  it('estreita (e antes de medir): um campo por linha, na largura toda', async () => {
    const { medir, larguraDe, grade } = await montarCom();
    for (const rotulo of Object.values(ROTULOS)) expect(larguraDe(rotulo)).toBeUndefined();
    await medir(GRADE_A_PARTIR_DE - 1);
    expect(StyleSheet.flatten(grade.props.style)?.flexDirection).toBeUndefined();
    for (const rotulo of Object.values(ROTULOS)) expect(larguraDe(rotulo)).toBeUndefined();
  });

  it('com `gradeMedia`, entre as duas larguras: CEP 1 · Rua 3 / Número 1 · Complemento 3 / Bairro 4 / Cidade 3 · UF 1; antes disso, empilhado', async () => {
    const { medir, larguraDe } = await montarCom({ gradeMedia: true });
    for (const largura of [GRADE_MEDIA_A_PARTIR_DE, GRADE_A_PARTIR_DE - 1]) {
      await medir(largura);
      const esperado: [string, number][] = [['CEP *', 1], ['Rua, avenida… *', 3], ['Número *', 1], ['Complemento (opcional)', 3], ['Bairro (opcional)', 4], ['Cidade *', 3], ['UF *', 1]];
      for (const [rotulo, n] of esperado) expect([rotulo, larguraDe(rotulo)]).toEqual([rotulo, larguraDaCelula(largura, n, 12)]);
    }
    await medir(GRADE_A_PARTIR_DE);
    expect(larguraDe('Bairro (opcional)')).toBe(larguraDaCelula(GRADE_A_PARTIR_DE, 2, 12));
    await medir(GRADE_MEDIA_A_PARTIR_DE - 1);
    for (const rotulo of Object.values(ROTULOS)) expect(larguraDe(rotulo)).toBeUndefined();
  });

  it('a ordem dos campos é a da leitura (e do Tab): CEP, Rua, Número, Complemento, Bairro, Cidade, UF', async () => {
    const { raiz } = await montarCom();
    const ordem = raiz.root.findAll((n) => typeof n.type === 'string' && Object.values(ROTULOS).includes(n.props.testID as string)).map((n) => n.props.testID as string);
    expect(ordem).toEqual(Object.values(ROTULOS));
  });

  it('UF com o rótulo em cima, como os campos ("UF *"), e "—" sem valor', async () => {
    const { raiz } = await montarCom({ valor: { ...ENDERECO_VAZIO, uf: 'PR' } });
    const uf = raiz.root.findAllByProps({ testID: 'UF *' })[0].props as { rotulo: string; rotuloEmCima?: boolean; valor: string | null; rotuloDoValor: string };
    expect(uf).toMatchObject({ rotulo: 'UF *', rotuloEmCima: true, valor: 'PR', rotuloDoValor: '—' });
  });

  it('obrigatórios marcados com *: os mesmos cinco da regra; complemento e bairro "(opcional)"', () => {
    for (const c of Object.keys(ROTULOS) as CampoDoEndereco[]) {
      expect([c, ROTULOS[c].endsWith(' *')]).toEqual([c, CAMPOS_OBRIGATORIOS_DO_ENDERECO.includes(c)]);
      if (!CAMPOS_OBRIGATORIOS_DO_ENDERECO.includes(c)) expect(ROTULOS[c]).toMatch(/\(opcional\)$/);
    }
  });

  it('preenchido um campo, os erros da regra chegam a cada campo, inclusive à UF', async () => {
    const valor = { ...ENDERECO_VAZIO, bairro: 'Bairro Exemplo' };
    const erros = errosDoEndereco(valor);
    expect(Object.keys(erros).sort()).toEqual([...CAMPOS_OBRIGATORIOS_DO_ENDERECO].sort());
    const { raiz } = await montarCom({ valor, erros });
    for (const c of ['cep', 'logradouro', 'numero', 'cidade'] as const) expect(raiz.root.findAllByProps({ testID: ROTULOS[c] })[0].props.erro).toBe(erros[c]);
    expect(raiz.root.findAllByProps({ testID: 'mensagem-de-erro' })[0].props.erro).toBe('Escolha a UF.');
  });

  it('desabilitado vale para todos, inclusive a UF', async () => {
    const { raiz } = await montarCom({ desabilitado: true });
    for (const c of ['cep', 'logradouro', 'numero', 'complemento', 'bairro', 'cidade'] as const) expect(raiz.root.findAllByProps({ testID: ROTULOS[c] })[0].props.editable).toBe(false);
    expect(raiz.root.findAllByProps({ testID: 'UF *' })[0].props.desabilitado).toBe(true);
  });
});
