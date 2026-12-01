/* eslint-disable @typescript-eslint/no-require-imports */
const Renderer = require('react-test-renderer') as typeof import('react-test-renderer');
const React = require('react') as typeof import('react');
const { esquecerRascunho, lerRascunho, useRascunhoDoSalvar } = require('./rascunhoDoSalvar') as typeof import('./rascunhoDoSalvar');

type Rascunho = import('./rascunhoDoSalvar').RascunhoDoSalvar;
type Hook = ReturnType<typeof useRascunhoDoSalvar>;

const INICIAL: Rascunho = {
  nome: 'Treino A', comentario: '', esforco: null, resultado: 'PARCIAL', diaDoInicio: '2026-11-30', horaDoInicio: '', minutos: '',
  midias: [], manteveDuracao: false,
};
const FOTO = { id: 'm1', tipo: 'FOTO' as const, uri: 'file://ficticia.jpg', tamanho: 900, duracaoSegundos: null, arquivo: null };

function montar(chave: string) {
  const visto: { hook: Hook | null } = { hook: null };
  function Sonda() {
    visto.hook = useRascunhoDoSalvar(chave, () => INICIAL);
    return null;
  }
  Renderer.act(() => {
    Renderer.create(React.createElement(Sonda));
  });
  return visto;
}

describe('useRascunhoDoSalvar', () => {
  afterEach(() => esquecerRascunho('k'));

  it('a mudança feita depois de um await parte do estado mais recente, sem desfazer o que foi digitado', () => {
    const visto = montar('k');
    // A função de adicionar foto captura o `mudar` (e o formulário) antes do await...
    const mudarAntigo = visto.hook!.mudar;
    // ...o aluno digita enquanto a foto é reduzida...
    Renderer.act(() => visto.hook!.mudar({ comentario: 'Digitado durante a foto' }));
    // ...e a foto chega e é gravada com a versão funcional.
    Renderer.act(() => mudarAntigo((atual) => ({ midias: [...atual.midias, FOTO] })));
    expect(visto.hook!.form.comentario).toBe('Digitado durante a foto');
    expect(visto.hook!.form.midias).toEqual([FOTO]);
    expect(lerRascunho('k')).toEqual(visto.hook!.form);
  });

  it('reabrir a tela encontra o rascunho guardado em memória', () => {
    const primeira = montar('k');
    Renderer.act(() => primeira.hook!.mudar({ nome: 'Outro nome' }));
    expect(montar('k').hook!.form.nome).toBe('Outro nome');
  });
});
