import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  MOVIMENTOS_DA_BIBLIOTECA,
  adicionarItem, aplicarModeloDeMobilidade, AVISO_DO_LINK_INVALIDO, estadoDoVideo, excluirSecaoPedeConfirmacao, itemParaTela,
  mobilidadeParaApi, mobilidadeParaExibir, mobilidadeSemItens, mobilidadeValida, moverItem, moverSecao, normalizarMobilidade, novaSecaoMobilidade, OBSERVACAO_DO_ITEM_MAXIMO,
  removerItem, resumoDaSecao, secaoValida, temAbaMobilidade, TEXTO_DO_VIDEO_ADICIONADO,
} from './mobilidade';

it('normaliza o conteúdo da API com campos nulos e cria uma seção quando vem vazio', () => {
  expect(normalizarMobilidade(null).secoes).toHaveLength(1);
  const c = normalizarMobilidade({ orientacoes: null, secoes: [{ uid: 'a', titulo: null, itens: [{ uid: 'b', nome: 'Lunge', prescricao: null, videoUrl: null }] }] });
  expect(c.orientacoes).toBe('');
  expect(c.secoes[0]).toEqual({ uid: 'a', titulo: '', itens: [{ uid: 'b', nome: 'Lunge', prescricao: '', videoUrl: '', observacao: '' }] });
  // Observação do item (30/11): versão publicada antes do campo não o traz e lê vazia; com texto, o texto.
  const comObs = normalizarMobilidade({ secoes: [{ uid: 'a', itens: [{ uid: 'b', nome: 'X', observacao: 'Sem dor.' }] }] });
  expect(comObs.secoes[0].itens[0].observacao).toBe('Sem dor.');
});

it('sem itens: o plano vazio (a seção em branco do normalizar) sim; um título, um nome ou um vídeo já não', () => {
  expect(mobilidadeSemItens(normalizarMobilidade(null))).toBe(true);
  expect(mobilidadeSemItens(normalizarMobilidade({ orientacoes: 'Só a orientação.', secoes: [] }))).toBe(true);
  expect(mobilidadeSemItens(normalizarMobilidade({ secoes: [{ uid: 'a', titulo: 'Quadril', itens: [] }] }))).toBe(false);
  expect(mobilidadeSemItens(normalizarMobilidade({ secoes: [{ uid: 'a', itens: [{ uid: 'b', nome: '', videoUrl: 'https://youtu.be/x' }] }] }))).toBe(false);
  expect(mobilidadeSemItens(normalizarMobilidade({ secoes: [{ uid: 'a', itens: [{ uid: 'b', nome: 'Lunge' }] }] }))).toBe(false);
});

it('usar modelo troca as seções por uma cópia com uids novos e mantém as orientações do plano', () => {
  const atual = { orientacoes: 'Do plano', secoes: [novaSecaoMobilidade('Antiga')] };
  const modelo = { orientacoes: 'Do modelo', secoes: [{ uid: 'a', titulo: 'Quadril', itens: [{ uid: 'b', nome: 'Lunge', prescricao: '2 x 20s', videoUrl: null }] }] };
  const c = aplicarModeloDeMobilidade(atual, modelo);
  expect(c.orientacoes).toBe('Do plano');
  expect(c.secoes).toHaveLength(1);
  expect(c.secoes[0]).toMatchObject({ titulo: 'Quadril', itens: [{ nome: 'Lunge', prescricao: '2 x 20s', videoUrl: '' }] });
  expect(c.secoes[0].uid).not.toBe('a');
  expect(c.secoes[0].itens[0].uid).not.toBe('b');
});

it('envia texto aparado e vazio como nulo', () => {
  const c = { orientacoes: ' ', secoes: [{ uid: 'a', titulo: ' Alongamentos ', itens: [{ uid: 'b', nome: ' Lunge ', prescricao: '', videoUrl: ' ', observacao: '  ' }] }] };
  expect(mobilidadeParaApi(c)).toEqual({ orientacoes: null, secoes: [{ uid: 'a', titulo: 'Alongamentos', itens: [{ uid: 'b', nome: 'Lunge', prescricao: null, videoUrl: null, observacao: null }] }] });
  c.secoes[0].itens[0].observacao = '  Respire fundo.  ';
  expect(mobilidadeParaApi(c).secoes[0].itens[0].observacao).toBe('Respire fundo.');
});

