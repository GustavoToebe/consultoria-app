/** @jest-environment jsdom */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { TEXTOS, VARIACOES_DE_CARREGAMENTO } from './medidas';

/**
 * A janela de início do Desktop (`public/inicio-desktop.html`) repete os 5 carregamentos do `public/index.html`, sem os
 * enfeites de festa e sempre no escuro. Mudou lá, muda aqui.
 */
const ler = (nome: string) => readFileSync(join(__dirname, '../../public', nome), 'utf8');
const web = ler('index.html');
const janelinha = ler('inicio-desktop.html');
const documento = (html: string) => new DOMParser().parseFromString(html, 'text/html');

/** Marcação como lista de linhas: etiqueta, atributos e texto, sem depender de espaços do arquivo. */
function linhas(no: Node): string[] {
  if (no.nodeType === 3) return no.textContent?.trim() ? [no.textContent.trim()] : [];
  if (!(no instanceof Element)) return [];
  const atributos = [...no.attributes].map((a) => `${a.name}="${a.value}"`).sort();
  return [`<${no.tagName} ${atributos.join(' ')}>`, ...[...no.childNodes].flatMap(linhas), '</>'];
}

describe('inicio-desktop.html × index.html', () => {
  it('tem a mesma marcação dos 5 carregamentos normais', () => {
    const carga = documento(web).querySelector('#abertura .carga')!;
    carga.querySelectorAll('.fn, .fa, .txt').forEach((e) => e.remove());
    carga.querySelectorAll('.sn, .sem-natal').forEach((e) => e.replaceWith(...e.childNodes));
    const daJanela = documento(janelinha).querySelector('#carga')!;

    expect([...daJanela.childNodes].flatMap(linhas)).toEqual([...carga.childNodes].flatMap(linhas));
    expect(new Set([...daJanela.children].map((e) => e.getAttribute('data-v'))).size).toBe(VARIACOES_DE_CARREGAMENTO.length);
    for (const frase of TEXTOS.frases) expect(daJanela.textContent).toContain(frase);
  });

  it('usa as mesmas animações e as cores do escuro', () => {
    const semEspacos = (texto: string) => texto.replace(/\s+/g, '');
    const estilo = semEspacos(janelinha);
    // Só as que animam: as do movimento reduzido a e2e confere na tela.
    const regras = web.split('\n').map((l) => l.trim()).filter((l) => /^(#abertura \.(corre|p\d?|ecg|f\d?|d|n\d?)\{|@keyframes (corre|entra|ecg|frase|ponto|acende)\{)/.test(l) && !l.includes('animation:none'));
    expect(regras.length).toBeGreaterThanOrEqual(12);
    for (const linha of regras) expect(estilo).toContain(semEspacos(linha.replaceAll('#abertura ', '')));

    const escuro = /#abertura\{(--ab-fundo:#0A0A0A;[^}]*)\}/.exec(web)![1];
    for (const nome of ['texto', 'trilho', 'destaque', 'ponto', 'colar', 'apagado']) {
      const valor = new RegExp(`--ab-${nome}:(#[0-9A-Fa-f]{6})`).exec(escuro)![1];
      expect(estilo).toContain(`--ab-${nome}:${valor}`);
    }
  });
});
