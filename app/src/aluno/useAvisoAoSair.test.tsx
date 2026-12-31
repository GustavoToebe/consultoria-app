import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { useAvisoAoSair } from './useAvisoAoSair';

/** O "Sair" lê do `useAluno()` também as notas de exercício e a mídia do treino que ainda não foram enviadas. */
const vazio = { registros: [], sessoesConcluidasNoAparelho: [], mobilidadeNoAparelho: [], aguaNoAparelho: [], notasNoAparelho: [], midias: [] };
let mockAluno: Record<string, unknown> = vazio;
jest.mock('../offline/AlunoProvider', () => ({ useAluno: () => mockAluno }));

beforeAll(() => { (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true; });

function Aviso() {
  return <Text>{useAvisoAoSair().aviso ?? 'sem aviso'}</Text>;
}
function aviso(aluno: Record<string, unknown>): string {
  mockAluno = aluno;
  let r!: ReactTestRenderer;
  act(() => { r = create(<Aviso />); });
  return r.root.findByType(Text).props.children as string;
}

it('sem nada pendente no aparelho, o aviso não aparece', () => {
  expect(aviso(vazio)).toBe('sem aviso');
  expect(aviso({ ...vazio, notasNoAparelho: [{ situacao: 'ENVIADO', texto: 'nota fictícia' }], midias: [{ tipo: 'FOTO', estado: 'enviada' }] })).toBe('sem aviso');
});

it('nota não enviada e vídeo que falhou entram no aviso, sem o texto da nota', () => {
  const texto = aviso({ ...vazio, notasNoAparelho: [{ situacao: 'LOCAL', texto: 'nota fictícia' }], midias: [{ tipo: 'VIDEO', estado: 'falhou' }] });
  expect(texto).toBe('Você tem 1 nota de exercício e 1 vídeo ainda não enviados. Se sair, o envio fica guardado neste aparelho por até 30 dias e segue quando você entrar de novo.');
  expect(texto).not.toContain('nota fictícia');
});
