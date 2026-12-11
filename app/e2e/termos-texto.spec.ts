import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { expect, test, type Page } from '@playwright/test';

import { ALUNO, sessao, simularApi } from './api-falsa';
import { sessaoDeAluno } from './aluno';
import { abrirAceiteDoAluno, abrirTermosDaEquipe, TERMOS, TERMOS_DO_ALUNO } from './termos-falsos';

/*
 * Texto jurídico intocável (pedido de 11/12, "Termos e privacidade" em coluna de leitura): o redesenho mexe só na
 * apresentação. Este spec compara, palavra por palavra, o texto renderizado de cada documento com o capturado da build da
 * base (`origin/main` antes da mudança, `termos-texto-da-base.json`), em todas as superfícies que mostram os documentos:
 * a página da equipe (390, 1280, 2560 e 3440), a releitura do aluno, o aceite do aluno e as duas páginas públicas.
 * O marcador de lista (•) é desenho, não palavra: fica de fora.
 * Regravar a base (só quando o texto jurídico mudar de propósito, numa build sem a mudança de tela em teste; nunca para
 * fazer o teste passar): `TERMOS_GRAVAR_BASE=1 npx playwright test e2e/termos-texto.spec.ts`. Os casos rodam em série e
 * o `afterAll` grava o JSON, conferindo antes que as superfícies logadas mostram o mesmo texto entre si.
 */
const ARQUIVO_DA_BASE = join(process.cwd(), 'e2e', 'termos-texto-da-base.json');
const GRAVAR = process.env.TERMOS_GRAVAR_BASE === '1';
const TITULOS = { TERMO_USO: 'Termo de uso', AVISO_PRIVACIDADE: 'Aviso de privacidade' } as const;
type Id = keyof typeof TITULOS;

const palavras = (texto: string) => texto.split(/\s+/).filter((p) => p && p !== '•');

/** O documento inteiro: o h2 do título e o contêiner dele (o título e todos os blocos, na ordem). */
async function textoDoDocumento(page: Page, id: Id): Promise<string> {
  const titulo = page.getByRole('heading', { level: 2, name: TITULOS[id], exact: true });
  await expect(titulo).toBeVisible();
  return palavras(await titulo.locator('xpath=..').innerText()).join(' ');
}

async function abrirReleituraDoAluno(page: Page, largura: number) {
  await page.setViewportSize({ width: largura, height: largura < 768 ? 844 : 1000 });
  await page.addInitScript((id) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'CLARO' })), ALUNO.id);
  await simularApi(page, {
    ...(await sessaoDeAluno(page)),
    ...(await sessao(page, ALUNO)),
    'GET /termos': { corpo: { ...TERMOS_DO_ALUNO, aceito: true, aceitoEm: TERMOS.aceitoEm } },
  });
  await page.goto('/aluno/termos');
}

/** A equipe e a releitura do aluno mostram um documento por vez: o termo aberto e o aviso pela aba. */
async function pelasAbas(page: Page): Promise<Record<Id, string>> {
  const termo = await textoDoDocumento(page, 'TERMO_USO');
  await page.getByRole('tab', { name: 'Aviso de privacidade' }).click();
  return { TERMO_USO: termo, AVISO_PRIVACIDADE: await textoDoDocumento(page, 'AVISO_PRIVACIDADE') };
}

async function capturar(page: Page, superficie: string, largura: number): Promise<Record<Id, string>> {
  if (superficie === 'equipe') {
    await abrirTermosDaEquipe(page, largura, 'CLARO');
    return pelasAbas(page);
  }
  if (superficie === 'aluno') {
    await abrirReleituraDoAluno(page, largura);
    return pelasAbas(page);
  }
  if (superficie === 'aceite') {
    await abrirAceiteDoAluno(page, largura, 'CLARO');
    return { TERMO_USO: await textoDoDocumento(page, 'TERMO_USO'), AVISO_PRIVACIDADE: await textoDoDocumento(page, 'AVISO_PRIVACIDADE') };
  }
  // Páginas públicas: o mesmo texto servido por `GET /publico/termos` (sem notas nem aceite).
  await page.setViewportSize({ width: largura, height: 900 });
  await simularApi(page, { 'GET /publico/termos': { corpo: { versao: TERMOS.versao, rascunho: TERMOS.rascunho, documentos: TERMOS.documentos } } });
  await page.goto('/termos-de-uso');
  const termo = await textoDoDocumento(page, 'TERMO_USO');
  await page.goto('/privacidade');
  return { TERMO_USO: termo, AVISO_PRIVACIDADE: await textoDoDocumento(page, 'AVISO_PRIVACIDADE') };
}

// A base foi gravada em 390 e 1280 (na base, de 2560 em diante o aviso se partia em colunas); o depois confere também 2560 e 3440.
const TODOS: [superficie: string, largura: number][] = [
  ['equipe', 390], ['equipe', 1280], ['equipe', 2560], ['equipe', 3440], ['aluno', 390], ['aluno', 1280], ['aceite', 390], ['aceite', 1280], ['publica', 390], ['publica', 1280],
];
const CASOS = GRAVAR ? TODOS.filter(([s, l]) => s !== 'equipe' || l < 2560) : TODOS;

const base = GRAVAR ? {} : (JSON.parse(readFileSync(ARQUIVO_DA_BASE, 'utf8')) as Record<string, string>);
const chave = (superficie: string, id: Id) => `${superficie === 'publica' ? 'publica' : 'logado'}:${id}`;
const gravado: Record<string, string> = {};

if (GRAVAR) {
  test.describe.configure({ mode: 'serial' });
  test.afterAll(() => {
    expect(Object.keys(gravado).sort()).toEqual(['logado:AVISO_PRIVACIDADE', 'logado:TERMO_USO', 'publica:AVISO_PRIVACIDADE', 'publica:TERMO_USO']);
    writeFileSync(ARQUIVO_DA_BASE, `${JSON.stringify(gravado, null, 2)}\n`);
  });
}

for (const [superficie, largura] of CASOS) {
  test(`texto igual ao da base, palavra por palavra: ${superficie} ${largura}px`, async ({ page }) => {
    const textos = await capturar(page, superficie, largura);
    for (const id of Object.keys(TITULOS) as Id[]) {
      if (GRAVAR) {
        // A mesma superfície em larguras diferentes e as três telas logadas têm de mostrar o mesmo texto já na base.
        if (gravado[chave(superficie, id)] !== undefined) expect(textos[id], `${superficie} ${largura} ${id}`).toBe(gravado[chave(superficie, id)]);
        gravado[chave(superficie, id)] = textos[id];
        continue;
      }
      const esperado = base[chave(superficie, id)].split(' ');
      const visto = textos[id].split(' ');
      // Primeiro a primeira palavra diferente (mensagem curta), depois a lista inteira.
      const i = esperado.findIndex((p, n) => p !== visto[n]);
      expect(i === -1 ? null : { posicao: i, esperado: esperado.slice(i, i + 8).join(' '), visto: visto.slice(i, i + 8).join(' ') }, id).toBeNull();
      expect(visto, id).toEqual(esperado);
    }
  });
}