it('só valida com nome em todo item e link do YouTube quando informado', () => {
  const base = novaSecaoMobilidade('X');
  expect(mobilidadeValida({ orientacoes: '', secoes: [base] })).toBe(false);
  base.itens[0].nome = 'Lunge';
  expect(mobilidadeValida({ orientacoes: '', secoes: [base] })).toBe(true);
  base.itens[0].videoUrl = 'https://exemplo.com/v';
  expect(mobilidadeValida({ orientacoes: '', secoes: [base] })).toBe(false);
  base.itens[0].videoUrl = 'https://youtu.be/abc';
  expect(mobilidadeValida({ orientacoes: '', secoes: [base] })).toBe(true);
  expect(mobilidadeValida({ orientacoes: '', secoes: [] })).toBe(false);
  expect(secaoValida(base)).toBe(true);
  // Seção sem item é recusada pela API ("Seção sem item."): o selo "Corrigir" e o "Salvar modelo" a acusam também.
  expect(secaoValida({ ...base, itens: [] })).toBe(false);
  expect(mobilidadeValida({ orientacoes: '', secoes: [{ ...base, itens: [] }] })).toBe(false);
  expect(secaoValida({ ...base, itens: [...base.itens,{ ...base.itens[0], uid: 'c', nome: ' ' }] })).toBe(false);
  // Observação: opcional, até 300 contados depois de aparar (a regra da API).
  expect(OBSERVACAO_DO_ITEM_MAXIMO).toBe(300);
  base.itens[0].observacao = `  ${'a'.repeat(300)}  `;
  expect(secaoValida(base)).toBe(true);
  base.itens[0].observacao = 'a'.repeat(301);
  expect(secaoValida(base)).toBe(false);
  expect(mobilidadeValida({ orientacoes: '', secoes: [base] })).toBe(false);
});

// Mobilidade no padrão do editor (19/11): vídeo em três estados, mover/excluir seção e item, resumos.
describe('editor de mobilidade', () => {
  const item = (uid: string, nome: string, videoUrl = '') => ({ uid, nome, prescricao: '', videoUrl, observacao: '' });
  const conteudo = () => ({
    orientacoes: '',
    secoes: [
      { uid: 's1', titulo: 'A', itens: [item('a', 'Um'), item('b', 'Dois'), item('c', 'Três')] },
      { uid: 's2', titulo: 'B', itens: [] },
    ],
  });

  it('o vídeo é vazio, válido (YouTube) ou inválido, pela regra de sempre', () => {
    expect(estadoDoVideo('')).toBe('vazio');
    expect(estadoDoVideo('   ')).toBe('vazio');
    expect(estadoDoVideo('https://youtu.be/abc')).toBe('valido');
    expect(estadoDoVideo('https://www.youtube.com/watch?v=abc')).toBe('valido');
    expect(estadoDoVideo('https://exemplo.com/v')).toBe('invalido');
    expect(estadoDoVideo('http://youtu.be/abc')).toBe('invalido');
    expect(TEXTO_DO_VIDEO_ADICIONADO).toBe('Vídeo adicionado');
    expect(AVISO_DO_LINK_INVALIDO).toBe('Link do YouTube inválido');
  });

  it('excluir seção só confirma com itens', () => {
    const c = conteudo();
    expect(excluirSecaoPedeConfirmacao(c.secoes[0])).toBe(true);
    expect(excluirSecaoPedeConfirmacao(c.secoes[1])).toBe(false);
  });

  it('move seção e item de uma casa para outra, sem mexer no resto', () => {
    const c = conteudo();
    expect(moverSecao(c, 0, 1).secoes.map((s) => s.uid)).toEqual(['s2', 's1']);
    expect(moverSecao(c, 0, 5)).toEqual(c);
    const m = moverItem(c, 0, 2, 0);
    expect(m.secoes[0].itens.map((i) => i.uid)).toEqual(['c', 'a', 'b']);
    expect(m.secoes[1]).toBe(c.secoes[1]);
  });

  it('remove e adiciona item na seção certa; o novo volta com o uid para o foco', () => {
    const c = conteudo();
    expect(removerItem(c, 0, 1).secoes[0].itens.map((i) => i.uid)).toEqual(['a', 'c']);
    const { conteudo: depois, uid } = adicionarItem(c, 1);
    expect(depois.secoes[1].itens).toEqual([{ uid, nome: '', prescricao: '', videoUrl: '', observacao: '' }]);
    expect(depois.secoes[0]).toBe(c.secoes[0]);
  });

  it('resumo da seção na lista', () => {
    expect(resumoDaSecao(conteudo().secoes[0])).toBe('3 itens: Um, Dois, Três');
    expect(resumoDaSecao({ uid: 'x', titulo: '', itens: [item('a', ' ')] })).toBe('1 item');
    expect(resumoDaSecao(conteudo().secoes[1])).toBe('Nenhum item');
  });
});

