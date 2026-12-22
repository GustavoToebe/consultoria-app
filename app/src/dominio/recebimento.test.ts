import { estadoDasFormas } from './formasDeRecebimento';
import {
  AREA_DAS_TRES_COLUNAS_NAS_CONFIGURACOES, arranjoDoRecebimento, avisoDoCelular, avisoDosLinksDeInteressados, colunasDaInfinitePay, descricaoDasIntegracoes, cobrancaDeExemplo, FALTA_A_CHAVE_PIX, FALTA_A_INFINITETAG, faltaNaInfinitePay, faltaNoPix,
  previaNaPlataforma, salvarEmSequencia, secoesLadoALado, textoDoResultado, type SecaoDoSalvar,
} from './recebimento';

const comInfinitePay = { naInstalacao: true, configurada: true };
const semOt = { naInstalacao: false, ativa: false };

describe('arranjoDoRecebimento', () => {
  it('três colunas da faixa larga em diante; abaixo, uma coluna', () => {
    expect(arranjoDoRecebimento('compacta', 342).tresColunas).toBe(false);
    expect(arranjoDoRecebimento('normal', 1500).tresColunas).toBe(false);
    expect(arranjoDoRecebimento('larga', 1552).tresColunas).toBe(true);
    expect(arranjoDoRecebimento('ultralarga', 3344).tresColunas).toBe(true);
  });

  it('as integrações só recolhem abaixo da faixa normal (1024 px de área)', () => {
    expect(arranjoDoRecebimento('compacta', 976).integracoesRecolhem).toBe(true);
    expect(arranjoDoRecebimento('normal', 976).integracoesRecolhem).toBe(false);
    expect(arranjoDoRecebimento('larga', 1552).integracoesRecolhem).toBe(false);
  });

  it('InfinitePay e Kiwify lado a lado quando a coluna das integrações comporta dois cartões de 480 e o vão', () => {
    // Uma coluna: a das integrações é a largura toda (984 = 2 × 480 + 24).
    expect(arranjoDoRecebimento('normal', 983).integracoesLadoALado).toBe(false);
    expect(arranjoDoRecebimento('normal', 984).integracoesLadoALado).toBe(true);
    // Três colunas: tira 480 + 400 + 2 × 24 (1912 de largura útil dá 984 para as integrações).
    expect(arranjoDoRecebimento('larga', 1911).integracoesLadoALado).toBe(false);
    expect(arranjoDoRecebimento('larga', 1912).integracoesLadoALado).toBe(true);
  });

  it('com "Largura do conteúdo" Limitada (1800) na ultralarga: três colunas e os cartões um embaixo do outro', () => {
    expect(arranjoDoRecebimento('ultralarga', 1800)).toEqual({ tresColunas: true, integracoesRecolhem: false, integracoesLadoALado: false });
  });

  it('antes da medida (largura 0, compacta): uma coluna, recolhida, nada lado a lado', () => {
    expect(arranjoDoRecebimento('compacta', 0)).toEqual({ tresColunas: false, integracoesRecolhem: true, integracoesLadoALado: false });
  });

  it('dentro de Configurações (07/12): três colunas pela largura útil que cabe 480 + 380 + 400 + os vãos, não pela faixa', () => {
    expect(AREA_DAS_TRES_COLUNAS_NAS_CONFIGURACOES).toBe(1308);
    // 1280 de janela (708 de área ao lado do menu e da lista) e logo abaixo do limiar: uma coluna.
    expect(arranjoDoRecebimento('compacta', 708, 'configuracoes').tresColunas).toBe(false);
    expect(arranjoDoRecebimento('normal', 1307, 'configuracoes').tresColunas).toBe(false);
    // 1920 de janela (1348, faixa normal) e 2560 (1988, larga): três colunas; as integrações ficam com 420 e 1080.
    expect(arranjoDoRecebimento('normal', 1348, 'configuracoes')).toEqual({ tresColunas: true, integracoesRecolhem: false, integracoesLadoALado: false });
    expect(arranjoDoRecebimento('larga', 1988, 'configuracoes')).toEqual({ tresColunas: true, integracoesRecolhem: false, integracoesLadoALado: true });
    // Sem medida, nunca três colunas.
    expect(arranjoDoRecebimento('compacta', 0, 'configuracoes').tresColunas).toBe(false);
  });
});

