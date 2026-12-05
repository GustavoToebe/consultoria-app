import fs from 'node:fs';
import path from 'node:path';

import type { Page } from '@playwright/test';

export type ExcecaoTextoProduto =
  | 'previa-email-ficticios'
  | 'previa-recebimento-ficticios'
  // Rodada 2 (vídeos): estados normais de edição que o produto mostra e que o roteiro manda capturar como estão.
  | 'selo-corrigir-em-edicao'
  | 'exemplo-telefone-galeria';

export interface MetadadosCaptura {
  arquivo: string;
  ordem: string;
  tela: string;
  rota: string;
  estado: string;
  excecoesProduto?: ExcecaoTextoProduto[];
  observacaoRelatorio?: string;
  manterFoco?: boolean;
  ignorarNaoTratadas?: boolean;
  api?: { naoTratadas: string[]; errosDaPagina: string[] };
  clip?: { x: number; y: number; width: number; height: number };
}

const TEXTOS_EXCECAO_PRODUTO: Record<ExcecaoTextoProduto, string> = {
  'previa-email-ficticios': 'Exemplo com dados fictícios. Nada é enviado daqui.',
  'previa-recebimento-ficticios':
    'Uma cobrança em aberto na Conta do aluno, com o que está ligado e configurado aqui. Dados fictícios.',
  'selo-corrigir-em-edicao': 'Corrigir',
  'exemplo-telefone-galeria': '(45) 99999-8888',
};

const CIDADES_REAIS_PROIBIDAS: readonly string[] = [
  'São Paulo',
  'Rio de Janeiro',
  'Belo Horizonte',
  'Curitiba',
  'Porto Alegre',
  'Salvador',
  'Fortaleza',
  'Recife',
  'Florianópolis',
  'Goiânia',
  'Campinas',
  'Vitória',
  'Manaus',
  'Belém',
  'Guarulhos',
  'Niterói',
  'Joinville',
  'Londrina',
  'Ribeirão Preto',
  'Uberlândia',
  'Sorocaba',
  'Santos',
];

