import type { Atualizacao } from '../api/tipos';
import type { CobrancaDoAluno } from '../api/financeiroTipos';
import type { AvisoDeCompromisso } from '../api/agendaTipos';
import type { ContratoDoAlunoResumo } from '../api/contratos';
import { AVISOS_VISIVEIS, avisosDoInicio, ITEM_ANAMNESE, itemDaAtualizacao, itemDoAviso, itemDoAvisoDePausa, itemDoContrato, itemDoPagamento, itemDosNovos, temAvisoDeCompromisso, textoDoAviso } from './paraFazer';

const base = { id: 'a', pastaId: 'p', alunoId: 'x', nomeAluno: null, dataAtualizacao: '2026-10-20', fase: 'AVISO', diasParaData: 3, diasDeAtraso: 0,
  atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1, questionarioVersaoId: 'v', questionarioNome: null, modelo: null, respostas: null,
  enviadaEm: null, feedback: null, versao: 1, resumo: null } as Atualizacao;

describe('anamnese nas pendências', () => {
  it('"Anamnese inicial" com selo neutro', () => {
    expect(ITEM_ANAMNESE).toMatchObject({ titulo: 'Anamnese inicial', selo: { texto: 'Pendente', tipo: 'neutro' }, responder: true });
  });
});

describe('atualização nas pendências', () => {
  it('aberta: selo âmbar curto com a data (quem age é o aluno), sem ano, e o item é a resposta', () => {
    expect(itemDaAtualizacao({ ...base, fase: 'ABERTA' })).toEqual({
      titulo: 'Atualização do período', detalhe: 'Questionário disponível. O rascunho fica salvo neste aparelho.', selo: { texto: 'Até 20/10', tipo: 'atencao' }, responder: true,
    });
    const avisou = itemDaAtualizacao({ ...base, fase: 'ABERTA', atrasoAte: '2026-10-25' });
    expect(avisou.selo?.texto).toBe('Até 25/10');
    expect(avisou.detalhe).toBe('Você avisou que vai responder até 25/10.');
  });

  it('atrasada há mais de um ano mostra desde quando, não os dias (C76)', () => {
    const selo = itemDaAtualizacao({ ...base, fase: 'ATRASADA', diasDeAtraso: 644943 }, '2026-11-02').selo;
    expect(selo?.tipo).toBe('perigo');
    expect(selo?.texto).toMatch(/^Atrasada desde \d{2}\/\d{2}\/\d{4}$/);
    expect(itemDaAtualizacao({ ...base, fase: 'ATRASADA', diasDeAtraso: 400 }, '2026-11-02').selo?.texto).toBe('Atrasada desde 28/09/2025');
  });

  it('atrasada em vermelho', () => {
    expect(itemDaAtualizacao({ ...base, fase: 'ATRASADA', diasDeAtraso: 1 }).selo).toEqual({ texto: 'Atrasada 1 dia', tipo: 'perigo' });
    expect(itemDaAtualizacao({ ...base, fase: 'ATRASADA', diasDeAtraso: 4 }).selo?.texto).toBe('Atrasada 4 dias');
    // Preencheu e não enviou: o detalhe diz, na atrasada e na aberta; enviada não muda.
    expect(itemDaAtualizacao({ ...base, fase: 'ATRASADA', diasDeAtraso: 4 }, undefined, true).detalhe).toBe('Era para 20/10. Suas respostas estão neste aparelho, mas ainda não foram enviadas.');
    expect(itemDaAtualizacao({ ...base, fase: 'ABERTA' }, undefined, true).detalhe).toBe('Suas respostas estão neste aparelho, mas ainda não foram enviadas.');
    expect(itemDaAtualizacao({ ...base, fase: 'ENVIADA' }, undefined, true).detalhe).toBe('Enviada. Aguardando o treinador.');
    expect(itemDaAtualizacao({ ...base, fase: 'ATRASADA', diasDeAtraso: 4 }).detalhe).toBe('Era para 20/10. O rascunho fica salvo neste aparelho.');
  });

  it('enviada (quem espera: neutro) e respondida (verde), com o mesmo título', () => {
    expect(itemDaAtualizacao({ ...base, fase: 'ENVIADA' })).toMatchObject({ titulo: 'Atualização do período', selo: { texto: 'Enviada', tipo: 'neutro' }, responder: false });
    expect(itemDaAtualizacao({ ...base, fase: 'REVISADA' })).toMatchObject({ detalhe: 'Seu treinador respondeu. Toque para ler.', selo: { texto: 'Resposta nova', tipo: 'sucesso' } });
  });

  it('antes da data: sem selo; com nova data avisada, selo âmbar (quem age é o aluno)', () => {
    expect(itemDaAtualizacao(base)).toMatchObject({ detalhe: 'Abre em 3 dias (20/10). Toque para ver as perguntas.', selo: null, responder: false });
    expect(itemDaAtualizacao({ ...base, diasParaData: 1 }).detalhe).toContain('amanhã');
    expect(itemDaAtualizacao({ ...base, atrasoAte: '2026-10-25' }).selo).toEqual({ texto: 'Até 25/10', tipo: 'atencao' });
  });
});

