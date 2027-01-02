import { expect, test, type Page } from '@playwright/test';

import type { MensagemDaConversa } from '../src/api/tipos';
import { fixarHoje } from './aluno';
import { json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR } from './api-falsa';
import { ANA, PERMISSOES_DAS_MENSAGENS, servidorDeConversas } from './sem-faixa-vazia/dados-b/mensagens';

/**
 * Arquivo nas conversas (Mensagens, T-003): o balão de foto, documento, o que está chegando e o que não subiu. API e bucket
 * simulados, só dados fictícios. O envio entra pelo botão + (T-006) e é testado junto com ele.
 * `E2E_CAPTURAS=<pasta>` grava as capturas.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

// O host que a CSP de teste (`deploy-local/Caddyfile`) libera.
const BUCKET = 'https://bucket.exemplo.invalid';
const NOME = 'avaliacao-ficticia-com-um-nome-bem-comprido-para-quebrar.pdf';
const PIXEL = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const mensagem = (n: number, parte: Partial<MensagemDaConversa>): MensagemDaConversa => ({
  id: `e0000000-0000-4000-8000-${String(n).padStart(12, '0')}`, idDoAparelho: null, origem: 'CONTATO', tipo: 'DOCUMENTO', situacao: 'RECEBIDA', motivo: null,
  texto: null, autorId: null, autorNome: null, respondeA: null, importada: false, enviadaEm: `2026-10-19T14:${String(n).padStart(2, '0')}:00Z`, editadaEm: null, apagadaEm: null, ...parte,
});
const arquivo = (tipoMime: string, nome: string | null, pronta = true) => ({ conversaId: ANA.id, tipoMime, bytes: 1_310_720, nome, pronta });

const MENSAGENS: MensagemDaConversa[] = [
  mensagem(1, { tipo: 'IMAGEM', texto: 'Foto fictícia do prato', midia: arquivo('image/png', null) }),
  mensagem(2, { midia: arquivo('application/pdf', NOME) }),
  mensagem(3, { tipo: 'VIDEO', midia: arquivo('video/mp4', null, false) }),
  mensagem(4, { origem: 'APP', situacao: 'NAO_ENVIADA', motivo: 'SEM_ARQUIVO', midia: arquivo('application/pdf', 'plano.pdf', false) }),
];

async function abrirAna(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 768 });
  await fixarHoje(page);
  const rota = (n: number, caminho: string) => ({
    [`GET /whatsapp/conversas/${ANA.id}/mensagens/${MENSAGENS[n].id}/midia`]: (_p: unknown, route: Parameters<typeof json>[0]) => json(route, { url: `${BUCKET}/${caminho}`, expiraEm: '2026-10-19T15:05:00Z' }),
  });
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, ...PERMISSOES_DAS_MENSAGENS], whatsappConversasHabilitado: true })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    ...servidorDeConversas({ mensagens: { [ANA.id]: MENSAGENS } }).rotas,
    ...rota(0, 'foto'),
    ...rota(1, 'documento'),
  });
  // Depois do `simularApi`, que aborta todo host de fora: no Playwright o último `route` vence.
  await page.route(`${BUCKET}/**`, (route) => route.fulfill(route.request().url().endsWith('/foto')
    ? { contentType: 'image/png', headers: { 'access-control-allow-origin': '*' }, body: PIXEL }
    : { contentType: 'application/pdf', headers: { 'content-disposition': 'attachment; filename="documento.pdf"' }, body: '%PDF-1.4' }));
  await page.goto('/treinador/mensagens');
  await page.getByRole('list', { name: 'Conversas' }).getByRole('button', { name: /^Ana Fictícia/ }).click();
  return api;
}

for (const largura of [390, 1366]) {
  test(`${largura} px: o arquivo só é buscado no toque, e o que falhou não se reenvia`, async ({ page }) => {
    const api = await abrirAna(page, largura);
    const conversa = page.getByTestId('mensagens-da-conversa');
    await expect(conversa.getByText('Chegando')).toBeVisible();
    await expect(conversa.getByText('O arquivo não chegou ao servidor. Envie de novo.')).toBeVisible();
    await expect(conversa.getByRole('button', { name: 'Tentar de novo' })).toHaveCount(0);
    await expect(conversa.getByText(NOME)).toBeVisible();
    await expect(conversa.getByText('1,3 MB').first()).toBeVisible();
    const buscados = () => api.pedidos.filter((p) => p.caminho.endsWith('/midia')).length;
    expect(buscados()).toBe(0);

    await conversa.getByRole('button', { name: 'Ver foto' }).click();
    await expect(conversa.getByRole('img', { name: 'Foto da conversa' })).toBeVisible();
    const baixado = page.waitForEvent('download');
    await conversa.getByRole('button', { name: 'Baixar' }).click();
    await baixado;
    expect(buscados()).toBe(2);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(page.url()).toMatch(/\/treinador\/mensagens$/);
    expect(api.errosDaPagina).toEqual([]);
    if (process.env.E2E_CAPTURAS) await page.screenshot({ path: `${process.env.E2E_CAPTURAS}/midia-${largura}.png` });
  });
}