function escaparRegex(texto: string): string {
  return texto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function trechoDoTexto(texto: string, indice: number, tamanho: number): string {
  const inicio = Math.max(0, indice - 40);
  const fim = Math.min(texto.length, indice + tamanho + 40);
  return texto.slice(inicio, fim).replace(/\s+/g, ' ').trim();
}

export function validarTextoMarketing(textoOriginal: string, meta: MetadadosCaptura): void {
  let textoParaValidar = textoOriginal;
  for (const excecao of meta.excecoesProduto ?? []) {
    textoParaValidar = textoParaValidar.split(TEXTOS_EXCECAO_PRODUTO[excecao]).join('');
  }

  const violacoes: string[] = [];

  const regrasSimples: { rotulo: string; regex: RegExp }[] = [
    { rotulo: 'palavra proibida ("teste"/"testes")', regex: /(^|[^\p{L}])testes?($|[^\p{L}])/iu },
    { rotulo: 'palavra proibida ("fictício"/"fictícia")', regex: /(^|[^\p{L}])fict[ií]ci[oa]s?($|[^\p{L}])/iu },
    { rotulo: 'marca proibida ("Saraiva")', regex: /saraiva/iu },
    { rotulo: 'estado não saudável ("Corrigir")', regex: /(^|[^\p{L}])Corrigir($|[^\p{L}])/u },
    { rotulo: 'estado não saudável ("Algo deu errado")', regex: /Algo deu errado/i },
    { rotulo: 'estado não saudável ("Erro ao carregar")', regex: /Erro ao carregar/i },
  ];

  for (const regra of regrasSimples) {
    const m = regra.regex.exec(textoParaValidar);
    if (m) {
      violacoes.push(`${regra.rotulo}: "...${trechoDoTexto(textoParaValidar, m.index, m[0].length)}..."`);
    }
  }

  const regexEmail = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
  for (const m of textoParaValidar.matchAll(regexEmail)) {
    const email = m[0];
    if (!email.toLowerCase().endsWith('@exemplo.com')) {
      violacoes.push(`e-mail fora de @exemplo.com ("${email}"): "...${trechoDoTexto(textoParaValidar, m.index ?? 0, email.length)}..."`);
    }
  }

  const regexTelefone = /\(\d{2}\)\s*\d{4,5}-\d{4}/g;
  for (const m of textoParaValidar.matchAll(regexTelefone)) {
    const tel = m[0];
    if (tel !== '(11) 90000-0000') {
      const idx = m.index ?? 0;
      const prefixo = textoParaValidar.slice(Math.max(0, idx - 12), idx);
      const ehAjudaFixaProduto =
        /(?:ex\.?:|como)\s+$/i.test(prefixo) &&
        (tel === '(45) 99999-8888' || tel === '(45) 99999-9999');
      if (!ehAjudaFixaProduto) {
        violacoes.push(`telefone diferente de (11) 90000-0000 ("${tel}"): "...${trechoDoTexto(textoParaValidar, idx, tel.length)}..."`);
      }
    }
  }

  for (const cidade of CIDADES_REAIS_PROIBIDAS) {
    const reCidade = new RegExp(`(^|[^\\p{L}])${escaparRegex(cidade)}($|[^\\p{L}])`, 'iu');
    const m = reCidade.exec(textoParaValidar);
    if (m) {
      violacoes.push(`cidade real proibida ("${cidade}"): "...${trechoDoTexto(textoParaValidar, m.index, m[0].length)}..."`);
    }
  }

  if (violacoes.length > 0) {
    throw new Error(
      `Captura "${meta.arquivo}" (${meta.tela}) falhou na verificação de conteúdo:\n- ${violacoes.join('\n- ')}`,
    );
  }
}

export function lerDimensoesPng(caminhoPng: string): { largura: number; altura: number } {
  const cabecalho = Buffer.alloc(24);
  const fd = fs.openSync(caminhoPng, 'r');
  try {
    fs.readSync(fd, cabecalho, 0, 24, 0);
  } finally {
    fs.closeSync(fd);
  }
  return {
    largura: cabecalho.readUInt32BE(16),
    altura: cabecalho.readUInt32BE(20),
  };
}

export function pastaCapturasMarketing(): string {
  return path.resolve(__dirname, '../../../capturas/marketing');
}

export async function salvarCapturaMarketing(page: Page, meta: MetadadosCaptura): Promise<void> {
  const pasta = pastaCapturasMarketing();
  const pastaMeta = path.join(pasta, '.meta');
  fs.mkdirSync(pastaMeta, { recursive: true });

  await page.mouse.move(0, 0);
  if (!meta.manterFoco) {
    await page.evaluate(() => {
      const ativo = document.activeElement;
      if (ativo instanceof HTMLElement) ativo.blur();
    });
  }

  await page.evaluate(() => document.fonts.ready);

  await page.waitForFunction(
    () => {
      const imagens = Array.from(document.querySelectorAll('img'));
      return imagens.every((img) => {
        const ret = img.getBoundingClientRect();
        const visivel = ret.width > 0 && ret.height > 0 && getComputedStyle(img).visibility !== 'hidden';
        return !visivel || (img.complete && img.naturalWidth > 0);
      });
    },
    undefined,
    { timeout: 10_000 },
  );

  await page.waitForFunction(
    () => document.querySelectorAll('[aria-busy="true"]').length === 0,
    undefined,
    { timeout: 10_000 },
  );

  await page.waitForTimeout(350);

  const textoOriginal = await page.evaluate(() => document.body.innerText || '');
  validarTextoMarketing(textoOriginal, meta);

  if (meta.api) {
    if (meta.api.errosDaPagina.length > 0) {
      throw new Error(
        `Captura "${meta.arquivo}" teve exceções na página:\n- ${meta.api.errosDaPagina.join('\n- ')}`,
      );
    }
    if (!meta.ignorarNaoTratadas && meta.api.naoTratadas.length > 0) {
      throw new Error(
        `Captura "${meta.arquivo}" teve rotas de API não simuladas:\n- ${meta.api.naoTratadas.join('\n- ')}`,
      );
    }
  }

  const caminhoPng = path.join(pasta, meta.arquivo);
  await page.screenshot({
    path: caminhoPng,
    animations: 'disabled',
    ...(meta.clip ? { clip: meta.clip } : {}),
  });

  const { largura, altura } = lerDimensoesPng(caminhoPng);
  const caminhoMeta = path.join(pastaMeta, `${meta.ordem}-${meta.arquivo}.json`);
  const registroMeta = {
    arquivo: meta.arquivo,
    ordem: meta.ordem,
    tela: meta.tela,
    rota: meta.rota,
    estado: meta.estado,
    largura,
    altura,
    excecoesProduto: meta.excecoesProduto ?? [],
    observacaoRelatorio: meta.observacaoRelatorio ?? null,
    geradoEm: new Date().toISOString(),
  };
  fs.writeFileSync(caminhoMeta, `${JSON.stringify(registroMeta, null, 2)}\n`, 'utf8');
}