describe('pagamento nas pendências', () => {
  const hoje = '2026-10-20';
  const cobranca = (extra: Partial<CobrancaDoAluno>): CobrancaDoAluno => ({
    id: 'c', competencia: '2026-10-01', vencimento: '2026-10-25', valorCentavos: 15000, situacao: 'ABERTA', vencida: false, forma: null, pagoEm: null, tipo: 'MENSALIDADE', ...extra,
  });
  const semEspaco = (t: string) => t.replace(/ /g, ' ');

  it('sem cobrança em aberto (ou longe de vencer), não há pendência', () => {
    expect(itemDoPagamento([], hoje)).toBeNull();
    expect(itemDoPagamento(null, hoje)).toBeNull();
    expect(itemDoPagamento([cobranca({ vencimento: '2026-11-10' })], hoje)).toBeNull();
  });
  it('vence em até 3 dias: selo âmbar com a data (D11)', () => {
    const item = itemDoPagamento([cobranca({ vencimento: '2026-10-23' })], hoje);
    expect(item).toMatchObject({ titulo: 'Pagamento em aberto', selo: { texto: 'Vence 23/10', tipo: 'atencao' }, responder: false });
    expect(semEspaco(item?.detalhe ?? '')).toBe('R$ 150,00, vence em 23/10.');
  });
  it('vencida (a API decide): selo vermelho com os dias, calmo no texto, e manda falar com o treinador (D6)', () => {
    const item = itemDoPagamento([cobranca({ vencida: true, vencimento: '2026-10-05' })], hoje);
    expect(item?.selo).toEqual({ texto: 'Vencida há 15 dias', tipo: 'perigo' });
    expect(itemDoPagamento([cobranca({ vencida: true, vencimento: '2026-10-19' })], hoje)?.selo?.texto).toBe('Vencida há 1 dia');
    expect(item?.detalhe).toContain('Fale com o seu treinador');
  });
  it('várias: a mais antiga primeiro, com a contagem das outras', () => {
    const item = itemDoPagamento([cobranca({ id: 'b', vencimento: '2026-10-22' }), cobranca({ id: 'a', vencida: true, vencimento: '2026-09-10' })], hoje);
    expect(item?.detalhe).toContain('e mais 1');
    expect(item?.detalhe).toContain('10/09');
  });
  it('celular sem o "Pagar" (informar): só informa, no formato exato, sem frase de chamada', () => {
    const noPrazo = itemDoPagamento([cobranca({ vencimento: '2026-10-23' })], hoje, 'informar');
    expect(semEspaco(noPrazo?.detalhe ?? '')).toBe('Mensalidade de R$ 150,00, vence em 23/10');
    expect(noPrazo?.selo).toEqual({ texto: 'Vence 23/10', tipo: 'atencao' });
    const vencida = itemDoPagamento([cobranca({ vencida: true, vencimento: '2026-10-05' })], hoje, 'informar');
    expect(vencida?.detalhe).toBe('Em aberto desde 05/10');
    expect(vencida?.selo).toEqual({ texto: 'Vencida há 15 dias', tipo: 'perigo' });
    expect(JSON.stringify([noPrazo, vencida])).not.toMatch(/treinador|pagar|pague|link|site/i);
  });
  it('informar com várias: a mais antiga primeiro, com a contagem das outras', () => {
    const item = itemDoPagamento([cobranca({ id: 'b', vencimento: '2026-10-22' }), cobranca({ id: 'a', vencida: true, vencimento: '2026-09-10' })], hoje, 'informar');
    expect(item?.detalhe).toBe('Em aberto desde 10/09 (e mais 1)');
  });
  it('os outros modos seguem como antes', () => {
    const doBotao = itemDoPagamento([cobranca({ vencimento: '2026-10-23' })], hoje, 'botao');
    expect(semEspaco(doBotao?.detalhe ?? '')).toBe('R$ 150,00, vence em 23/10.');
    expect(itemDoPagamento([cobranca({ vencimento: '2026-10-23' })], hoje, 'combinar')).toEqual(doBotao);
  });
  it('não tem botão de pagar nem texto de cobrança por link', () => {
    const item = itemDoPagamento([cobranca({ vencimento: '2026-10-21' })], hoje);
    expect(JSON.stringify(item).toLowerCase()).not.toContain('pagar');
  });
});