// Sem faixa vazia por dentro dos cartões (08/12): nas três colunas o corpo do cartão abre em colunas pela largura MEDIDA dele.
describe('seções do cartão lado a lado', () => {
  it('nas três colunas, a partir de 880 px de corpo (duas seções de pelo menos ~430); abaixo, uma embaixo da outra', () => {
    expect(secoesLadoALado(0, true)).toBe(false);
    // Cartão da coluna do meio em 1920 (704 de coluna) e o de 480 das integrações lado a lado: uma seção por linha.
    expect(secoesLadoALado(654, true)).toBe(false);
    expect(secoesLadoALado(879, true)).toBe(false);
    expect(secoesLadoALado(880, true)).toBe(true);
    // 2560 (meio de ~1300) e 3440 (~2130).
    expect(secoesLadoALado(1250, true)).toBe(true);
  });

  it('na coluna única (1280, 1366) nada abre, mesmo com o corpo largo (D6)', () => {
    expect(secoesLadoALado(1200, false)).toBe(false);
    expect(colunasDaInfinitePay(1200, false)).toBe(1);
    expect(colunasDaInfinitePay(2000, false)).toBe(1);
  });

  it('InfinitePay: 1 coluna, 2 (conta | parcelamento) ou 3 (InfiniteTag | API Key | parcelamento)', () => {
    expect(colunasDaInfinitePay(0, true)).toBe(1);
    expect(colunasDaInfinitePay(430, true)).toBe(1);
    expect(colunasDaInfinitePay(879, true)).toBe(1);
    expect(colunasDaInfinitePay(880, true)).toBe(2);
    expect(colunasDaInfinitePay(1399, true)).toBe(2);
    expect(colunasDaInfinitePay(1400, true)).toBe(3);
    expect(colunasDaInfinitePay(2110, true)).toBe(3);
  });
});

describe('descricaoDasIntegracoes', () => {
  it('cita só as integrações que aparecem e só fala do Overtraining Pay com ele na instalação', () => {
    const d = (infinitePay: boolean, kiwify: boolean, overtrainingPay: boolean) => descricaoDasIntegracoes({ infinitePay, kiwify, overtrainingPay });
    expect(d(true, true, true)).toBe('InfinitePay e Kiwify para quem recebe fora do Overtraining Pay.');
    expect(d(true, false, true)).toBe('InfinitePay para quem recebe fora do Overtraining Pay.');
    expect(d(false, true, true)).toBe('Kiwify para quem recebe fora do Overtraining Pay.');
    expect(d(true, true, false)).toBe('Receba pela sua conta na InfinitePay e na Kiwify.');
    expect(d(true, false, false)).toBe('Receba pela sua conta na InfinitePay.');
    expect(d(false, true, false)).toBe('Receba pela sua conta na Kiwify.');
    expect(d(false, false, true)).toBeNull();
    expect(d(false, false, false)).toBeNull();
  });

  it('com a Kiwify desligada, a frase não cita a Kiwify', () => {
    for (const ot of [true, false]) expect(descricaoDasIntegracoes({ infinitePay: true, kiwify: false, overtrainingPay: ot })).not.toMatch(/Kiwify/);
  });
});

