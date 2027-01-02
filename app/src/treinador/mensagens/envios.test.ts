import { enviarMensagemDoWhatsApp } from '../../api/rotas';
import { donoDaSessao, limparCacheDaSessao } from '../../ui/cacheDaSessao';
import { enviarNaFila } from './envios';

jest.mock('../../api/rotas', () => ({ enviarMensagemDoWhatsApp: jest.fn() }));

const post = jest.mocked(enviarMensagemDoWhatsApp);
const escoar = () => new Promise((ok) => setTimeout(ok, 0));
const envio = (id: string) => ({ idDoAparelho: id, texto: `texto ${id}`, criadoEm: '2026-12-30T12:00:00Z', falhou: false });

it('o que esperava a vez é descartado se a sessão mudou; o da sessão nova sai', async () => {
  let responder: (m: never) => void = () => undefined;
  post.mockReturnValueOnce(new Promise((ok) => { responder = ok; })).mockResolvedValue({} as never);
  donoDaSessao('conta-ficticia-a');
  const terminou = jest.fn();
  enviarNaFila('c1', envio('1'), () => undefined);
  enviarNaFila('c1', envio('2'), terminou);
  await escoar();
  limparCacheDaSessao();
  enviarNaFila('c2', envio('3'), () => undefined);
  responder({} as never);
  await escoar();
  expect(post.mock.calls.map(([, corpo]) => corpo.idDoAparelho)).toEqual(['1', '3']);
  expect(terminou).not.toHaveBeenCalled();
});
