#!/usr/bin/env node
/**
 * Auditoria técnica binária da entrega de capturas de marketing.
 *
 * Zero dependências externas (somente módulos nativos do Node.js).
 * Uso:
 *   node app/e2e/marketing/validar-entrega.mjs
 *   node app/e2e/marketing/validar-entrega.mjs --dir <caminho/capturas/marketing>
 */

import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_REPO = path.resolve(__dirname, '../../..');

const ASSINATURA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Cor da marca Consultoria Aurora (#0F766E)
const MARCA_RGB = { r: 0x0f, g: 0x76, b: 0x6e };
const TOLERANCIA_COR_MARCA = 24;
const MIN_PIXELS_MARCA_PDF = 10;
const MIN_BYTES_PDF = 20 * 1024; // 20 KB
const MIN_CORES_DISTINTAS = 50;

const DIM_PAINEL = [{ largura: 3840, altura: 2160 }];
const DIM_PDF = [
  { largura: 1588, altura: 2246 },
  { largura: 3840, altura: 2160 },
];
const DIM_MOBILE = [{ largura: 1170, altura: 2532 }];

/** Manifesto exato dos 31 PNGs esperados. */
const MANIFESTO_PNGS = [
  { arquivo: '01-treino-serie-aberta-previa-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '02-treino-tipos-de-serie-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '03-treino-resumo-sessao-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '04-dieta-refeicao-aberta-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '05-dieta-lista-de-compras-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '06-mobilidade-rotina-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '07-atualizacao-questionario-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '08-regras-de-atencao-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '09-alunos-com-atencao-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '10-evolucao-aluno-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '11-interessados-lista-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '12-interessados-inscricao-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '13-interessado-aceito-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '14-contrato-digital-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '15-cobrancas-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '16-lembretes-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '17-recebimento-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '18-convite-em-lote-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '19-aparencia-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '19-aparencia-1920-claro.png', tipo: 'painel-claro', dimensoes: DIM_PAINEL },
  { arquivo: '20-equipe-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '21-importacao-planilha-1920-escuro.png', tipo: 'painel-escuro', dimensoes: DIM_PAINEL },
  { arquivo: '22-pdf-treino-1920-escuro.png', tipo: 'pdf', dimensoes: DIM_PDF },
  { arquivo: 'm01-aluno-inicio-390-escuro.png', tipo: 'mobile-escuro', dimensoes: DIM_MOBILE },
  { arquivo: 'm02-aluno-treino-do-dia-390-escuro.png', tipo: 'mobile-escuro', dimensoes: DIM_MOBILE },
  { arquivo: 'm03-aluno-execucao-390-escuro.png', tipo: 'mobile-escuro', dimensoes: DIM_MOBILE },
  { arquivo: 'm04-aluno-nota-exercicio-390-escuro.png', tipo: 'mobile-escuro', dimensoes: DIM_MOBILE },
  { arquivo: 'm05-aluno-compartilhar-390-escuro.png', tipo: 'mobile-escuro', dimensoes: DIM_MOBILE },
  { arquivo: 'm06-aluno-dieta-390-escuro.png', tipo: 'mobile-escuro', dimensoes: DIM_MOBILE },
  { arquivo: 'm07-aluno-atualizacao-390-escuro.png', tipo: 'mobile-escuro', dimensoes: DIM_MOBILE },
  { arquivo: 'm08-aluno-evolucao-peso-390-escuro.png', tipo: 'mobile-escuro', dimensoes: DIM_MOBILE },
];

function interpretarArgumentos(argv) {
  let pastaCapturas = path.join(RAIZ_REPO, 'capturas', 'marketing');
  let raizGit = RAIZ_REPO;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dir' && argv[i + 1]) {
      pastaCapturas = path.resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--raiz-git' && argv[i + 1]) {
      raizGit = path.resolve(argv[i + 1]);
      i += 1;
    } else if (!arg.startsWith('-')) {
      pastaCapturas = path.resolve(arg);
    }
  }

  return { pastaCapturas, raizGit };
}

function preditorPaeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function bytesPorPixel(colorType) {
  switch (colorType) {
    case 0:
      return 1; // Grayscale
    case 2:
      return 3; // RGB
    case 3:
      return 1; // Indexed (PLTE)
    case 4:
      return 2; // Grayscale + Alpha
    case 6:
      return 4; // RGBA
    default:
      throw new Error(`Tipo de cor PNG não suportado: ${colorType}`);
  }
}

/**
 * Decodifica cabeçalho IHDR, paleta PLTE (se houver) e chunks IDAT do PNG,
 * reconstruindo todas as linhas com suporte completo aos filtros 0..4
 * (None, Sub, Up, Average, Paeth) e extraindo métricas reais dos pixels.
 */
function analisarPng(caminhoArquivo, { verificarMarcaCabecalho = false } = {}) {
  const buffer = fs.readFileSync(caminhoArquivo);
  const tamanhoBytes = buffer.length;

  if (tamanhoBytes < 33 || !buffer.subarray(0, 8).equals(ASSINATURA_PNG)) {
    throw new Error('Arquivo não possui assinatura PNG válida.');
  }

  let ihdr = null;
  let plte = null;
  const chunksIdat = [];
  let offset = 8;

  while (offset + 8 <= tamanhoBytes) {
    const comprimento = buffer.readUInt32BE(offset);
    const tipo = buffer.toString('ascii', offset + 4, offset + 8);
    const inicioDados = offset + 8;
    const fimDados = inicioDados + comprimento;

    if (fimDados + 4 > tamanhoBytes) {
      throw new Error(`Chunk PNG truncado (${tipo}).`);
    }

    const dados = buffer.subarray(inicioDados, fimDados);

    if (tipo === 'IHDR') {
      if (comprimento < 13) {
        throw new Error('Chunk IHDR inválido.');
      }
      ihdr = {
        largura: dados.readUInt32BE(0),
        altura: dados.readUInt32BE(4),
        bitDepth: dados[8],
        colorType: dados[9],
        compressao: dados[10],
        filtro: dados[11],
        interlace: dados[12],
      };
    } else if (tipo === 'PLTE') {
      plte = dados;
    } else if (tipo === 'IDAT') {
      chunksIdat.push(dados);
    } else if (tipo === 'IEND') {
      break;
    }

    offset = fimDados + 4;
  }

  if (!ihdr) {
    throw new Error('Chunk IHDR não encontrado.');
  }
  if (chunksIdat.length === 0) {
    throw new Error('Nenhum chunk IDAT encontrado.');
  }
  if (ihdr.bitDepth !== 8) {
    throw new Error(`Profundidade de bits PNG não suportada: ${ihdr.bitDepth} (esperado 8).`);
  }
  if (ihdr.interlace !== 0) {
    throw new Error(`PNG entrelaçado (interlace=${ihdr.interlace}) não suportado.`);
  }
  if (ihdr.colorType === 3 && !plte) {
    throw new Error('PNG indexado sem chunk PLTE.');
  }

  const { largura, altura, colorType } = ihdr;
  const bpp = bytesPorPixel(colorType);
  const stride = largura * bpp;
  const inflado = zlib.inflateSync(Buffer.concat(chunksIdat));
  const bytesEsperados = altura * (stride + 1);

  if (inflado.length < bytesEsperados) {
    throw new Error(`Dados IDAT descomprimidos insuficientes (${inflado.length} < ${bytesEsperados}).`);
  }

  let linhaAnterior = new Uint8Array(stride);
  let linhaAtual = new Uint8Array(stride);

  const passoY = Math.max(1, Math.floor(altura / 240));
  const passoX = Math.max(1, Math.floor(largura / 240));
  const margemY = Math.max(16, Math.floor(altura * 0.04));
  const margemX = Math.max(16, Math.floor(largura * 0.04));
  const passoBorda = 4;
  const limiteCabecalhoY = Math.floor(altura * 0.25);

  let somaLumGlobal = 0;
  let somaLumGlobal2 = 0;
  let totalAmostrasGlobal = 0;

  let somaLumBordas = 0;
  let totalAmostrasBordas = 0;

  let pixelsMarcaCabecalho = 0;
  let pixelsMarcaExatos = 0;
  const coresDistintas = new Set();

  let pos = 0;

  function lerRgbNaLinha(linha, x) {
    const idx = x * bpp;
    if (colorType === 6 || colorType === 2) {
      return [linha[idx], linha[idx + 1], linha[idx + 2]];
    }
    if (colorType === 0 || colorType === 4) {
      const v = linha[idx];
      return [v, v, v];
    }
    // colorType === 3 (PLTE)
    const p = linha[idx] * 3;
    return [plte[p] ?? 0, plte[p + 1] ?? 0, plte[p + 2] ?? 0];
  }

  for (let y = 0; y < altura; y += 1) {
    const filtro = inflado[pos];
    pos += 1;

    if (filtro === 0) {
      linhaAtual.set(inflado.subarray(pos, pos + stride));
    } else if (filtro === 1) {
      for (let i = 0; i < stride; i += 1) {
        const a = i >= bpp ? linhaAtual[i - bpp] : 0;
        linhaAtual[i] = (inflado[pos + i] + a) & 0xff;
      }
    } else if (filtro === 2) {
      for (let i = 0; i < stride; i += 1) {
        linhaAtual[i] = (inflado[pos + i] + linhaAnterior[i]) & 0xff;
      }
    } else if (filtro === 3) {
      for (let i = 0; i < stride; i += 1) {
        const a = i >= bpp ? linhaAtual[i - bpp] : 0;
        const b = linhaAnterior[i];
        linhaAtual[i] = (inflado[pos + i] + ((a + b) >> 1)) & 0xff;
      }
    } else if (filtro === 4) {
      for (let i = 0; i < stride; i += 1) {
        const a = i >= bpp ? linhaAtual[i - bpp] : 0;
        const b = linhaAnterior[i];
        const c = i >= bpp ? linhaAnterior[i - bpp] : 0;
        linhaAtual[i] = (inflado[pos + i] + preditorPaeth(a, b, c)) & 0xff;
      }
    } else {
      throw new Error(`Filtro PNG desconhecido na linha ${y}: ${filtro}`);
    }

    pos += stride;

    // 1. Amostragem global (luminância média, desvio padrão e cores distintas)
    if (y % passoY === 0) {
      for (let x = 0; x < largura; x += passoX) {
        const [r, g, b] = lerRgbNaLinha(linhaAtual, x);
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        somaLumGlobal += lum;
        somaLumGlobal2 += lum * lum;
        totalAmostrasGlobal += 1;
        coresDistintas.add((r << 16) | (g << 8) | b);
      }
    }

    // 2. Amostragem de bordas/fundo
    if (y < margemY || y >= altura - margemY) {
      if (y % passoBorda === 0) {
        for (let x = 0; x < largura; x += passoBorda) {
          const [r, g, b] = lerRgbNaLinha(linhaAtual, x);
          somaLumBordas += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
          totalAmostrasBordas += 1;
        }
      }
    } else if (y % passoBorda === 0) {
      for (let x = 0; x < margemX; x += passoBorda) {
        const [r, g, b] = lerRgbNaLinha(linhaAtual, x);
        somaLumBordas += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        totalAmostrasBordas += 1;
      }
      for (let x = Math.max(margemX, largura - margemX); x < largura; x += passoBorda) {
        const [r, g, b] = lerRgbNaLinha(linhaAtual, x);
        somaLumBordas += (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        totalAmostrasBordas += 1;
      }
    }

    // 3. Verificação da cor da marca (#0F766E) no cabeçalho superior do PDF
    if (verificarMarcaCabecalho && y < limiteCabecalhoY && y % 2 === 0) {
      for (let x = 0; x < largura; x += 2) {
        const [r, g, b] = lerRgbNaLinha(linhaAtual, x);
        if (
          Math.abs(r - MARCA_RGB.r) <= TOLERANCIA_COR_MARCA &&
          Math.abs(g - MARCA_RGB.g) <= TOLERANCIA_COR_MARCA &&
          Math.abs(b - MARCA_RGB.b) <= TOLERANCIA_COR_MARCA
        ) {
          pixelsMarcaCabecalho += 1;
          if (r === MARCA_RGB.r && g === MARCA_RGB.g && b === MARCA_RGB.b) {
            pixelsMarcaExatos += 1;
          }
        }
      }
    }

    // Troca referências das linhas sem realocar memória
    const tmp = linhaAnterior;
    linhaAnterior = linhaAtual;
    linhaAtual = tmp;
  }

  const lumGlobal = totalAmostrasGlobal > 0 ? somaLumGlobal / totalAmostrasGlobal : 0;
  const variancia =
    totalAmostrasGlobal > 0 ? Math.max(0, somaLumGlobal2 / totalAmostrasGlobal - lumGlobal * lumGlobal) : 0;
  const desvioPadrao = Math.sqrt(variancia);
  const lumBordas = totalAmostrasBordas > 0 ? somaLumBordas / totalAmostrasBordas : lumGlobal;

  return {
    largura,
    altura,
    tamanhoBytes,
    lumGlobal,
    lumBordas,
    desvioPadrao,
    coresDistintas: coresDistintas.size,
    pixelsMarcaCabecalho,
    pixelsMarcaExatos,
  };
}

function formatarKb(bytes) {
  return `${(bytes / 1024).toFixed(1)} KB`;
}

function validarPngs(pastaCapturas) {
  const resultados = [];
  const falhas = [];

  for (const item of MANIFESTO_PNGS) {
    const caminho = path.join(pastaCapturas, item.arquivo);
    if (!fs.existsSync(caminho)) {
      const msg = `${item.arquivo}: arquivo ausente`;
      falhas.push(msg);
      resultados.push({
        arquivo: item.arquivo,
        ok: false,
        dimensoes: '—',
        tamanho: '—',
        luminancia: '—',
        desvio: '—',
        cores: '—',
        detalhe: 'Arquivo ausente',
      });
      continue;
    }

    try {
      const stats = analisarPng(caminho, { verificarMarcaCabecalho: item.tipo === 'pdf' });
      const problemas = [];

      const dimOk = item.dimensoes.some(
        (d) => d.largura === stats.largura && d.altura === stats.altura,
      );
      if (!dimOk) {
        const esperadas = item.dimensoes.map((d) => `${d.largura}x${d.altura}`).join(' ou ');
        problemas.push(`dimensão ${stats.largura}x${stats.altura} (esperado ${esperadas})`);
      }

      if (item.tipo === 'pdf') {
        if (stats.tamanhoBytes <= MIN_BYTES_PDF) {
          problemas.push(`tamanho ${formatarKb(stats.tamanhoBytes)} <= 20 KB`);
        }
        if (stats.lumGlobal <= 0.7) {
          problemas.push(`papel não claro (lum=${stats.lumGlobal.toFixed(3)} <= 0.70)`);
        }
        if (stats.pixelsMarcaCabecalho < MIN_PIXELS_MARCA_PDF) {
          problemas.push(
            `cor #0F766E ausente no cabeçalho (${stats.pixelsMarcaCabecalho} px < ${MIN_PIXELS_MARCA_PDF})`,
          );
        }
      } else if (item.tipo === 'painel-claro') {
        if (stats.lumBordas <= 0.65) {
          problemas.push(`fundo não claro (lumBordas=${stats.lumBordas.toFixed(3)} <= 0.65)`);
        }
      } else {
        // painel-escuro e mobile-escuro
        if (stats.lumBordas >= 0.35) {
          problemas.push(`fundo não escuro (lumBordas=${stats.lumBordas.toFixed(3)} >= 0.35)`);
        }
      }

      if (stats.desvioPadrao <= 0) {
        problemas.push('imagem uniforme (desvio padrão = 0)');
      }
      if (stats.coresDistintas <= MIN_CORES_DISTINTAS) {
        problemas.push(`poucas cores distintas (${stats.coresDistintas} <= ${MIN_CORES_DISTINTAS})`);
      }

      const ok = problemas.length === 0;
      if (!ok) {
        falhas.push(`${item.arquivo}: ${problemas.join('; ')}`);
      }

      const lumTexto =
        item.tipo === 'pdf'
          ? `média ${stats.lumGlobal.toFixed(2)}`
          : `borda ${stats.lumBordas.toFixed(2)}`;

      let detalhe = ok ? 'OK' : problemas.join('; ');
      if (ok && item.tipo === 'pdf') {
        detalhe = `OK (#0F766E: ${stats.pixelsMarcaCabecalho} px)`;
      }

      resultados.push({
        arquivo: item.arquivo,
        ok,
        dimensoes: `${stats.largura}x${stats.altura}`,
        tamanho: formatarKb(stats.tamanhoBytes),
        luminancia: lumTexto,
        desvio: stats.desvioPadrao.toFixed(3),
        cores: String(stats.coresDistintas),
        detalhe,
      });
    } catch (erro) {
      const mensagem = erro instanceof Error ? erro.message : String(erro);
      falhas.push(`${item.arquivo}: erro ao decodificar PNG (${mensagem})`);
      resultados.push({
        arquivo: item.arquivo,
        ok: false,
        dimensoes: 'ERRO',
        tamanho: '—',
        luminancia: '—',
        desvio: '—',
        cores: '—',
        detalhe: mensagem,
      });
    }
  }

  return { resultados, falhas };
}

function validarDocumentacao(pastaCapturas) {
  const falhas = [];
  const resumo = [];
  const nomesEsperados = MANIFESTO_PNGS.map((m) => m.arquivo);

  for (const doc of ['INDEX.md', 'RELATORIO.md']) {
    const caminho = path.join(pastaCapturas, doc);
    if (!fs.existsSync(caminho)) {
      falhas.push(`${doc}: arquivo não encontrado em ${pastaCapturas}`);
      resumo.push({ doc, ok: false, detalhe: 'Arquivo ausente' });
      continue;
    }

    const conteudo = fs.readFileSync(caminho, 'utf8');
    if (conteudo.trim().length === 0) {
      falhas.push(`${doc}: arquivo vazio`);
      resumo.push({ doc, ok: false, detalhe: 'Arquivo vazio' });
      continue;
    }

    if (doc === 'INDEX.md') {
      const faltando = nomesEsperados.filter((nome) => !conteudo.includes(nome));
      if (faltando.length > 0) {
        falhas.push(`${doc}: não referencia ${faltando.length} PNG(s): ${faltando.join(', ')}`);
        resumo.push({
          doc,
          ok: false,
          detalhe: `Faltam ${faltando.length}/${nomesEsperados.length} referências`,
        });
      } else {
        resumo.push({
          doc,
          ok: true,
          detalhe: `Referencia todos os ${nomesEsperados.length} PNGs`,
        });
      }
    } else if (!conteudo.includes('INDEX.md')) {
      falhas.push(`${doc}: não referencia INDEX.md`);
      resumo.push({ doc, ok: false, detalhe: 'Sem referência a INDEX.md' });
    } else {
      resumo.push({
        doc,
        ok: true,
        detalhe: 'Preenchido e referencia INDEX.md',
      });
    }
  }

  return { resumo, falhas };
}

function ehEscopoMarketingPermitido(caminho) {
  const normalizado = caminho.replace(/\\/g, '/').trim();
  if (!normalizado) return true;
  if (normalizado.startsWith('app/e2e/marketing/')) return true;
  if (normalizado.startsWith('capturas/marketing/')) return true;
  return false;
}

function ehArquivoDeMarketing(caminho) {
  const normalizado = caminho.replace(/\\/g, '/').trim().toLowerCase();
  if (!normalizado) return false;
  if (normalizado.startsWith('capturas/')) return true;
  if (normalizado.includes('marketing')) return true;
  return false;
}

function validarIntegridadeGit(raizGit) {
  const falhas = [];
  let arquivosForaDoEscopo = [];
  let totalWipExterno = 0;

  try {
    const saidaStatus = execFileSync('git', ['status', '--porcelain=v1', '-uall'], {
      cwd: raizGit,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const linhas = saidaStatus
      .split(/\r?\n/)
      .map((l) => l.trimEnd())
      .filter(Boolean);

    for (const linha of linhas) {
      const caminhoBruto = linha.slice(3).trim();
      const caminho = caminhoBruto.includes(' -> ')
        ? caminhoBruto.split(' -> ').pop().trim()
        : caminhoBruto;
      const normalizado = caminho.replace(/^"|"$/g, '').replace(/\\/g, '/');

      if (ehEscopoMarketingPermitido(normalizado)) {
        continue;
      }

      if (ehArquivoDeMarketing(normalizado)) {
        arquivosForaDoEscopo.push(normalizado);
      } else {
        totalWipExterno += 1;
      }
    }

    arquivosForaDoEscopo = [...new Set(arquivosForaDoEscopo)].sort();

    if (arquivosForaDoEscopo.length > 0) {
      falhas.push(
        `Arquivos de marketing fora do escopo permitido (app/e2e/marketing/ ou capturas/marketing/): ${arquivosForaDoEscopo.join(', ')}`,
      );
    }
  } catch (erro) {
    const mensagem = erro instanceof Error ? erro.message : String(erro);
    falhas.push(`Falha ao executar git status --porcelain: ${mensagem}`);
  }

  return { arquivosForaDoEscopo, totalWipExterno, falhas };
}

function imprimirTabela(resultados) {
  const colunas = [
    { titulo: 'Arquivo', chave: 'arquivo', largura: 45 },
    { titulo: 'Status', chave: 'status', largura: 6 },
    { titulo: 'Dimensões', chave: 'dimensoes', largura: 11 },
    { titulo: 'Tamanho', chave: 'tamanho', largura: 10 },
    { titulo: 'Luminância', chave: 'luminancia', largura: 11 },
    { titulo: 'Desvio', chave: 'desvio', largura: 7 },
    { titulo: 'Cores', chave: 'cores', largura: 7 },
    { titulo: 'Detalhes', chave: 'detalhe', largura: 36 },
  ];

  const linhaCabecalho = colunas.map((c) => c.titulo.padEnd(c.largura)).join(' | ');
  const linhaDivisoria = colunas.map((c) => '-'.repeat(c.largura)).join('-+-');

  console.log(linhaCabecalho);
  console.log(linhaDivisoria);

  for (const r of resultados) {
    const dados = { ...r, status: r.ok ? 'PASS' : 'FAIL' };
    const linha = colunas
      .map((c) => String(dados[c.chave] ?? '').padEnd(c.largura))
      .join(' | ');
    console.log(linha);
  }
}

function principal() {
  const { pastaCapturas, raizGit } = interpretarArgumentos(process.argv.slice(2));

  console.log('=== Auditoria da Entrega de Marketing ===');
  console.log(`Pasta de capturas: ${pastaCapturas}`);
  console.log(`Raiz Git:          ${raizGit}`);
  console.log('');

  const { resultados, falhas: falhasPng } = validarPngs(pastaCapturas);
  imprimirTabela(resultados);
  console.log('');

  const { resumo: resumoDocs, falhas: falhasDocs } = validarDocumentacao(pastaCapturas);
  console.log('--- Documentação (INDEX.md / RELATORIO.md) ---');
  for (const item of resumoDocs) {
    console.log(`[${item.ok ? 'PASS' : 'FAIL'}] ${item.doc}: ${item.detalhe}`);
  }
  console.log('');

  const { arquivosForaDoEscopo, totalWipExterno, falhas: falhasGit } = validarIntegridadeGit(raizGit);
  console.log('--- Integridade do Git (escopo app/e2e/marketing/ e capturas/marketing/) ---');
  if (falhasGit.length === 0) {
    console.log(
      `[PASS] Todos os arquivos de marketing estão restritos a app/e2e/marketing/ e capturas/marketing/ (WIP pré-existente ignorado: ${totalWipExterno} arquivo(s)).`,
    );
  } else if (arquivosForaDoEscopo.length > 0) {
    console.log(`[FAIL] ${arquivosForaDoEscopo.length} arquivo(s) de marketing fora do escopo permitido:`);
    for (const arq of arquivosForaDoEscopo) {
      console.log(`  - ${arq}`);
    }
  } else {
    console.log(`[FAIL] ${falhasGit[0]}`);
  }
  console.log('');

  const todasFalhas = [...falhasPng, ...falhasDocs, ...falhasGit];
  const aprovadosPng = resultados.filter((r) => r.ok).length;

  console.log(
    `Resumo: ${aprovadosPng}/${MANIFESTO_PNGS.length} PNGs aprovados | ${todasFalhas.length} falha(s) no total.`,
  );

  if (todasFalhas.length > 0) {
    console.error('\nFalhas encontradas:');
    for (const falha of todasFalhas) {
      console.error(` - ${falha}`);
    }
    process.exit(1);
  }

  console.log('Auditoria concluída com sucesso (0 falhas).');
  process.exit(0);
}

principal();
