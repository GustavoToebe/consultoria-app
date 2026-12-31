import { expect, test, type Page } from '@playwright/test';

import type { Atualizacao, ConteudoQuestionario } from '../src/api/tipos';
import type { AnamnesePublica } from '../src/publico/anamnese/apiAnamnesePublica';
import { fixarHoje, sessaoDeAluno } from './aluno';
import { ALUNO, json, simularApi } from './api-falsa';
import { historicoAssentado } from './historico';
import { pngDeCor } from './imagens-falsas';

/**
 * Hotfix de 28/12: no PWA do Android, "Adicionar foto" carregava por um instante e voltava, sem galeria e sem aviso. Aqui o
 * navegador é simulado cancelando o seletor na hora, sem tirar o foco da página. O aviso aparece com "Escolher pelos
 * arquivos" (outra tela do sistema); quem fecha o seletor de propósito continua sem aviso. Só dados fictícios.
 */
type Modo = 'na-hora' | 'saiu-da-pagina' | 'demorado';
declare global {
  interface Window { __seletor?: Modo | null; __aberturas: string[]; __cancelamentos: number }
}

const AVISO = 'A galeria não abriu neste aparelho.';
const APOIO = 'Se não abrir, feche o app e abra de novo. Suas respostas ficam salvas.';
const PASTA_ID = 'f0000000-0000-4000-8000-0000000000d1';
const VERSAO_ID = 'q0000000-0000-4000-8000-0000000000d1';

async function simularSeletor(page: Page) {
  await page.addInitScript(() => {
    window.__seletor = 'na-hora';
    window.__aberturas = [];
    window.__cancelamentos = 0;
    HTMLInputElement.prototype.dispatchEvent = function (this: HTMLInputElement, evento: Event) {
      const modo = window.__seletor;
      if (this.type !== 'file' || evento.type !== 'click') return EventTarget.prototype.dispatchEvent.call(this, evento);
      window.__aberturas.push(this.accept);
      if (!modo) return EventTarget.prototype.dispatchEvent.call(this, evento);
      // O seletor de verdade tira o foco da página antes de a pessoa poder fechá-lo.
      if (modo === 'saiu-da-pagina') window.dispatchEvent(new Event('blur'));
      setTimeout(() => {
        EventTarget.prototype.dispatchEvent.call(this, new Event('cancel'));
        window.__cancelamentos += 1;
      }, modo === 'demorado' ? 1500 : 250);
      return true;
    };
  });
}

const modoDoSeletor = (page: Page, modo: Modo | null) => page.evaluate((m) => { window.__seletor = m; }, modo);
const aberturas = (page: Page) => page.evaluate(() => window.__aberturas);

const modelo = (max?: number): ConteudoQuestionario => ({
  formato: 2, instrucoes: [],
  secoes: [{ uid: 's1', titulo: 'Atualização', perguntas: [
    { id: 'fotos', tipo: 'FOTOS', rotulo: 'Fotos em jejum', obrigatoria: false, ...(max ? { max } : {}) },
    { id: 'sono', tipo: 'TEXTO', rotulo: 'Como foi o seu sono?', obrigatoria: false },
  ] }],
});

async function abrirAtualizacao(page: Page, max?: number) {
  await page.setViewportSize({ width: 390, height: 900 });
  await fixarHoje(page);
  await simularSeletor(page);
  const aberta: Atualizacao = {
    id: null, pastaId: PASTA_ID, alunoId: ALUNO.id, nomeAluno: null, dataAtualizacao: '2026-10-20', fase: 'ABERTA', diasParaData: 1, diasDeAtraso: 0,
    atrasoAte: null, atrasoMotivo: null, questionarioVersaoNumero: 1, questionarioVersaoId: VERSAO_ID, questionarioNome: null, modelo: modelo(max),
    respostas: null, enviadaEm: null, feedback: null, versao: null, resumo: { diasComTreino: 0, mediaDiasPorSemana: 0, pesoAnterior: null },
  };
  let subidas = 0;
  const api = await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    'GET /aluno/atualizacao': { corpo: aberta },
    'GET /aluno/fotos/configuracao': { corpo: { habilitado: true, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 } },
    'POST /aluno/fotos': (_p, route) => { subidas += 1; return json(route, { id: `f0000000-0000-4000-8000-00000000000${subidas}` }); },
    'GET /aluno/fotos/{id}': (_p, route) => route.fulfill({ status: 200, contentType: 'image/png', body: pngDeCor(16, [90, 125, 154]) }),
  });
  await page.goto('/aluno/atualizacao');
  await expect(page.getByText('Fotos em jejum')).toBeVisible();
  return { ...api, subidas: () => subidas };
}

const adicionar = (page: Page) => page.getByRole('button', { name: 'Adicionar foto' });
const pelosArquivos = (page: Page) => page.getByRole('button', { name: 'Escolher pelos arquivos' });
const imagem = (nome = 'foto-ficticia.png') => ({ name: nome, mimeType: 'image/png', buffer: pngDeCor(64, [90, 125, 154]) });

async function escolherPelosArquivos(page: Page, arquivos: ReturnType<typeof imagem>[]) {
  await modoDoSeletor(page, null);
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), pelosArquivos(page).click()]);
  await seletor.setFiles(arquivos);
  return seletor;
}

const usarFoto = (page: Page) => page.getByRole('dialog', { name: 'Ajustar foto' }).getByRole('button', { name: 'Usar foto' }).click();

