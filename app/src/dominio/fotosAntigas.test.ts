import {
  COMO_FUNCIONAM_AS_FOTOS_ANTIGAS, dataDaFotoParaCampo, dataSugeridaDaFoto, errosDaFotoAntiga, fotoAntigaPronta, perguntaDeSairSemEnviar, POSICOES_AO_ADICIONAR, POSICOES_DA_FOTO_ANTIGA,
  FORMATOS_DAS_FOTOS_ANTIGAS, LIMITE_DAS_FOTOS_ANTIGAS, resumoDoEnvioDasFotosAntigas, rotuloDaPosicaoAntiga, rotuloDoEnvio,
} from './fotosAntigas';

const HOJE = '2026-12-21';

describe('posições das fotos antigas', () => {
  it('têm o mesmo código e o mesmo rótulo do servidor', () => {
    expect(POSICOES_DA_FOTO_ANTIGA.map((p) => p.valor)).toEqual(['FRENTE', 'LADO_ESQUERDO', 'LADO_DIREITO', 'LADO', 'COSTAS', 'LIVRE']);
    expect(rotuloDaPosicaoAntiga('LADO_ESQUERDO')).toBe('Lado esquerdo');
    expect(rotuloDaPosicaoAntiga(null)).toBe('');
  });
  it('a tela oferece as do filtro, na ordem dos blocos', () => {
    expect(POSICOES_AO_ADICIONAR.map((p) => p.rotulo)).toEqual(['Frente', 'Costas', 'Lado direito', 'Lado esquerdo', 'Livre']);
  });
});

describe('dataSugeridaDaFoto', () => {
  it('usa a data do arquivo quando o aparelho a informa', () => {
    expect(dataSugeridaDaFoto(new Date(2025, 2, 9, 12).getTime(), HOJE)).toBe('09/03/2025');
  });
  it('fica vazia sem data, com data inválida, futura ou muito antiga', () => {
    expect(dataSugeridaDaFoto(null, HOJE)).toBe('');
    expect(dataSugeridaDaFoto(undefined, HOJE)).toBe('');
    expect(dataSugeridaDaFoto(0, HOJE)).toBe('');
    expect(dataSugeridaDaFoto(Number.NaN, HOJE)).toBe('');
    expect(dataSugeridaDaFoto(new Date(2027, 0, 5, 12).getTime(), HOJE)).toBe('');
    expect(dataSugeridaDaFoto(new Date(1899, 5, 5, 12).getTime(), HOJE)).toBe('');
  });
});

describe('dataDaFotoParaCampo', () => {
  it('usa o dia lido da foto; data impossível, futura ou ausente fica vazia', () => {
    expect(dataDaFotoParaCampo('2023-02-10', HOJE)).toBe('10/02/2023');
    expect(dataDaFotoParaCampo('2023-02-31', HOJE)).toBe('');
    expect(dataDaFotoParaCampo('2027-01-01', HOJE)).toBe('');
    expect(dataDaFotoParaCampo(null, HOJE)).toBe('');
  });
});

describe('errosDaFotoAntiga', () => {
  it('pede data e posição', () => {
    expect(errosDaFotoAntiga({ data: '', posicao: null }, HOJE)).toEqual({ data: 'Falta a data', posicao: 'Escolha a posição.' });
  });
  it('recusa data inválida, futura e muito antiga; aceita hoje', () => {
    expect(errosDaFotoAntiga({ data: '31/02/2025', posicao: 'FRENTE' }, HOJE).data).toBe('Data inválida.');
    expect(errosDaFotoAntiga({ data: '22/12/2026', posicao: 'FRENTE' }, HOJE).data).toBe('A data não pode ser futura.');
    expect(errosDaFotoAntiga({ data: '31/12/1899', posicao: 'FRENTE' }, HOJE).data).toBe('Data muito antiga.');
    expect(errosDaFotoAntiga({ data: '21/12/2026', posicao: 'COSTAS' }, HOJE)).toEqual({});
  });
  it('fotoAntigaPronta só com os dois campos certos', () => {
    expect(fotoAntigaPronta({ data: '01/06/2024', posicao: 'LIVRE' }, HOJE)).toBe(true);
    expect(fotoAntigaPronta({ data: '01/06/2024', posicao: null }, HOJE)).toBe(false);
  });
});

describe('resumoDoEnvioDasFotosAntigas', () => {
  it('diz quantas entraram', () => {
    expect(resumoDoEnvioDasFotosAntigas(0, 3)).toBe('Nenhuma foto foi enviada.');
    expect(resumoDoEnvioDasFotosAntigas(1, 1)).toBe('1 foto enviada.');
    expect(resumoDoEnvioDasFotosAntigas(3, 3)).toBe('3 fotos enviadas.');
    expect(resumoDoEnvioDasFotosAntigas(2, 5)).toBe('2 de 5 fotos enviadas.');
  });
});

describe('a área de envio e o botão', () => {
  it('o botão conta certo', () => {
    expect([0, 1, 4].map(rotuloDoEnvio)).toEqual(['Enviar fotos', 'Enviar 1 foto', 'Enviar 4 fotos']);
  });
  it('formatos e limite reais; as frases são as quatro pedidas em 23/12', () => {
    expect(`${FORMATOS_DAS_FOTOS_ANTIGAS} · ${LIMITE_DAS_FOTOS_ANTIGAS}`).toBe('JPG, PNG ou HEIC · fotos grandes são reduzidas automaticamente');
    expect(COMO_FUNCIONAM_AS_FOTOS_ANTIGAS).toHaveLength(4);
  });
});

describe('perguntaDeSairSemEnviar', () => {
  it('conta as fotos escolhidas', () => {
    expect(perguntaDeSairSemEnviar(4)).toEqual({
      titulo: 'Sair sem enviar?', mensagem: 'As 4 fotos escolhidas ainda não foram enviadas.', continuar: 'Continuar', sair: 'Descartar fotos',
    });
    expect(perguntaDeSairSemEnviar(1)).toMatchObject({ mensagem: 'A foto escolhida ainda não foi enviada.', sair: 'Descartar foto' });
  });
});