describe('mobilidade do aluno', () => {
  const versao = { id: 'v', planoId: 'p', numero: 1, titulo: 'M', inicio: null, fim: null, publicadoEm: '2026-10-01T10:00:00Z', conteudo: { orientacoes: null, secoes: [] } };

  it('a aba só existe quando há mobilidade publicada, a vigente ou a da pasta escolhida', () => {
    expect(temAbaMobilidade(null, null)).toBe(false);
    expect(temAbaMobilidade(versao, null)).toBe(true);
    expect(temAbaMobilidade(null, { mobilidade: versao })).toBe(true);
    expect(temAbaMobilidade(null, { mobilidade: null })).toBe(false);
    expect(temAbaMobilidade(null, {})).toBe(false); // sem o campo
  });

  it('com pasta escolhida mostra a dela (ou nada), nunca a vigente', () => {
    expect(mobilidadeParaExibir(versao, null)).toBe(versao);
    expect(mobilidadeParaExibir(versao, { mobilidade: null })).toBeNull();
    expect(mobilidadeParaExibir(null, { mobilidade: versao })).toBe(versao);
  });

  it('item sem prescrição mostra "—" e só link de vídeo válido vira botão', () => {
    expect(itemParaTela({ uid: 'a', nome: 'Gato e vaca', prescricao: null, videoUrl: null })).toEqual({ nome: 'Gato e vaca', prescricao: '—', observacao: null, video: null });
    expect(itemParaTela({ uid: 'a', nome: 'X', prescricao: ' ', videoUrl: 'https://exemplo.com/v' }).video).toBeNull();
    expect(itemParaTela({ uid: 'a', nome: 'X', prescricao: '2 x 20s', videoUrl: 'https://youtu.be/tsGPYSQbZx4' })).toEqual({ nome: 'X', prescricao: '2 x 20s', observacao: null, video: 'https://youtu.be/tsGPYSQbZx4' });
  });

  it('a observação aparece só com texto (vazia ou ausente, nada)', () => {
    expect(itemParaTela({ uid: 'a', nome: 'X', prescricao: null, videoUrl: null, observacao: '  Sem dor.  ' }).observacao).toBe('Sem dor.');
    expect(itemParaTela({ uid: 'a', nome: 'X', prescricao: null, videoUrl: null, observacao: '  ' }).observacao).toBeNull();
    expect(itemParaTela({ uid: 'a', nome: 'X', prescricao: null, videoUrl: null, observacao: null }).observacao).toBeNull();
  });
});

it('os movimentos oferecidos são os que a API classifica', () => {
  const api = JSON.parse(readFileSync(resolve(__dirname, '../../../api/src/main/resources/regioes/classificacao.json'), 'utf8')) as { mobilidade: Record<string, unknown> };
  expect([...MOVIMENTOS_DA_BIBLIOTECA].sort()).toEqual(Object.keys(api.mobilidade).sort());
});
