import { devoRepetir, emTroca, entrarNaTroca, esperaDaTentativa, inscreverNaTroca, PRAZO_DA_TROCA_MS, temChaveDeIdempotencia, type Falha } from './repetirNaTroca';

const falha = (f: Partial<Falha>): Falha => ({
  metodo: 'GET', status: 502, prazoEsgotado: false, temCorpoJson: false, temChaveDeIdempotencia: false, tentativas: 1, decorridoMs: 0, ...f,
});

describe('repetir na troca de versão da API', () => {
  it('espera 1, 2, 4, 8 s e depois mantém 8 s, com ±20% de sorteio', () => {
    expect([1, 2, 3, 4, 5, 9].map((n) => esperaDaTentativa(n, () => 0.5))).toEqual([1000, 2000, 4000, 8000, 8000, 8000]);
    expect(esperaDaTentativa(1, () => 0)).toBe(800);
    expect(esperaDaTentativa(4, () => 1)).toBe(9600);
  });

  it('503 sem JSON (o proxy sem a API: não repassou) repete em qualquer método', () => {
    for (const metodo of ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']) expect(devoRepetir(falha({ metodo, status: 503 }))).toBe(true);
  });

  it('502 sem JSON (pode ter sido repassado): GET, PUT, DELETE e pedido com chave repetem; POST e PATCH sem chave não', () => {
    for (const metodo of ['GET', 'PUT', 'DELETE']) expect(devoRepetir(falha({ metodo, status: 502 }))).toBe(true);
    expect(devoRepetir(falha({ metodo: 'POST', status: 502 }))).toBe(false);
    expect(devoRepetir(falha({ metodo: 'PATCH', status: 502 }))).toBe(false);
    expect(devoRepetir(falha({ metodo: 'POST', status: 502, temChaveDeIdempotencia: true }))).toBe(true);
    expect(devoRepetir(falha({ metodo: 'PATCH', status: 502, temChaveDeIdempotencia: true }))).toBe(true);
  });

  it('resposta com JSON da API, 504, 500 e 4xx nunca repetem', () => {
    expect(devoRepetir(falha({ status: 503, temCorpoJson: true }))).toBe(false);
    expect(devoRepetir(falha({ status: 502, temCorpoJson: true }))).toBe(false);
    for (const status of [504, 500, 409, 404, 401, 429]) expect(devoRepetir(falha({ status }))).toBe(false);
  });

  it('falha de rede: só GET e pedido com chave repetem', () => {
    expect(devoRepetir(falha({ status: 0, metodo: 'GET' }))).toBe(true);
    expect(devoRepetir(falha({ status: 0, metodo: 'POST', temChaveDeIdempotencia: true }))).toBe(true);
    for (const metodo of ['PUT', 'DELETE', 'POST', 'PATCH']) expect(devoRepetir(falha({ status: 0, metodo }))).toBe(false);
  });

  it('prazo do próprio cliente esgotado nunca repete (o pedido pode estar sendo processado)', () => {
    for (const metodo of ['GET', 'PUT']) expect(devoRepetir(falha({ status: 0, metodo, prazoEsgotado: true }))).toBe(false);
    expect(devoRepetir(falha({ status: 0, metodo: 'POST', temChaveDeIdempotencia: true, prazoEsgotado: true }))).toBe(false);
  });

  it('depois de 2 min não repete mais', () => {
    expect(devoRepetir(falha({ decorridoMs: PRAZO_DA_TROCA_MS - 1 }))).toBe(true);
    expect(devoRepetir(falha({ decorridoMs: PRAZO_DA_TROCA_MS }))).toBe(false);
  });

  it('chave de idempotência: pedidoId ou registros com id do aparelho', () => {
    expect(temChaveDeIdempotencia({ pedidoId: 'abc', valor: 1 })).toBe(true);
    expect(temChaveDeIdempotencia({ registros: [{ id: 'a' }, { id: 'b' }] })).toBe(true);
    expect(temChaveDeIdempotencia({ registros: [{ id: 'a' }, {}] })).toBe(false);
    expect(temChaveDeIdempotencia({ registros: [] })).toBe(false);
    expect(temChaveDeIdempotencia({ id: 'a', inicio: '2026-01-01' })).toBe(false);
    expect(temChaveDeIdempotencia(undefined)).toBe(false);
  });

  it('a troca liga com o primeiro pedido e desliga com o último; sair duas vezes não conta', () => {
    const ouvinte = jest.fn();
    const sair = inscreverNaTroca(ouvinte);
    const a = entrarNaTroca();
    const b = entrarNaTroca();
    expect(emTroca()).toBe(true);
    a();
    a();
    expect(emTroca()).toBe(true);
    b();
    expect(emTroca()).toBe(false);
    expect(ouvinte).toHaveBeenCalledTimes(2);
    sair();
  });
});