describe('aviso de compromisso nas pendências (D12)', () => {
  const hoje = '2026-10-29';
  // 12:00 UTC = 09:00 em Brasília.
  const aviso = (extra: Partial<AvisoDeCompromisso> = {}): AvisoDeCompromisso =>
    ({ id: 'v1', tipo: 'NOVO', inicio: '2026-11-05T12:00:00Z', responsavelNome: 'Ana', ...extra });

  it('as três frases da D12, com data e hora de Brasília', () => {
    expect(textoDoAviso(aviso(), hoje)).toBe('Novo compromisso: 05/11 às 09:00 com Ana');
    expect(textoDoAviso(aviso({ tipo: 'REMARCADO' }), hoje)).toBe('Compromisso remarcado: agora 05/11 às 09:00 com Ana');
    expect(textoDoAviso(aviso({ tipo: 'CANCELADO' }), hoje)).toBe('Compromisso cancelado: 05/11 às 09:00 com Ana');
  });

  it('sem responsável: "com a equipe"', () => {
    expect(textoDoAviso(aviso({ responsavelNome: null }), hoje)).toBe('Novo compromisso: 05/11 às 09:00 com a equipe');
    expect(textoDoAviso(aviso({ tipo: 'REMARCADO', responsavelNome: '  ' }), hoje)).toBe('Compromisso remarcado: agora 05/11 às 09:00 com a equipe');
  });

  it('o ano só entra quando não é o corrente (o de Brasília)', () => {
    expect(textoDoAviso(aviso({ inicio: '2027-01-10T12:00:00Z' }), hoje)).toBe('Novo compromisso: 10/01/2027 às 09:00 com Ana');
    // 01/01/2027 01:00 UTC ainda é 31/12/2026 22:00 em Brasília: sem ano, e a hora é a de Brasília.
    expect(textoDoAviso(aviso({ inicio: '2027-01-01T01:00:00Z' }), hoje)).toBe('Novo compromisso: 31/12 às 22:00 com Ana');
    // Virada: o corrente é 2027, então 2026 leva o ano.
    expect(textoDoAviso(aviso({ inicio: '2026-12-31T12:00:00Z' }), '2027-01-02')).toBe('Novo compromisso: 31/12/2026 às 09:00 com Ana');
  });

  it('o item: frase no título, selo neutro com o tipo, sem botão de responder e com o id para marcar visto', () => {
    expect(itemDoAviso(aviso({ tipo: 'CANCELADO' }), hoje)).toEqual({
      id: 'v1', ids: ['v1'], tipo: 'CANCELADO', titulo: 'Compromisso cancelado: 05/11 às 09:00 com Ana', detalhe: 'Toque para ver seus compromissos.',
      selo: { texto: 'Cancelado', tipo: 'neutro' }, responder: false,
    });
    expect(itemDoAviso(aviso({ tipo: 'REMARCADO' }), hoje).selo).toEqual({ texto: 'Remarcado', tipo: 'neutro' });
    expect(itemDoAviso(aviso(), hoje).selo).toEqual({ texto: 'Novo', tipo: 'neutro' });
  });

  it('mantém a ordem da API (mais novos primeiro) e limita o que aparece', () => {
    const lista = Array.from({ length: 8 }, (_, i) => aviso({ id: `v${i}`, tipo: 'REMARCADO', inicio: `2026-11-0${i + 1}T12:00:00Z` }));
    const { itens, ocultos, total } = avisosDoInicio(lista, hoje);
    expect(itens.map((i) => i.id)).toEqual(['v0', 'v1', 'v2', 'v3', 'v4']);
    expect(itens).toHaveLength(AVISOS_VISIVEIS);
    expect(ocultos).toBe(3);
    expect(total).toBe(8);
  });

  it('N8: vários "novo compromisso" viram um item só, no lugar do primeiro, e contam como uma pendência', () => {
    const lista = [
      aviso({ id: 'n1' }), aviso({ id: 'r1', tipo: 'REMARCADO' }), aviso({ id: 'n2' }), aviso({ id: 'n3' }), aviso({ id: 'n4' }),
      aviso({ id: 'c1', tipo: 'CANCELADO' }),
    ];
    const { itens, ocultos, total } = avisosDoInicio(lista, hoje);
    expect(itens.map((i) => i.titulo)).toEqual([
      '4 compromissos novos',
      'Compromisso remarcado: agora 05/11 às 09:00 com Ana',
      'Compromisso cancelado: 05/11 às 09:00 com Ana',
    ]);
    expect(itens[0].ids).toEqual(['n1', 'n2', 'n3', 'n4']);
    expect(itens[0].selo).toEqual({ texto: 'Novo', tipo: 'neutro' });
    expect(total).toBe(3);
    expect(ocultos).toBe(0);
    expect(itemDosNovos([aviso({ id: 'a' }), aviso({ id: 'b' })]).titulo).toBe('2 compromissos novos');
  });

  it('N8: um "novo" sozinho mantém a frase completa', () => {
    const { itens, total } = avisosDoInicio([aviso({ id: 'n1' }), aviso({ id: 'r1', tipo: 'REMARCADO' })], hoje);
    expect(itens[0].titulo).toBe('Novo compromisso: 05/11 às 09:00 com Ana');
    expect(itens[0].ids).toEqual(['n1']);
    expect(total).toBe(2);
  });

  it('sem aviso, nulo ou lista vazia: nada e sem ponto; id repetido e data inválida não entram', () => {
    expect(avisosDoInicio(null, hoje)).toEqual({ itens: [], ocultos: 0, total: 0 });
    expect(avisosDoInicio(undefined, hoje).total).toBe(0);
    expect(avisosDoInicio([], hoje).total).toBe(0);
    expect(avisosDoInicio([aviso(), aviso(), aviso({ id: 'v2', inicio: 'x' })], hoje).total).toBe(1);
    expect(temAvisoDeCompromisso(null)).toBe(false);
    expect(temAvisoDeCompromisso([])).toBe(false);
    expect(temAvisoDeCompromisso([aviso({ inicio: 'x' })])).toBe(false);
    expect(temAvisoDeCompromisso([aviso()])).toBe(true);
  });
});

