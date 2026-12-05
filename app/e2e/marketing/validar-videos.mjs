#!/usr/bin/env node
/**
 * Confere a entrega de `capturas/videos/` (rodada 2): `fluxo.json` de cada pasta contra o formato do roteiro,
 * PNGs dos quadros (ordem, nomes, dimensões lidas do IHDR), `pagina-inteira.png`, toque e foco dentro da janela,
 * notas em `.notas/<ID>.md` e uma varredura de dado real nos textos dos fluxos e nos `.ts` de `app/e2e/marketing/`.
 *
 * Só módulos nativos do Node. Uso:
 *   node app/e2e/marketing/validar-videos.mjs [--pasta capturas/videos]
 * Sai com código 1 se houver erro (aviso não derruba).
 */

import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_REPO = path.resolve(__dirname, '../../..');
export const PASTA_PADRAO = path.join(RAIZ_REPO, 'capturas', 'videos');
const PASTA_MARKETING = __dirname;

const ASSINATURA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/** Janelas do roteiro: painel 1920×1080 @2 e aluno 390×844 @3 (o público usa as duas). */
const JANELAS_PERMITIDAS = [
  { largura: 1920, altura: 1080, escala: 2 },
  { largura: 390, altura: 844, escala: 3 },
  // Página A4 do PDF do treino (P17), como na rodada 1.
  { largura: 794, altura: 1123, escala: 2 },
];
const SUPERFICIES = ['painel', 'aluno', 'publico', 'android', 'misto'];
const TEMAS = ['escuro', 'claro'];
export const PADRAO_PASTA_FLUXO = /^([A-Z]\d{2}[a-z]?)-(.+)$/;
const ARQUIVOS_EXTRAS_ACEITOS = new Set(['fluxo.json', 'pagina-inteira.png', 'gravacao.mp4', 'gravacao.webm']);

/** Arquivos que podem citar as palavras proibidas porque são o próprio verificador. */
const ARQUIVOS_FORA_DA_VARREDURA = new Set(['verificador-marketing.ts']);

/** Mesmas regras do `verificador-marketing.ts`, mais "asdf" e "aluno 1" do roteiro. */
const REGRAS_DE_TEXTO = [
  { rotulo: 'palavra proibida "teste"', regex: /(^|[^\p{L}])testes?($|[^\p{L}])/iu },
  { rotulo: 'palavra proibida "asdf"', regex: /asdf/iu },
  { rotulo: 'nome proibido "aluno 1"', regex: /(^|[^\p{L}])aluno\s*1(?!\d)/iu },
  { rotulo: 'marca proibida "Saraiva"', regex: /saraiva/iu },
];
const REGEX_EMAIL = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
const REGEX_TELEFONE = /\(\d{2}\)\s*\d{4,5}-\d{4}/g;

/** Achados de dado real numa linha de texto (vazio = nada). */
export function achadosNoTexto(texto) {
  const achados = [];
  for (const r of REGRAS_DE_TEXTO) {
    if (r.regex.test(texto)) achados.push(r.rotulo);
  }
  for (const m of texto.matchAll(REGEX_EMAIL)) {
    if (!m[0].toLowerCase().endsWith('@exemplo.com')) achados.push(`e-mail fora de @exemplo.com ("${m[0]}")`);
  }
  for (const m of texto.matchAll(REGEX_TELEFONE)) {
    if (m[0] !== '(11) 90000-0000') achados.push(`telefone fora de (11) 90000-0000 ("${m[0]}")`);
  }
  return achados;
}

/** Varre um `.ts` linha a linha, pulando linhas de comentário. Devolve `[{arquivo, linha, motivo}]`. */
export function varrerArquivoTs(caminho, rotulo = caminho) {
  const achados = [];
  const linhas = fs.readFileSync(caminho, 'utf8').split(/\r?\n/);
  linhas.forEach((linha, i) => {
    const t = linha.trimStart();
    if (t.startsWith('//') || t.startsWith('/*') || t.startsWith('*')) return;
    for (const motivo of achadosNoTexto(linha)) achados.push({ arquivo: rotulo, linha: i + 1, motivo });
  });
  return achados;
}

function listarTs(pasta) {
  const saida = [];
  for (const d of fs.readdirSync(pasta, { withFileTypes: true })) {
    const c = path.join(pasta, d.name);
    if (d.isDirectory()) saida.push(...listarTs(c));
    else if (d.isFile() && d.name.endsWith('.ts') && !ARQUIVOS_FORA_DA_VARREDURA.has(d.name)) saida.push(c);
  }
  return saida.sort();
}

