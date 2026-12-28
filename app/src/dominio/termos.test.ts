import { blocosDoTexto, linhaDaVersao, partesDaVersao, secaoAtiva, secoesDoDocumento, trechosDaLinha } from './termos';

test('seções numeradas viram o índice, na ordem, com id prefixado pelo documento', () => {
  const texto = '## 1. O que é este aplicativo\nTexto.\n\n## 2. Sua conta\n- Item\n\n## 8. Contato\n- **Consultoria:** X';
  expect(secoesDoDocumento('TERMO_USO', texto)).toEqual([
    { id: 'termo_uso-secao-1', rotulo: '1. O que é este aplicativo' },
    { id: 'termo_uso-secao-2', rotulo: '2. Sua conta' },
    { id: 'termo_uso-secao-3', rotulo: '8. Contato' },
  ]);
  expect(secoesDoDocumento('AVISO_PRIVACIDADE', 'Só parágrafo.')).toEqual([]);
});

test('linha da versão: com o aceite diz a data de Brasília; sem ele, só a versão', () => {
  expect(linhaDaVersao('2026-10-26', '2026-11-28T14:00:00Z')).toBe('Versão de 26/10/2026 · aceita por você em 28/11/2026');
  // 01h UTC do dia 29 ainda é dia 28 em Brasília.
  expect(linhaDaVersao('2026-10-26', '2026-11-29T01:00:00Z')).toBe('Versão de 26/10/2026 · aceita por você em 28/11/2026');
  expect(linhaDaVersao('2026-10-26', null)).toBe('Versão de 26/10/2026');
  expect(linhaDaVersao('2026-10-26', 'lixo')).toBe('Versão de 26/10/2026');
});

describe('seção ativa do índice (linha em 30% da altura da tela, que desce até a base no fim)', () => {
  // Janela de 1000: a linha fica em 300. Topos dos títulos em relação ao topo da janela.
  const TOPO = { rolado: 0, falta: 5000 };
  const MEIO = { rolado: 2000, falta: 3000 };
  const FIM = { rolado: 5000, falta: 0 };
  test('no topo da página, a primeira, mesmo com o título 2 já acima da linha (introdução curta)', () => {
    expect(secaoAtiva([120, 250, 1300], 1000, TOPO, null)).toBe(0);
    expect(secaoAtiva([], 1000, MEIO, null)).toBe(0);
  });
  test('no meio, a última cujo título passou da linha; nenhum passou, a primeira', () => {
    expect(secaoAtiva([-500, 120, 290, 700], 1000, MEIO, null)).toBe(2);
    expect(secaoAtiva([-500, 120, 301, 700], 1000, MEIO, null)).toBe(1);
    expect(secaoAtiva([420, 800], 1000, MEIO, null)).toBe(0);
  });
  test('título exatamente em 30% conta como passado', () => {
    expect(secaoAtiva([0, 300, 900], 1000, MEIO, null)).toBe(1);
  });
  test('no fim da página, a última, mesmo com o título abaixo da linha', () => {
    expect(secaoAtiva([-900, -100, 650], 1000, FIM, null)).toBe(2);
  });
  test('na última tela, cada seção curta tem a vez dela, sem pular para a última', () => {
    // Documento de 3000 px numa janela de 1000 (2000 de rolagem), com quatro títulos na última tela.
    const titulos = [0, 900, 2100, 2300, 2500, 2800];
    const vistas: number[] = [];
    for (let rolado = 0; rolado <= 2000; rolado += 10) {
      const i = secaoAtiva(titulos.map((t) => t - rolado), 1000, { rolado, falta: 2000 - rolado }, null);
      if (vistas.at(-1) !== i) vistas.push(i);
    }
    expect(vistas).toEqual([0, 1, 2, 3, 4, 5]);
  });
  test('página que rola menos que a altura da tela: começa na primeira e passa por todas', () => {
    const titulos = [100, 400, 700, 1000];
    const vistas: number[] = [];
    for (let rolado = 0; rolado <= 200; rolado += 2) {
      const i = secaoAtiva(titulos.map((t) => t - rolado), 1000, { rolado, falta: 200 - rolado }, null);
      if (vistas.at(-1) !== i) vistas.push(i);
    }
    expect(vistas).toEqual([0, 1, 2, 3]);
  });
  test('página curta: no começo da rolagem, o título que passou dos 30% é o ativo, não o seguinte', () => {
    // O Termo de uso em 1920 x 1080 (336 px de rolagem), com o título 2 em 28% da altura.
    const titulos = [130, 413, 611, 785, 907, 1055, 1177, 1273];
    expect(secaoAtiva(titulos.map((t) => t - 111), 1080, { rolado: 111, falta: 225 }, null)).toBe(1);
  });
  test('o item tocado vale na hora, no topo e no fim, até quem chama esquecer o toque (rolagem manual)', () => {
    expect(secaoAtiva([420, 800, 1300], 1000, TOPO, 2)).toBe(2);
    expect(secaoAtiva([-900, -100, 650], 1000, FIM, 0)).toBe(0);
    expect(secaoAtiva([-900, -100, 650], 1000, FIM, null)).toBe(2);
    // Toque fora da lista (o documento trocou) é ignorado.
    expect(secaoAtiva([-50, 800], 1000, MEIO, 5)).toBe(0);
  });
});

test('partes da versão: a mesma data de Brasília em linhas separadas; sem aceite, nulo', () => {
  expect(partesDaVersao('2026-10-26', '2026-11-29T01:00:00Z')).toEqual({ versao: 'Versão de 26/10/2026', aceite: 'Aceita por você em 28/11/2026' });
  expect(partesDaVersao('2026-10-26', undefined)).toEqual({ versao: 'Versão de 26/10/2026', aceite: null });
});

test('negrito entre ** vira trecho separado', () => {
  expect(trechosDaLinha('Dados no **Canadá** hoje')).toEqual([
    { texto: 'Dados no ', negrito: false },
    { texto: 'Canadá', negrito: true },
    { texto: ' hoje', negrito: false },
  ]);
  expect(trechosDaLinha('')).toEqual([]);
});

test('divide em seções, itens e parágrafos, juntando linhas seguidas', () => {
  const blocos = blocosDoTexto('RASCUNHO\nainda sem revisão\n\n## 1. Quem\n- **Controladora:** a consultoria\n- Operadora\n\nFim.');
  expect(blocos.map((b) => b.tipo)).toEqual(['paragrafo', 'secao', 'item', 'item', 'paragrafo']);
  expect(blocos[0]).toEqual({ tipo: 'paragrafo', trechos: [{ texto: 'RASCUNHO ainda sem revisão', negrito: false }] });
  expect(blocos[2]).toEqual({
    tipo: 'item',
    trechos: [{ texto: 'Controladora:', negrito: true }, { texto: ' a consultoria', negrito: false }],
  });
});

test('texto vazio não gera blocos', () => {
  expect(blocosDoTexto('')).toEqual([]);
});

test('linha recuada depois de um item continua o item', () => {
  const blocos = blocosDoTexto('- Você é responsável. Se achar que alguém usou a conta, avise e\n  troque a senha.\n- Outro item\nParágrafo.');
  expect(blocos.map((b) => b.tipo)).toEqual(['item', 'item', 'paragrafo']);
  expect(blocos[0].trechos[0].texto).toBe('Você é responsável. Se achar que alguém usou a conta, avise e troque a senha.');
});
