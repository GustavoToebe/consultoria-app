/* eslint-disable @typescript-eslint/no-require-imports */
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ProvedorDaPrevia } from '../ui/emPrevia';
import { BotaoDaNota, MOTIVO_NA_PREVIA, PainelDaNota, type DadosDaNotaDoExercicio } from './NotaDoExercicio';

/**
 * Nota do exercício (pedido 2 de 30/11): até 300 com contador, "Última vez: …" apagada no campo vazio, salva ao sair do
 * campo e ao desmontar, em branco apaga, "Nota ✓" com nota e o botão desabilitado na prévia do treinador.
 */
jest.mock('lucide-react-native', () => new Proxy({}, { get: () => () => null }));
for (const m of ['label', 'switch', 'slot', 'portal', 'alert-dialog', 'tabs', 'toggle', 'toggle-group']) jest.mock(`@rn-primitives/${m}`, () => jest.requireActual('./primitivosFalsos.apoioTeste').primitivosFalsos());
jest.mock('../tema/TemaProvider', () => ({ useTema: () => ({ cores: require('../tema/tokens').ESCURO, fatorTexto: 1 }) }));
jest.mock('../ui/Texto', () => ({
  Texto: ({ children, accessibilityLabel }: { children?: unknown; accessibilityLabel?: string }) => require('react').createElement(require('react-native').Text, { accessibilityLabel }, children),
}));
jest.mock('../ui/Botao', () => ({
  Botao: ({ rotulo, rotuloAcessivel, desabilitado, motivo, aoTocar }: { rotulo: string; rotuloAcessivel?: string; desabilitado?: boolean; motivo?: string; aoTocar: () => void }) =>
    require('react').createElement('Botao', { rotulo, rotuloAcessivel, desabilitado: !!desabilitado, motivo, aoTocar }),
}));
// O campo de verdade usa primitivos que o Jest não transforma: aqui só o que a nota passa a ele.
jest.mock('../ui/CampoQueCresce', () => ({ CampoQueCresce: (p: object) => require('react').createElement('Campo', p) }));
jest.mock('../ui/Campo', () => ({ MensagemDeErro: ({ erro }: { erro: string }) => require('react').createElement('Erro', { erro }) }));
jest.mock('../ui/Selo', () => ({ Selo: ({ texto }: { texto: string }) => require('react').createElement('Selo', { texto }) }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

function nota(extra: Partial<DadosDaNotaDoExercicio> = {}) {
  const salvar = jest.fn<ReturnType<DadosDaNotaDoExercicio['salvar']>, [string | null]>(() => Promise.resolve({ ok: true }));
  return { dados: { texto: null, ultima: null, salvar, ...extra }, salvar };
}
function painel(dados: DadosDaNotaDoExercicio, aberto: boolean) {
  const aoFechar = jest.fn();
  const aoAbrir = jest.fn();
  let r!: ReactTestRenderer;
  act(() => { r = create(<PainelDaNota nota={dados} aberto={aberto} aoAbrir={aoAbrir} aoFechar={aoFechar} />); });
  return { r, aoFechar, aoAbrir };
}
const campo = (r: ReactTestRenderer) => r.root.findByType('Campo' as never);
const textos = (r: ReactTestRenderer) => r.root.findAllByType(require('react-native').Text).map((t) => [t.props.accessibilityLabel, t.props.children]);

it('campo vazio mostra a nota da última vez apagada, com foco, limite de 300 e contador', () => {
  const { r } = painel(nota({ ultima: { data: '2026-11-27', texto: 'Banco no furo 4' } }).dados, true);
  const c = campo(r);
  expect(c.props.rotulo).toBe('Adicione uma nota sobre este exercício');
  expect(c.props.placeholder).toBe('Última vez: Banco no furo 4');
  expect(c.props.autoFocus).toBe(true);
  expect(c.props.maxLength).toBe(300);
  act(() => c.props.aoMudar('Pegada fechada'));
  expect(textos(r)).toContainEqual(['14 de 300 caracteres', '14/300']);
});

it('sem nota da última vez, nada apagado no campo', () => {
  const { r } = painel(nota().dados, true);
  expect(campo(r).props.placeholder).toBeUndefined();
});

it('salva ao sair do campo (sem espaços nas pontas) e fecha', async () => {
  const { dados, salvar } = nota();
  const { r, aoFechar } = painel(dados, true);
  act(() => campo(r).props.aoMudar('  Pegada fechada  '));
  await act(async () => { campo(r).props.onBlur(); });
  expect(salvar).toHaveBeenCalledWith('Pegada fechada');
  expect(aoFechar).toHaveBeenCalled();
});

it('"Salvar" grava e fecha; o campo perdendo o foco no mesmo toque não grava de novo', async () => {
  const { dados, salvar } = nota();
  const { r, aoFechar } = painel(dados, true);
  act(() => campo(r).props.aoMudar('Pegada fechada'));
  const botao = r.root.findByType('Botao' as never);
  expect(botao.props).toMatchObject({ rotulo: 'Salvar', rotuloAcessivel: 'Salvar nota' });
  await act(async () => { campo(r).props.onBlur(); botao.props.aoTocar(); });
  expect(salvar).toHaveBeenCalledTimes(1);
  expect(salvar).toHaveBeenCalledWith('Pegada fechada');
  expect(aoFechar).toHaveBeenCalled();
});

it('em branco apaga a nota; sem mudança não grava', async () => {
  const comNota = nota({ texto: 'Pegada fechada' });
  const a = painel(comNota.dados, true);
  act(() => campo(a.r).props.aoMudar('   '));
  await act(async () => { campo(a.r).props.onBlur(); });
  expect(comNota.salvar).toHaveBeenCalledWith(null);

  const igual = nota({ texto: 'Pegada fechada' });
  const b = painel(igual.dados, true);
  await act(async () => { campo(b.r).props.onBlur(); });
  expect(igual.salvar).not.toHaveBeenCalled();
  expect(b.aoFechar).toHaveBeenCalled();
});

it('falha ao guardar mostra o erro fixo (sem a nota) e não fecha', async () => {
  const { dados } = nota({ salvar: () => Promise.reject(new Error('banco')) });
  const { r, aoFechar } = painel(dados, true);
  act(() => campo(r).props.aoMudar('Dor no ombro'));
  await act(async () => { campo(r).props.onBlur(); });
  expect(campo(r).props.erro).toBe('Não foi possível guardar a nota. Tente de novo.');
  expect(aoFechar).not.toHaveBeenCalled();
});

it('o digitado vai ao aparelho mesmo se a tela sai sem o blur (Próximo, Anterior)', () => {
  const { dados, salvar } = nota();
  const { r } = painel(dados, true);
  act(() => campo(r).props.aoMudar('Subir 2 kg'));
  act(() => r.unmount());
  expect(salvar).toHaveBeenCalledWith('Subir 2 kg');
});

it('fechado, a nota gravada aparece em texto e o toque abre para editar', () => {
  const { r, aoAbrir } = painel(nota({ texto: 'Pegada fechada' }).dados, false);
  const alvo = r.root.find((n) => n.props.accessibilityLabel === 'Sua nota: Pegada fechada' && !!n.props.onPress);
  act(() => alvo.props.onPress());
  expect(aoAbrir).toHaveBeenCalled();
  expect(painel(nota().dados, false).r.toJSON()).toBeNull();
});

it('o botão vira "Nota ✓" com nota e fica desabilitado, com o motivo, na prévia', () => {
  let r!: ReactTestRenderer;
  act(() => { r = create(<BotaoDaNota nome="Supino" comNota={false} aberto={false} aoTocar={() => undefined} />); });
  expect(r.root.findByType('Botao' as never).props).toMatchObject({ rotulo: 'Nota', rotuloAcessivel: 'Adicionar nota de Supino', desabilitado: false });
  act(() => r.update(<BotaoDaNota nome="Supino" comNota aberto={false} aoTocar={() => undefined} />));
  expect(r.root.findByType('Botao' as never).props).toMatchObject({ rotulo: 'Nota ✓', rotuloAcessivel: 'Editar nota de Supino' });
  act(() => r.update(<ProvedorDaPrevia value><BotaoDaNota nome="Supino" comNota={false} aberto={false} aoTocar={() => undefined} /></ProvedorDaPrevia>));
  expect(r.root.findByType('Botao' as never).props).toMatchObject({ desabilitado: true, motivo: MOTIVO_NA_PREVIA });
});

it('abrir pelo botão parte da nota de agora (chegou depois da montagem): sair sem digitar não apaga', async () => {
  const { dados, salvar } = nota();
  const aoFechar = jest.fn();
  let r!: ReactTestRenderer;
  act(() => { r = create(<PainelDaNota nota={dados} aberto={false} aoAbrir={() => undefined} aoFechar={aoFechar} />); });
  const comNota = { ...dados, texto: 'Pegada fechada' };
  act(() => r.update(<PainelDaNota nota={comNota} aberto={false} aoAbrir={() => undefined} aoFechar={aoFechar} />));
  act(() => r.update(<PainelDaNota nota={comNota} aberto aoAbrir={() => undefined} aoFechar={aoFechar} />));
  expect(campo(r).props.valor).toBe('Pegada fechada');
  await act(async () => { campo(r).props.onBlur(); });
  expect(salvar).not.toHaveBeenCalled();
  expect(aoFechar).toHaveBeenCalled();
});

it('fechar pelo botão sem o blur (celular, teclado aberto) grava o digitado', () => {
  const { dados, salvar } = nota();
  const { r } = painel(dados, true);
  act(() => campo(r).props.aoMudar('Subir 2 kg'));
  act(() => r.update(<PainelDaNota nota={dados} aberto={false} aoAbrir={() => undefined} aoFechar={() => undefined} />));
  expect(salvar).toHaveBeenCalledWith('Subir 2 kg');
  act(() => r.unmount());
  expect(salvar).toHaveBeenCalledTimes(1);
});

it('nota gravada vista pelo treinador mostra "Visto"; sem visto, não', () => {
  const { r } = painel(nota({ texto: 'Banco no furo 4', vistaEm: '2026-11-30T12:00:00Z' }).dados, false);
  expect(r.root.findAllByType('Selo' as never).map((s) => s.props.texto)).toEqual(['Visto']);
  const semVisto = painel(nota({ texto: 'Banco no furo 4' }).dados, false);
  expect(semVisto.r.root.findAllByType('Selo' as never)).toHaveLength(0);
});