/** Largura e altura do IHDR (bytes 16..24). */
export function lerDimensoesPng(caminho) {
  const fd = fs.openSync(caminho, 'r');
  try {
    const cab = Buffer.alloc(24);
    const lidos = fs.readSync(fd, cab, 0, 24, 0);
    if (lidos < 24 || !cab.subarray(0, 8).equals(ASSINATURA_PNG) || cab.toString('ascii', 12, 16) !== 'IHDR') {
      throw new Error('não é um PNG válido');
    }
    return { largura: cab.readUInt32BE(16), altura: cab.readUInt32BE(20) };
  } finally {
    fs.closeSync(fd);
  }
}

const ehNumero = (v) => typeof v === 'number' && Number.isFinite(v);
const ehTexto = (v) => typeof v === 'string' && v.trim().length > 0;
const textoJanela = (j) => `${j.largura}x${j.altura}@${j.escala}`;

function janelaValida(j) {
  return j && typeof j === 'object' && ehNumero(j.largura) && ehNumero(j.altura) && ehNumero(j.escala) && j.largura > 0 && j.altura > 0 && j.escala > 0;
}

/** Confere uma pasta de fluxo. Devolve `{nome, id, ok, erros, avisos, fluxo, quadros}`. */
export function validarPastaDeFluxo(pastaBase, nome) {
  const dir = path.join(pastaBase, nome);
  const erros = [];
  const avisos = [];
  const res = { nome, id: PADRAO_PASTA_FLUXO.exec(nome)?.[1] ?? null, erros, avisos, fluxo: null, quadros: 0, completa: true };

  const arquivos = fs.readdirSync(dir).sort();
  const caminhoFluxo = path.join(dir, 'fluxo.json');
  if (!fs.existsSync(caminhoFluxo)) {
    // O gravador só grava o fluxo.json no finalizar(): pasta sem ele é gravação em andamento ou abandonada.
    res.completa = false;
    avisos.push('sem fluxo.json (pasta incompleta, não conta como entregue)');
    res.ok = true;
    return res;
  }

  let fluxo;
  try {
    fluxo = JSON.parse(fs.readFileSync(caminhoFluxo, 'utf8'));
  } catch (e) {
    erros.push(`fluxo.json não é JSON válido (${e instanceof Error ? e.message : String(e)})`);
    res.ok = false;
    return res;
  }
  if (!fluxo || typeof fluxo !== 'object' || Array.isArray(fluxo)) {
    erros.push('fluxo.json não é um objeto');
    res.ok = false;
    return res;
  }
  res.fluxo = fluxo;

  if (!ehTexto(fluxo.id)) erros.push('id ausente ou vazio');
  else if (!nome.startsWith(`${fluxo.id}-`)) erros.push(`id "${fluxo.id}" não bate com o prefixo da pasta`);
  if (!ehTexto(fluxo.titulo)) erros.push('titulo ausente ou vazio');
  if (!SUPERFICIES.includes(fluxo.superficie)) erros.push(`superficie "${fluxo.superficie}" fora de ${SUPERFICIES.join('/')}`);
  if (!TEMAS.includes(fluxo.tema)) erros.push(`tema "${fluxo.tema}" fora de ${TEMAS.join('/')}`);
  const android = fluxo.superficie === 'android';

  const conferirJanela = (j, onde) => {
    if (!janelaValida(j)) {
      erros.push(`${onde}: viewport inválido (precisa de largura, altura e escala > 0)`);
      return false;
    }
    if (!android && !JANELAS_PERMITIDAS.some((p) => p.largura === j.largura && p.altura === j.altura && p.escala === j.escala)) {
      erros.push(`${onde}: janela ${textoJanela(j)} fora do roteiro (1920x1080@2, 390x844@3 ou A4 794x1123@2)`);
    }
    return true;
  };
  const viewportOk = conferirJanela(fluxo.viewport, 'fluxo');

  if (!Array.isArray(fluxo.quadros) || fluxo.quadros.length === 0) {
    erros.push('quadros ausente ou vazio');
    res.ok = false;
    return res;
  }
  res.quadros = fluxo.quadros.length;
  const janelasUsadas = viewportOk ? [fluxo.viewport] : [];

  fluxo.quadros.forEach((q, i) => {
    const onde = `quadro ${i + 1}`;
    if (!q || typeof q !== 'object') {
      erros.push(`${onde}: não é um objeto`);
      return;
    }
    const ultimo = i === fluxo.quadros.length - 1;
    const numero = String(i + 1).padStart(2, '0');
    if (typeof q.arquivo !== 'string' || !new RegExp(`^${numero}-[^/\\\\]+\\.png$`).test(q.arquivo)) {
      erros.push(`${onde}: arquivo "${q.arquivo}" não segue ${numero}-<passo>.png`);
    }
    if (!ehTexto(q.descricao)) erros.push(`${onde}: descricao vazia`);
    if (!ehNumero(q.rolagem_y) || q.rolagem_y < 0) erros.push(`${onde}: rolagem_y ausente ou negativo`);
    if (q.digitado !== undefined && !ehTexto(q.digitado)) erros.push(`${onde}: digitado presente mas vazio`);

    let janela = viewportOk ? fluxo.viewport : null;
    if (q.viewport !== undefined) {
      janela = conferirJanela(q.viewport, onde) ? q.viewport : null;
      if (janela && !janelasUsadas.some((j) => textoJanela(j) === textoJanela(janela))) janelasUsadas.push(janela);
    }

    if (!('toque' in q)) erros.push(`${onde}: campo toque ausente (use null)`);
    else if (q.toque === null) {
      if (!ultimo && q.digitado === undefined) avisos.push(`${onde}: toque null fora do último quadro e sem digitado (passo sem toque: rolar, teclar ou trocar de tela; confira)`);
    } else if (!ehNumero(q.toque?.x) || !ehNumero(q.toque?.y)) erros.push(`${onde}: toque precisa ser {x, y} ou null`);
    else if (janela && (q.toque.x < 0 || q.toque.y < 0 || q.toque.x > janela.largura || q.toque.y > janela.altura)) {
      erros.push(`${onde}: toque (${q.toque.x},${q.toque.y}) fora da janela ${janela.largura}x${janela.altura}`);
    }

    const f = q.foco;
    if (!f || !ehNumero(f.x) || !ehNumero(f.y) || !ehNumero(f.largura) || !ehNumero(f.altura)) {
      erros.push(`${onde}: foco precisa ser {x, y, largura, altura}`);
    } else if (f.largura <= 0 || f.altura <= 0) erros.push(`${onde}: foco com largura ou altura <= 0`);
    else if (janela && (f.x + f.largura <= 0 || f.y + f.altura <= 0 || f.x >= janela.largura || f.y >= janela.altura)) {
      erros.push(`${onde}: foco inteiro fora da janela ${janela.largura}x${janela.altura}`);
    }

    if (typeof q.arquivo === 'string' && arquivos.includes(q.arquivo) && janela) {
      try {
        const d = lerDimensoesPng(path.join(dir, q.arquivo));
        const L = Math.round(janela.largura * janela.escala);
        const A = Math.round(janela.altura * janela.escala);
        if (d.largura !== L || d.altura !== A) erros.push(`${q.arquivo}: PNG ${d.largura}x${d.altura}, esperado ${L}x${A}`);
      } catch (e) {
        erros.push(`${q.arquivo}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
  });

  // PNGs NN-*.png da pasta = exatamente os dos quadros, na mesma ordem.
  const pngsNumerados = arquivos.filter((a) => /^\d{2}-.*\.png$/.test(a));
  const doFluxo = fluxo.quadros.map((q) => q?.arquivo);
  for (const a of doFluxo) {
    if (typeof a === 'string' && !arquivos.includes(a)) erros.push(`${a}: listado no fluxo.json e ausente na pasta`);
  }
  for (const a of pngsNumerados) {
    if (!doFluxo.includes(a)) erros.push(`${a}: PNG na pasta e fora do fluxo.json`);
  }
  const numeros = pngsNumerados.map((a) => Number(a.slice(0, 2)));
  const repetidos = numeros.filter((n, i) => numeros.indexOf(n) !== i);
  if (repetidos.length > 0) erros.push(`número de quadro repetido na pasta: ${[...new Set(repetidos)].join(', ')}`);
  const esperado = Array.from({ length: pngsNumerados.length }, (_, i) => i + 1);
  if ([...new Set(numeros)].length === numeros.length && numeros.some((n, i) => n !== esperado[i])) {
    erros.push(`PNGs fora da sequência 01..${String(pngsNumerados.length).padStart(2, '0')} (achados: ${numeros.join(', ')})`);
  }
  if (pngsNumerados.length !== fluxo.quadros.length) {
    erros.push(`${pngsNumerados.length} PNG(s) numerados na pasta e ${fluxo.quadros.length} quadro(s) no fluxo.json`);
  }

  if (arquivos.includes('pagina-inteira.png')) {
    try {
      const d = lerDimensoesPng(path.join(dir, 'pagina-inteira.png'));
      const casa = janelasUsadas.find((j) => Math.round(j.largura * j.escala) === d.largura);
      if (!casa) {
        erros.push(`pagina-inteira.png: largura ${d.largura} não bate com nenhuma janela do fluxo (${janelasUsadas.map((j) => Math.round(j.largura * j.escala)).join(' ou ')})`);
      } else if (d.altura < Math.round(casa.altura * casa.escala)) {
        erros.push(`pagina-inteira.png: altura ${d.altura} menor que a da janela (${Math.round(casa.altura * casa.escala)})`);
      }
    } catch (e) {
      erros.push(`pagina-inteira.png: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  for (const a of arquivos) {
    if (!ARQUIVOS_EXTRAS_ACEITOS.has(a) && !/^\d{2}-.*\.png$/.test(a)) avisos.push(`arquivo não esperado na pasta: ${a}`);
  }

  // Dado real nos textos do fluxo.
  const textos = [['titulo', fluxo.titulo], ...fluxo.quadros.flatMap((q, i) => [[`quadro ${i + 1} descricao`, q?.descricao], [`quadro ${i + 1} digitado`, q?.digitado]])];
  for (const [onde, t] of textos) {
    if (typeof t !== 'string') continue;
    for (const motivo of achadosNoTexto(t)) erros.push(`${onde}: ${motivo}`);
  }

  if (res.id && !fs.existsSync(path.join(pastaBase, '.notas', `${res.id}.md`))) {
    const base = res.id.replace(/[a-z]$/, '');
    if (!fs.existsSync(path.join(pastaBase, '.notas', `${base}.md`))) avisos.push(`sem nota .notas/${res.id}.md`);
  }

  res.ok = erros.length === 0;
  return res;
}

/**
 * Valida todas as pastas de `pasta` e varre os `.ts` de `app/e2e/marketing/`.
 * Devolve `{pasta, pastas, foraDoPadrao, varredura, totalErros}` sem imprimir nem sair.
 */
export function validarVideos(pasta = PASTA_PADRAO, { pastaTs = PASTA_MARKETING } = {}) {
  const pastas = [];
  const foraDoPadrao = [];
  if (fs.existsSync(pasta)) {
    for (const d of fs.readdirSync(pasta, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (!d.isDirectory() || d.name.startsWith('.')) continue;
      if (!PADRAO_PASTA_FLUXO.test(d.name)) foraDoPadrao.push(d.name);
      else pastas.push(validarPastaDeFluxo(pasta, d.name));
    }
  }
  const varredura = listarTs(pastaTs).flatMap((c) => varrerArquivoTs(c, path.relative(RAIZ_REPO, c).replace(/\\/g, '/')));
  const totalErros = pastas.reduce((s, p) => s + p.erros.length, 0) + varredura.length + (fs.existsSync(pasta) ? 0 : 1);
  return { pasta, existe: fs.existsSync(pasta), pastas, foraDoPadrao, varredura, totalErros };
}

/** Linhas de texto do resultado (o gerador embute as mesmas no RELATORIO.md). */
export function formatarResultado(r) {
  const linhas = [];
  if (!r.existe) linhas.push(`❌ pasta ${r.pasta} não existe`);
  for (const p of r.pastas) {
    const marca = !p.ok ? '❌' : p.completa ? '✅' : '⚠️';
    linhas.push(`${marca} ${p.nome}${p.completa ? ` (${p.quadros} quadro${p.quadros === 1 ? '' : 's'})` : ''}`);
    for (const e of p.erros) linhas.push(`   - erro: ${e}`);
    for (const a of p.avisos) linhas.push(`   - aviso: ${a}`);
  }
  for (const n of r.foraDoPadrao) linhas.push(`⚠️ ${n}: pasta fora do padrão <ID>-<nome>, não conferida`);
  if (r.varredura.length === 0) linhas.push('✅ varredura de dado real nos .ts de app/e2e/marketing: nada');
  else {
    linhas.push(`❌ varredura de dado real nos .ts de app/e2e/marketing: ${r.varredura.length} achado(s)`);
    for (const v of r.varredura) linhas.push(`   - ${v.arquivo}:${v.linha}: ${v.motivo}`);
  }
  const completas = r.pastas.filter((p) => p.completa);
  const quadros = completas.reduce((s, p) => s + p.quadros, 0);
  linhas.push(
    `Resumo: ${completas.length} pasta(s) com fluxo.json, ${completas.filter((p) => p.ok).length} sem erro, ${quadros} quadro(s); ` +
      `${r.pastas.length - completas.length} sem fluxo.json (incompleta); ${r.totalErros} erro(s).`,
  );
  return linhas;
}

export function lerArgumentoPasta(argv) {
  const i = argv.indexOf('--pasta');
  return i >= 0 && argv[i + 1] ? path.resolve(argv[i + 1]) : PASTA_PADRAO;
}

export function ehExecutadoDireto(urlDoModulo) {
  if (!process.argv[1]) return false;
  const a = path.resolve(fileURLToPath(urlDoModulo));
  const b = path.resolve(process.argv[1]);
  return process.platform === 'win32' ? a.toLowerCase() === b.toLowerCase() : a === b;
}

if (ehExecutadoDireto(import.meta.url)) {
  const r = validarVideos(lerArgumentoPasta(process.argv.slice(2)));
  console.log(`=== Validação de capturas/videos: ${r.pasta} ===`);
  for (const l of formatarResultado(r)) console.log(l);
  process.exit(r.totalErros > 0 ? 1 : 0);
}