describe('contrato para assinar nas pendências', () => {
  const contrato = (parcial: Partial<ContratoDoAlunoResumo>): ContratoDoAlunoResumo => ({
    id: 'c1', titulo: 'Contrato de prestação de serviços', origem: 'MODELO', signatario: 'ALUNO', situacao: 'PENDENTE', prazoAte: null, vencido: false,
    geradoEm: '2026-11-20T12:00:00Z', assinadoEm: null, ...parcial,
  });

  it('sem pendente (nada, só assinado ou lista ausente): sem item', () => {
    expect(itemDoContrato([])).toBeNull();
    expect(itemDoContrato(null)).toBeNull();
    expect(itemDoContrato([contrato({ situacao: 'ASSINADO', assinadoEm: '2026-11-21T12:00:00Z' })])).toBeNull();
  });

  it('um sem prazo: "Para assinar" e o link da tela', () => {
    expect(itemDoContrato([contrato({})])).toEqual({
      titulo: 'Assinar contrato', detalhe: 'Contrato de prestação de serviços', selo: { texto: 'Para assinar', tipo: 'atencao' },
      responder: false, href: '/aluno/contrato/c1',
    });
  });

  it('com prazo: "Até dd/mm" (dia de Brasília); vencido: "Prazo terminou"', () => {
    expect(itemDoContrato([contrato({ prazoAte: '2026-11-30T02:59:59Z' })])?.selo).toEqual({ texto: 'Até 29/11', tipo: 'atencao' });
    expect(itemDoContrato([contrato({ prazoAte: '2026-11-10T02:59:59Z', vencido: true })])?.selo).toEqual({ texto: 'Prazo terminou', tipo: 'perigo' });
  });

  it('dois ou mais viram um item, do mais urgente: vencido, depois menor prazo, depois o mais antigo', () => {
    const lista = [
      contrato({ id: 'antigo', titulo: 'Antigo', geradoEm: '2026-11-01T12:00:00Z' }),
      contrato({ id: 'longe', titulo: 'Longe', prazoAte: '2026-12-20T02:59:59Z' }),
      contrato({ id: 'perto', titulo: 'Perto', prazoAte: '2026-12-01T02:59:59Z' }),
    ];
    const item = itemDoContrato(lista);
    expect(item).toMatchObject({ titulo: 'Assinar 3 contratos', detalhe: 'Perto e mais 2', href: '/aluno/contrato/perto' });
    expect(itemDoContrato([...lista, contrato({ id: 'venc', titulo: 'Vencido', prazoAte: '2026-12-30T02:59:59Z', vencido: true })])?.href).toBe('/aluno/contrato/venc');
    expect(itemDoContrato(lista.filter((c) => !c.prazoAte).concat(contrato({ id: 'novo', geradoEm: '2026-11-25T12:00:00Z' })))?.href).toBe('/aluno/contrato/antigo');
  });

  it('o id vai codificado no endereço', () => {
    expect(itemDoContrato([contrato({ id: 'a/b?c' })])?.href).toBe('/aluno/contrato/a%2Fb%3Fc');
  });
});