describe('recebimento', () => {
  it('na web a prévia é a de sempre; no iPhone e no Android com as chaves desligadas, nenhum botão nem frase', () => {
    const estado = { ...estadoDasFormas(null), infinitePay: true };
    const web = previaNaPlataforma(estado, comInfinitePay, semOt, 'web', {});
    expect(web.modo).toBe('botao');
    expect(web.botoes).toEqual(['Pagar']);
    for (const p of ['ios', 'android'] as const) {
      const celular = previaNaPlataforma(estado, comInfinitePay, semOt, p, {});
      expect(celular).toEqual(expect.objectContaining({ modo: 'informar', botoes: [], combinar: null }));
    }
  });

  it('no iPhone com a chave da loja ligada a prévia volta a ter os botões; só o Manual combina', () => {
    const estado = { ...estadoDasFormas(null), infinitePay: true };
    expect(previaNaPlataforma(estado, comInfinitePay, semOt, 'ios', { pagarNoIos: true }).botoes).toEqual(['Pagar']);
    const soManual = { ...estado, infinitePay: false };
    const r = previaNaPlataforma(soManual, comInfinitePay, semOt, 'web', {});
    expect(r.modo).toBe('combinar');
    expect(r.combinar).toMatch(/combinar a forma de pagamento/);
  });

  it('o aviso do celular cita só a loja desligada', () => {
    expect(avisoDoCelular({})).toBe('No app do iPhone e do Android: só valor e vencimento, sem botão (regra das lojas).');
    expect(avisoDoCelular({ pagarNoIos: true })).toBe('No app do Android: só valor e vencimento, sem botão (regra das lojas).');
    expect(avisoDoCelular({ pagarNoIos: true, pagarNoAndroid: true })).toBeNull();
  });

  it('a cobrança de exemplo é do mês, aberta e vence em 5 dias', () => {
    expect(cobrancaDeExemplo('2026-11-28')).toEqual(expect.objectContaining({
      competencia: '2026-11-01', vencimento: '2026-12-03', situacao: 'ABERTA', vencida: false, tipo: 'MENSALIDADE',
    }));
  });

  it('o selo do que falta: InfiniteTag e chave Pix, só com a forma ligada', () => {
    expect(faltaNaInfinitePay(true, false)).toBe(FALTA_A_INFINITETAG);
    expect(faltaNaInfinitePay(true, undefined)).toBeNull();
    expect(faltaNaInfinitePay(false, false)).toBeNull();
    expect(faltaNoPix(true, false)).toBe(FALTA_A_CHAVE_PIX);
    expect(faltaNoPix(true, true)).toBeNull();
  });
});

function secao(id: string, valida: boolean, resultado: 'salvo' | 'erro' | 'recarregado', ordem: string[]): SecaoDoSalvar & { focos: boolean[] } {
  const focos: boolean[] = [];
  return {
    id, rotulo: id, focos,
    validar: (focar) => { focos.push(focar); return valida; },
    salvar: () => { ordem.push(id); return Promise.resolve(resultado); },
  };
}

describe('salvarEmSequencia', () => {
  it('com um campo inválido nada é enviado e só a primeira seção com erro recebe o foco', async () => {
    const ordem: string[] = [];
    const a = secao('A', true, 'salvo', ordem);
    const b = secao('B', false, 'salvo', ordem);
    const c = secao('C', false, 'salvo', ordem);
    const r = await salvarEmSequencia([a, b, c]);
    expect(ordem).toEqual([]);
    expect(b.focos).toEqual([true]);
    expect(c.focos).toEqual([false]);
    expect(r.map((x) => x.id)).toEqual(['B', 'C']);
    expect(textoDoResultado(r)).toBe('Nada foi salvo. Corrija os campos marcados em: B, C.');
  });

  it('envia na ordem e segue depois de uma falha; o que foi salvo fica', async () => {
    const ordem: string[] = [];
    const r = await salvarEmSequencia([secao('Formas', true, 'salvo', ordem), secao('InfinitePay', true, 'erro', ordem), secao('Kiwify', true, 'recarregado', ordem)]);
    expect(ordem).toEqual(['Formas', 'InfinitePay', 'Kiwify']);
    expect(textoDoResultado(r)).toBe('Salvo: Formas. Não foi possível salvar: InfinitePay. Alterado em outro lugar, mostramos o mais recente: Kiwify.');
  });

  it('seção que rejeita conta como erro; tudo salvo não tem frase', async () => {
    const quebrada: SecaoDoSalvar = { id: 'X', rotulo: 'X', validar: () => true, salvar: () => Promise.reject(new Error('x')) };
    expect(await salvarEmSequencia([quebrada])).toEqual([{ id: 'X', rotulo: 'X', resultado: 'erro' }]);
    expect(textoDoResultado([{ id: 'A', rotulo: 'A', resultado: 'salvo' }])).toBeNull();
  });
});

describe('avisoDosLinksDeInteressados', () => {
  it('sem link em aberto não avisa; com eles, diz quantos e o que acontece com o pagamento', () => {
    expect(avisoDosLinksDeInteressados(0, true)).toBeNull();
    expect(avisoDosLinksDeInteressados(1, true)).toBe('Há 1 link de pagamento de interessado em aberto. Ele é cancelado no app, mas continua pagável na InfinitePay. Se alguém pagar, o app não fica sabendo: avise as pessoas e confira na InfinitePay.');
    expect(avisoDosLinksDeInteressados(3, false)).toBe('Há 3 links de pagamento de interessados em aberto. Eles são cancelados no app, mas continuam pagáveis na InfinitePay. Se alguém pagar, o valor vai para Pagamentos para conferir: avise as pessoas.');
  });
});
