/* eslint-disable @typescript-eslint/no-require-imports */
import { useState } from 'react';

import { CampoDeTelefone, textoDoNumero, valorDoNumero } from './CampoDeTelefone';

jest.mock('../tema/TemaProvider', () => ({
  useTema: () => ({ cores: require('../tema/tokens').ESCURO, fatorTexto: 1 }),
}));
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
jest.mock('./bandeiras/Bandeira', () => ({ Bandeira: () => null }));
jest.mock('../components/ui/label', () => ({
  Label: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));
// O campo de digitar vira um `TextInput` com o nome acessível e o valor: o que o teste confere é o que chega a ele.
jest.mock('./Campo', () => ({
  Campo: (p: { rotuloAcessivel?: string; rotulo: string; valor: string; placeholder?: string; aoMudar: (t: string) => void; ajudaForaDoCampo?: { id: string; texto: string } }) =>
    require('react').createElement(require('react-native').TextInput, { accessibilityLabel: p.rotuloAcessivel ?? p.rotulo, value: p.valor, placeholder: p.placeholder, onChangeText: p.aoMudar, accessibilityHint: p.ajudaForaDoCampo?.texto, 'aria-describedby': p.ajudaForaDoCampo?.id }),
  MensagemDeErro: ({ erro }: { erro: string }) => require('react').createElement(require('react-native').Text, null, erro),
}));
jest.mock('./Folha', () => ({ Folha: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').View, null, children) }));
jest.mock('./Texto', () => ({
  Texto: ({ children }: { children?: unknown }) => require('react').createElement(require('react-native').Text, null, children),
}));

// O foco depois de escolher vai num `requestAnimationFrame`: relógio falso, para ele não rodar depois do fim do teste.
jest.useFakeTimers();

const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const RN = require('react-native') as typeof import('react-native');

describe('valorDoNumero e textoDoNumero', () => {
  it('Brasil continua com a máscara de sempre, ida e volta', () => {
    expect(valorDoNumero('45998108716', 'BR')).toBe('(45) 99810-8716');
    expect(textoDoNumero('(45) 99810-8716')).toBe('(45) 99810-8716');
  });
  it('outro país grava +DDI nacional e a caixa mostra só o nacional', () => {
    expect(valorDoNumero('981 123-456', 'PY')).toBe('+595 981123456');
    expect(textoDoNumero('+595 981123456')).toBe('981123456');
  });
  it('colado com o DDI, o país sai do número (mesmo com outro escolhido)', () => {
    expect(valorDoNumero('+351 912 345 678', 'BR')).toBe('+351 912345678');
    expect(valorDoNumero('+55 45 99810-8716', 'PY')).toBe('(45) 99810-8716');
  });
  it('DDI fora da tabela fica como veio', () => {
    expect(textoDoNumero('+999 12345')).toBe('+999 12345');
    expect(textoDoNumero('')).toBe('');
  });
});

function Controlado({ inicial = '' }: { inicial?: string }) {
  const [valor, setValor] = useState(inicial);
  return (
    <>
      <CampoDeTelefone rotulo="Telefone (opcional)" valor={valor} aoMudar={setValor} />
      <RN.Text testID="gravado">{valor}</RN.Text>
    </>
  );
}

function montar(inicial?: string) {
  let raiz!: import('react-test-renderer').ReactTestRenderer;
  Renderer.act(() => { raiz = Renderer.create(<Controlado inicial={inicial} />); });
  const pais = () => raiz.root.find((x) => x.props.accessibilityRole === 'button' && typeof x.props.onPress === 'function');
  const numero = () => raiz.root.find((x) => x.type === RN.TextInput && x.props.accessibilityLabel === 'Telefone (opcional)');
  const gravado = () => raiz.root.findByProps({ testID: 'gravado' }).props.children as string;
  const textos = () => raiz.root.findAllByType(RN.Text).map((t) => t.props.children);
  return { raiz, pais, numero, gravado, textos };
}

describe('CampoDeTelefone', () => {
  it('nasce no Brasil, com o nome do país no botão, e mascara o número', () => {
    const c = montar();
    expect(c.pais().props.accessibilityLabel).toBe('País: Brasil +55. Escolher.');
    Renderer.act(() => c.numero().props.onChangeText('45998108716'));
    expect(c.gravado()).toBe('(45) 99810-8716');
    expect(c.numero().props.value).toBe('(45) 99810-8716');
  });

  it('número salvo de outro país abre com o país dele e mostra só o nacional', () => {
    const c = montar('+595 981123456');
    expect(c.pais().props.accessibilityLabel).toBe('País: Paraguai +595. Escolher.');
    expect(c.numero().props.value).toBe('981123456');
  });

  it('escolher o país com o campo vazio guarda o país, adapta o placeholder e digitar depois grava com o DDI', () => {
    const c = montar();
    expect(c.numero().props.placeholder).toBe('DDD + número');
    Renderer.act(() => c.pais().props.onPress());
    const paraguai = c.raiz.root.find((x) => x.props.role === 'option' && x.props.accessibilityLabel === 'Paraguai, +595');
    Renderer.act(() => paraguai.props.onPress());
    expect(c.gravado()).toBe('');
    expect(c.pais().props.accessibilityLabel).toBe('País: Paraguai +595. Escolher.');
    expect(c.numero().props.placeholder).toBe('Número');
    Renderer.act(() => c.numero().props.onChangeText('981123456'));
    expect(c.gravado()).toBe('+595 981123456');
  });

  it('trocar o país com número leva o mesmo número para o DDI novo', () => {
    const c = montar('+595 981123456');
    Renderer.act(() => c.pais().props.onPress());
    const portugal = c.raiz.root.find((x) => x.props.role === 'option' && x.props.accessibilityLabel === 'Portugal, +351');
    Renderer.act(() => portugal.props.onPress());
    expect(c.gravado()).toBe('+351 981123456');
  });

  it('a ajuda escrita por fora (a do treinador) chega ao número junto da ajuda do campo', () => {
    let raiz!: import('react-test-renderer').ReactTestRenderer;
    Renderer.act(() => {
      raiz = Renderer.create(<CampoDeTelefone rotulo="Telefone" valor="" aoMudar={() => undefined} ajuda="Já está no cadastro." ajudaForaDoCampo={{ id: 'do-treinador', texto: 'O do WhatsApp.' }} />);
    });
    const numero = raiz.root.find((x) => x.type === RN.TextInput && x.props.accessibilityLabel === 'Telefone');
    expect(numero.props.accessibilityHint).toBe('O do WhatsApp. Já está no cadastro.');
    expect(numero.props['aria-describedby']).toMatch(/^do-treinador ajuda-telefone-/);
  });

  it('DDI desconhecido: globo no botão e o valor como veio, editável', () => {
    const c = montar('+999 12345');
    expect(c.pais().props.accessibilityLabel).toBe('País: código desconhecido. Escolher.');
    expect(c.numero().props.value).toBe('+999 12345');
  });

  it('texto com letra ou @ é recusado: o valor anterior fica e o erro aparece', () => {
    const c = montar('(45) 99810-8716');
    Renderer.act(() => c.numero().props.onChangeText('ana@exemplo.test'));
    expect(c.gravado()).toBe('(45) 99810-8716');
    expect(c.textos().some((t) => typeof t === 'string' && t.length > 0 && t !== '(45) 99810-8716' && t !== 'Telefone (opcional)')).toBe(true);
  });
});