test('cancelou na hora: avisa, oferece os arquivos e o botão principal volta; a escolha certa depois tira o aviso', async ({ page }) => {
  const api = await abrirAtualizacao(page);
  await adicionar(page).click();
  await expect(page.getByText(AVISO)).toBeVisible();
  await expect(pelosArquivos(page)).toBeVisible();
  await expect(page.getByText(APOIO)).toBeVisible();
  await expect(adicionar(page)).toBeEnabled();

  await modoDoSeletor(page, null);
  const [seletor] = await Promise.all([page.waitForEvent('filechooser'), adicionar(page).click()]);
  await seletor.setFiles(imagem());
  await expect(page.getByText(AVISO)).toHaveCount(0);
  await usarFoto(page);
  await expect(page.getByText('1 de 6 fotos')).toBeVisible();
  expect(api.subidas()).toBe(1);
  expect(api.errosDaPagina).toEqual([]);
});

for (const modo of ['saiu-da-pagina', 'demorado'] as const) {
  test(`a pessoa desistiu (${modo}): nenhum aviso`, async ({ page }) => {
    await abrirAtualizacao(page);
    await modoDoSeletor(page, modo);
    await adicionar(page).click();
    await expect.poll(() => page.evaluate(() => window.__cancelamentos)).toBe(1);
    await expect(adicionar(page)).toBeEnabled();
    await expect(page.getByText(AVISO)).toHaveCount(0);
  });
}

test('pelos arquivos: abre outra tela (aceita PDF, recusado), várias fotos até as 6 vagas', async ({ page }) => {
  const api = await abrirAtualizacao(page);
  await adicionar(page).click();
  await expect(page.getByText(AVISO)).toBeVisible();

  await escolherPelosArquivos(page, [{ name: 'laudo-ficticio.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 ficticio') }]);
  await expect(page.getByText('Este formato de foto não é aceito. Tente uma foto em JPG ou PNG.')).toBeVisible();
  const [daGaleria, dosArquivos] = await aberturas(page);
  expect(daGaleria).not.toContain('application/pdf');
  expect(dosArquivos).toContain('application/pdf');
  expect(api.subidas()).toBe(0);

  await modoDoSeletor(page, 'na-hora');
  await adicionar(page).click();
  const seletor = await escolherPelosArquivos(page, [1, 2, 3, 4, 5, 6, 7].map((n) => imagem(`foto-${n}.png`)));
  expect(seletor.isMultiple()).toBe(true);
  for (let n = 1; n <= 6; n += 1) {
    await usarFoto(page);
    await expect(page.getByText(`${n} de 6 fotos`)).toBeVisible();
  }
  await expect(page.getByRole('dialog', { name: 'Ajustar foto' })).toHaveCount(0);
  expect(api.subidas()).toBe(6);
  expect(api.errosDaPagina).toEqual([]);
});

test('pelos arquivos numa pergunta de 1 foto: escolha única e a foto entra', async ({ page }) => {
  const api = await abrirAtualizacao(page, 1);
  await adicionar(page).click();
  const seletor = await escolherPelosArquivos(page, [imagem()]);
  expect(seletor.isMultiple()).toBe(false);
  await usarFoto(page);
  await expect(page.getByRole('button', { name: 'Remover esta foto' })).toBeVisible();
  await expect(page.getByText(AVISO)).toHaveCount(0);
  expect(api.subidas()).toBe(1);
});

test('o seletor de arquivos que também não abre continua avisando', async ({ page }) => {
  await abrirAtualizacao(page);
  await adicionar(page).click();
  await pelosArquivos(page).click();
  await expect.poll(() => aberturas(page)).toHaveLength(2);
  await expect(page.getByText(AVISO)).toBeVisible();
});

test('as respostas e as fotos enviadas sobrevivem ao fechar e abrir o app (a frase do aviso)', async ({ page }) => {
  await abrirAtualizacao(page);
  await page.getByRole('textbox', { name: 'Como foi o seu sono?' }).fill('Dormi bem');
  await adicionar(page).click();
  await escolherPelosArquivos(page, [imagem()]);
  await usarFoto(page);
  await expect(page.getByText('1 de 6 fotos')).toBeVisible();
  await historicoAssentado(page);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Como foi o seu sono?' })).toHaveValue('Dormi bem');
  await expect(page.getByText('1 de 6 fotos')).toBeVisible();
});

test('anamnese pelo link: avisa sem prometer resposta salva e a foto entra pelos arquivos', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await simularSeletor(page);
  const publica: AnamnesePublica = {
    consultoria: {
      id: 'c0000000-0000-4000-8000-0000000000d1', nome: 'Consultoria Fictícia', corPrimaria: '#1F6FEB', fonteTitulo: 'PADRAO',
      temaPadrao: 'CLARO', logoUrl: null, temaPdf: 'CLASSICO',
    },
    primeiroNome: 'Fulana', anamneseId: 'n0000000-0000-4000-8000-0000000000d1', questionarioVersaoId: VERSAO_ID, modelo: modelo(), fotosHabilitadas: true,
  };
  const api = await simularApi(page, {
    'POST /publico/anamneses/consultar': { corpo: publica },
    'POST /publico/anamneses/fotos': (_p, route) => json(route, { id: 'f0000000-0000-4000-8000-0000000000d2' }),
  });
  await page.goto('/anamnese#codigo=Zx8vQ2_pLm4Tr7Wk-Ab3Cd9Ef1Gh');
  await adicionar(page).click();
  await expect(page.getByText(AVISO)).toBeVisible();
  // Sem rascunho no aparelho: fechar o app aqui perderia tudo.
  await expect(page.getByText(/feche o app/)).toHaveCount(0);
  await escolherPelosArquivos(page, [imagem()]);
  await expect(page.getByRole('button', { name: 'Remover esta foto' })).toBeVisible();
  await expect(page.getByText(AVISO)).toHaveCount(0);
  expect(api.errosDaPagina).toEqual([]);
});