describe('aviso prévio da pausa nas pendências', () => {
  it('sem aviso, nada', () => {
    expect(itemDoAvisoDePausa(null)).toBeNull();
    expect(itemDoAvisoDePausa(undefined)).toBeNull();
  });

  it('o texto do aviso no detalhe e o selo âmbar com a data (ou "Pausa hoje")', () => {
    expect(itemDoAvisoDePausa({ pausaEm: '2026-10-23', diasRestantes: 3, valorCentavos: 25_000 })).toEqual({
      titulo: 'Pausa do acesso',
      detalhe: 'Seu acesso será pausado em 3 dias se a mensalidade de R$\u00a0250,00 não for paga',
      selo: { texto: 'Pausa em 23/10', tipo: 'atencao' },
      responder: false,
    });
    expect(itemDoAvisoDePausa({ pausaEm: '2026-10-21', diasRestantes: 1, valorCentavos: 25_000 })?.detalhe).toMatch(/em 1 dia se/);
    const hoje = itemDoAvisoDePausa({ pausaEm: '2026-10-20', diasRestantes: 0, valorCentavos: 25_000 });
    expect(hoje?.detalhe).toMatch(/pausado hoje se/);
    expect(hoje?.selo).toEqual({ texto: 'Pausa hoje', tipo: 'atencao' });
  });
});
