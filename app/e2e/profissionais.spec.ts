import { expect, test, type Page } from '@playwright/test';

import type { CartaoDoProfissional, PerfilProfissional, PerfilPublico, ProfissionaisResposta } from '../src/api/profissionais';
import { erroApi, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';

/**
 * Perfil profissional (E6A): a busca pública, o perfil com "Quero conversar" (consentimento e WhatsApp) e o editor do próprio
 * perfil dentro da Vitrine. Capturas em `E2E_CAPTURAS` (fora do repositório). Só dados fictícios.
 */
test.use({ contextOptions: { reducedMotion: 'reduce' } });

const CAPTURAS = process.env.E2E_CAPTURAS;

async function capturar(page: Page, nome: string) {
  if (CAPTURAS) await page.screenshot({ path: `${CAPTURAS}/profissionais-${nome}.png`, fullPage: true });
}

const CODIGO = 'perfilFicticio_0001';
const CARTAO: CartaoDoProfissional = {
  codigo: CODIGO, nome: 'Profissional Fictício Aurora', especialidades: 'Musculação, Corrida', atendeOnline: true, atendePresencial: true,
  cidade: 'São Fictício', uf: 'PR', precoMensalCentavos: 20000, registroConferidoEm: '2026-12-01', temFoto: false, fotoAtualizadaEm: null,
  consultoria: 'Equipe Aurora',
};
const PUBLICO: PerfilPublico = {
  codigo: CODIGO, nome: CARTAO.nome, apresentacao: 'Acompanho corrida e musculação para quem está começando.',
  formacao: 'Educação Física, instituição fictícia', especialidades: CARTAO.especialidades, atendeOnline: true, atendePresencial: true,
  cidade: CARTAO.cidade, uf: CARTAO.uf, precoMensalCentavos: 20000, avaliacaoInicial: 'Conversa de 30 minutos',
  registroProfissional: 'CREF 000000-G/PR', registroConferidoEm: '2026-12-01', temFoto: false, fotoAtualizadaEm: null, temWhatsapp: true,
  planos: [{ nome: 'Acompanhamento', periodicidade: 'MENSAL', valorCentavos: 20000 }],
  marca: { nome: 'Equipe Aurora', corPrimaria: '#1D4ED8', fonteTitulo: 'PADRAO', temaPadrao: 'CLARO', logoUrl: null },
  codigoDaLoja: 'lojaFicticia_0001',
  textoConsentimento: 'Autorizo enviar meu nome e WhatsApp à consultoria Equipe Aurora para ela entrar em contato comigo.',
};
const lista = (profissionais: CartaoDoProfissional[]): ProfissionaisResposta => ({ profissionais, total: profissionais.length, pagina: 0, tamanho: 24 });

const semRolagemLateral = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

async function abrirPublico(page: Page, caminho: string, { largura = 1280, escuro = false, extra = {} }: { largura?: number; escuro?: boolean; extra?: RespostasApi } = {}) {
  await page.setViewportSize({ width: largura, height: 900 });
  if (escuro) await page.emulateMedia({ colorScheme: 'dark' });
  const api = await simularApi(page, {
    'GET /publico/profissionais': { corpo: lista([CARTAO]) },
    'GET /publico/profissionais/{codigo}': { corpo: PUBLICO },
    'POST /publico/profissionais/{codigo}/interesse': { status: 202, corpo: { mensagem: 'Recebemos seu contato. A equipe vai falar com você pelo WhatsApp.', whatsapp: '(45) 98888-7777' } },
    ...extra,
  });
  await page.goto(caminho);
  return api;
}

for (const largura of [390, 1280]) {
  for (const escuro of [false, true]) {
    const tema = escuro ? 'escuro' : 'claro';
    test(`busca, perfil e "Quero conversar" com consentimento (${largura}px, ${tema})`, async ({ page }) => {
      const { pedidos, naoTratadas, errosDaPagina } = await abrirPublico(page, '/profissionais', { largura, escuro });
      await expect(page.getByRole('heading', { level: 1, name: 'Encontre um profissional' })).toBeVisible();
      // Só o que vai à API pública: o app sempre tenta renovar a sessão (`POST /auth/refresh`) ao abrir.
      const enviados = () => pedidos.filter((p) => p.metodo === 'POST' && p.caminho.startsWith('/publico/'));
      const link = page.getByRole('link', { name: /^Ver perfil de Profissional Fictício Aurora/ });
      await expect(link).toBeVisible();
      await expect(page.getByText(/A partir de R\$\s?200,00 por mês/)).toBeVisible();
      await expect(page.getByText('Registro conferido em 01/12/2026')).toBeVisible();
      await page.getByRole('textbox', { name: 'Cidade' }).fill('sao ficticio');
      await page.getByRole('button', { name: 'Online' }).click();
      await page.getByRole('button', { name: 'Buscar' }).click();
      await expect(page.getByRole('button', { name: 'Limpar filtros' })).toBeVisible();
      await expect.poll(() => pedidos.filter((p) => p.caminho === '/publico/profissionais').at(-1)?.busca.toString())
        .toBe('online=true&cidade=sao+ficticio&pagina=0');
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `busca-${tema}-${largura}`);

      await link.click();
      await expect(page).toHaveURL(new RegExp(`/profissionais/${CODIGO}$`));
      await expect(page.getByRole('heading', { level: 1, name: CARTAO.nome })).toBeVisible();
      await expect(page.getByRole('link', { name: 'Ver página de Equipe Aurora' })).toHaveAttribute('href', '/loja/lojaFicticia_0001');
      // O título segue a regra das páginas públicas ("Tela · de quem"), como a da loja.
      await expect.poll(() => page.title()).toBe(`Profissionais · ${CARTAO.nome}`);
      // O número do profissional não está na página antes do consentimento.
      await expect(page.getByText('98888')).toHaveCount(0);

      await page.getByRole('button', { name: 'Quero conversar' }).click();
      await expect(page.getByText('Informe seu nome.')).toBeVisible();
      await expect(page.getByText('Marque a autorização para enviar.')).toBeVisible();
      await page.getByRole('textbox', { name: 'Seu nome' }).fill('Pessoa Fictícia');
      await page.getByRole('textbox', { name: 'Seu WhatsApp' }).fill('45977776666');
      await page.getByRole('checkbox', { name: PUBLICO.textoConsentimento }).click();
      await expect(page.getByText(/^(Informe seu|Marque a autorização)/)).toHaveCount(0);
      expect(enviados()).toEqual([]);
      await capturar(page, `perfil-${tema}-${largura}`);
      await page.getByRole('button', { name: 'Quero conversar' }).click();
      await expect(page.getByRole('button', { name: 'Abrir WhatsApp' })).toBeVisible();
      await capturar(page, `enviado-${tema}-${largura}`);
      expect(enviados().map((p) => p.corpo)).toEqual([
        { nome: 'Pessoa Fictícia', whatsapp: '(45) 97777-6666', ciencia: true, textoConsentimento: PUBLICO.textoConsentimento },
      ]);
      expect(await semRolagemLateral(page)).toBe(true);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}

test('perfil retirado e chave desligada dão a mesma página não encontrada', async ({ page }) => {
  await abrirPublico(page, `/profissionais/${CODIGO}`, {
    extra: { 'GET /publico/profissionais/{codigo}': erroApi(404, 'NAO_ENCONTRADO', 'Página não encontrada.') },
  });
  await expect(page.getByRole('heading', { level: 1, name: 'Página não encontrada.' })).toBeVisible();
});

const PERFIL: PerfilProfissional = {
  id: 'f0000000-0000-4000-8000-000000000001', codigo: CODIGO, publicado: false, nomePublico: CARTAO.nome, apresentacao: PUBLICO.apresentacao,
  formacao: PUBLICO.formacao, especialidades: CARTAO.especialidades, atendeOnline: true, atendePresencial: false, cidade: null, uf: null,
  precoMensalCentavos: 20000, mostrarPlanos: true, avaliacaoInicial: null, whatsapp: '(45) 98888-7777', registroProfissional: 'CREF 000000-G/PR',
  verificacao: null, temFoto: false, fotoAtualizadaEm: null, versao: 1,
};

for (const largura of [390, 1280]) {
  for (const tema of ['CLARO', 'ESCURO'] as const) {
    test(`editor: salvar, publicar e ver a prévia (${largura}px, ${tema.toLowerCase()})`, async ({ page }) => {
      await page.setViewportSize({ width: largura, height: 900 });
      await page.addInitScript(([id, t]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })), [TREINADOR.id, tema]);
      const { pedidos, naoTratadas, errosDaPagina } = await simularApi(page, {
        ...(await sessao(page, TREINADOR, { permissoes: [...PERMISSOES_TREINADOR, 'VITRINE_LER', 'VITRINE_ALTERAR'], vitrineHabilitada: true })),
        'GET /inscricoes': { corpo: { itens: [], total: 0 } },
        'GET /perfil-profissional': { corpo: PERFIL },
        'GET /perfis-profissionais': { corpo: [PERFIL] },
        'PUT /perfil-profissional': { corpo: { ...PERFIL, cidade: 'São Fictício', versao: 2 } },
        'PUT /perfil-profissional/publicacao': { corpo: { ...PERFIL, cidade: 'São Fictício', publicado: true, versao: 3 } },
        'GET /perfil-profissional/previa': { corpo: PUBLICO },
        'DELETE /perfil-profissional': { status: 204 },
      });
      await page.goto('/treinador/vitrine/perfil-profissional');
      await expect(page.getByRole('heading', { level: 1, name: 'Perfil profissional' })).toBeVisible();
      await expect(page.getByRole('textbox', { name: 'Nome que aparece' })).toHaveValue(CARTAO.nome);
      await expect(page.getByRole('button', { name: 'Conferir registro' })).toHaveCount(0);
      await page.getByRole('textbox', { name: 'Cidade' }).fill('São Fictício');
      await page.getByRole('button', { name: 'Salvar perfil' }).click();
      await expect.poll(() => pedidos.find((p) => p.metodo === 'PUT' && p.caminho === '/perfil-profissional')?.corpo)
        .toMatchObject({ cidade: 'São Fictício', precoMensalCentavos: 20000, versao: 1 });
      await page.getByRole('button', { name: 'Publicar perfil' }).click();
      await expect(page.getByRole('button', { name: 'Retirar do ar', exact: true })).toBeVisible();
      expect(await semRolagemLateral(page)).toBe(true);
      await capturar(page, `editor-${tema.toLowerCase()}-${largura}`);
      await page.getByRole('button', { name: 'Ver prévia' }).click();
      await expect(page.getByRole('heading', { name: PUBLICO.nome }).last()).toBeVisible();
      await capturar(page, `previa-${tema.toLowerCase()}-${largura}`);
      // Excluir pede confirmação no painel antes de chamar a API.
      await page.reload();
      await page.getByRole('button', { name: 'Excluir perfil' }).click();
      expect(pedidos.filter((p) => p.metodo === 'DELETE')).toEqual([]);
      await page.getByRole('button', { name: 'Excluir perfil' }).last().click();
      await expect.poll(() => pedidos.filter((p) => p.metodo === 'DELETE').map((p) => p.caminho)).toEqual(['/perfil-profissional']);
      expect(naoTratadas).toEqual([]);
      expect(errosDaPagina).toEqual([]);
    });
  }
}
