#!/usr/bin/env node
/**
 * Gera `INDEX.md` e `RELATORIO.md` de `capturas/videos/` a partir das pastas de fluxo (`fluxo.json`) e das notas
 * em `.notas/<ID>.md` e `.notas/_geral.md`. Nada é inventado: o que não está nas pastas ou nas notas não aparece.
 *
 * Uso:
 *   node app/e2e/marketing/gerar-indice-videos.mjs [--pasta capturas/videos]
 */

import fs from 'node:fs';
import path from 'node:path';

import { ehExecutadoDireto, formatarResultado, lerArgumentoPasta, validarVideos } from './validar-videos.mjs';

/** Tabela fixa de lotes do roteiro. */
const LOTES = [
  { numero: 0, titulo: 'Lote 0: dois vídeos prioritários', ids: ['D01', 'D02'] },
  { numero: 1, titulo: 'Lote 1: os dez vídeos já roteirizados', ids: ['P01', 'P03', 'P06', 'P09', 'P11', 'P13', 'P14', 'P15', 'P16', 'A02'] },
  {
    numero: 2,
    titulo: 'Lote 2: app do aluno, telas novas e redesenhadas',
    ids: ['A01', 'A03', 'A04', 'A05', 'A06', 'A07', 'A08', 'A09', 'A10', 'A11', 'A12', 'A13'],
  },
  { numero: 3, titulo: 'Lote 3: restante do painel', ids: ['P02', 'P04', 'P05', 'P07', 'P08', 'P10', 'P12', 'P17', 'P18', 'P19', 'M01'] },
  { numero: 4, titulo: 'Lote 4: Android, fora do app (PR #148)', ids: ['N01', 'N02', 'N03', 'N04', 'N05'] },
  { numero: 5, titulo: 'Lote 5: complemento de 04/12 (lista de compras, escolha do modo, fonte do nome)', ids: ['P06b', 'D02b', 'P15b'] },
  { numero: 6, titulo: 'Lote 6: complemento 2 de 04/12 (documentos PDF)', ids: ['P20'] },
];
/** IDs com letra que são fluxos próprios (pasta e nota próprias), não variações do ID sem a letra. */
const IDS_PROPRIOS = new Set(['P06b', 'D02b', 'P15b']);
/** D01 não tem pasta própria: é montado com quadros destes fluxos (roteiro, Lote 0). */
const PARTES_DO_D01 = ['P01', 'P03', 'P06', 'P07', 'A01', 'A05', 'A06'];
const SECOES_DA_NOTA = ['Feito', 'Ficou de fora', 'Textos fixos do produto', 'Defeitos do app', 'Observações'];
const SECAO_DO_D02 = 'Descrição do modo (com as palavras da interface)';
/** Seções a mais que o roteiro pede na nota de certos fluxos (entram no RELATORIO depois das cinco). */
const SECOES_EXTRAS = {
  D02: [SECAO_DO_D02],
  P20: ['O que "Personalizar este modelo" deixa mudar', 'Em quais PDFs o modelo vale', 'A cor do PDF segue a cor da marca?'],
};
const SUPERFICIE_NO_INDICE = { painel: 'painel', aluno: 'aluno', publico: 'público', misto: 'misto', android: 'android' };

const idBase = (id) => (IDS_PROPRIOS.has(id) ? id : id.replace(/[a-z]$/, ''));

function lerNota(pasta, id) {
  for (const nome of [id, idBase(id)]) {
    const c = path.join(pasta, '.notas', `${nome}.md`);
    if (fs.existsSync(c)) return fs.readFileSync(c, 'utf8').replace(/\r\n/g, '\n');
  }
  return null;
}

/** Corpo da seção `## <titulo>` (até o próximo cabeçalho de nível 1 ou 2, fora de bloco de código). */
export function secaoDaNota(texto, titulo) {
  if (!texto) return null;
  const linhas = texto.split('\n');
  let dentro = false;
  let emCodigo = false;
  const corpo = [];
  for (const linha of linhas) {
    if (/^\s*(```|~~~)/.test(linha)) emCodigo = !emCodigo;
    const cab = !emCodigo && /^(#{1,2})\s+(.*)$/.exec(linha);
    if (cab) {
      if (dentro) break;
      dentro = cab[1] === '##' && cab[2].trim().toLowerCase() === titulo.toLowerCase();
      continue;
    }
    if (dentro) corpo.push(linha);
  }
  if (!dentro && corpo.length === 0) return null;
  return corpo.join('\n').trim();
}

/** Acrescenta `n` níveis a todos os cabeçalhos fora de bloco de código. */
export function rebaixar(texto, n) {
  let emCodigo = false;
  return texto
    .split('\n')
    .map((linha) => {
      if (/^\s*(```|~~~)/.test(linha)) emCodigo = !emCodigo;
      return !emCodigo && /^#{1,6}\s/.test(linha) ? `${'#'.repeat(n)}${linha}` : linha;
    })
    .join('\n');
}

const primeiraLinha = (texto) => (texto ?? '').split('\n').map((l) => l.trim()).find((l) => l.length > 0) ?? '';
const celula = (t) => String(t ?? '').replace(/^[-*]\s+/, '').replace(/\r?\n+/g, ' ').replace(/\|/g, '\\|').trim() || '—';

/** A12 vai para o Lote 4 só se a nota dele disser isso. */
function a12NoLote4(pasta) {
  return /(foi|vai|passou|movid[oa]|fica)\s+para\s+o\s+lote\s*4/i.test(lerNota(pasta, 'A12') ?? '');
}

function loteDe(id, pasta) {
  const base = idBase(id);
  if (base === 'A12' && a12NoLote4(pasta)) return 4;
  return LOTES.find((l) => l.ids.includes(base))?.numero ?? null;
}

function tamanhoDaPasta(dir) {
  let total = 0;
  for (const d of fs.readdirSync(dir, { withFileTypes: true })) {
    const c = path.join(dir, d.name);
    total += d.isDirectory() ? tamanhoDaPasta(c) : fs.statSync(c).size;
  }
  return total;
}

/** Motivo de um ID previsto sem pasta: `## Ficou de fora` da nota, senão o `_geral.md`, senão "sem nota". */
function motivoDeFora(pasta, id, geral) {
  const nota = lerNota(pasta, id);
  if (nota) {
    const fora = secaoDaNota(nota, 'Ficou de fora');
    return fora ? fora.replace(/\n+/g, ' ') : `nota .notas/${id}.md sem a seção "Ficou de fora"`;
  }
  if (geral) {
    const re = new RegExp(`(^|[^A-Za-z0-9])${id}([^0-9a-z]|$)`);
    const lote = LOTES.find((l) => l.ids.includes(id));
    let titulo = null;
    let porLote = null;
    for (const linha of geral.split('\n')) {
      const cab = /^#{1,6}\s+(.*)$/.exec(linha);
      if (cab) {
        titulo = cab[1].trim();
        if (!porLote && lote && new RegExp(`lote\\s*${lote.numero}(\\D|$)`, 'i').test(titulo)) porLote = titulo;
        continue;
      }
      if (re.test(linha)) return `${titulo ?? linha.trim().slice(0, 200)} (ver "Notas gerais da sessão")`;
    }
    if (porLote) return `${porLote} (ver "Notas gerais da sessão")`;
  }
  return 'sem nota';
}

function gerarIndex(fluxos, dataGeracao) {
  const linhas = [
    '# Capturas para vídeos — índice',
    '',
    `Gerado por \`app/e2e/marketing/gerar-indice-videos.mjs\` em ${dataGeracao}. Detalhes em [RELATORIO.md](./RELATORIO.md).`,
    '',
    '| ID | Título | Superfície | Quadros | Página inteira | Lote | Observações |',
    '| --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const f of fluxos) {
    linhas.push(
      `| [${f.id}](./${f.nome}/) | ${celula(f.titulo)} | ${SUPERFICIE_NO_INDICE[f.superficie] ?? celula(f.superficie)} | ${f.quadros} | ${f.paginaInteira ? 'sim' : 'não'} | ${f.lote ?? '—'} | ${celula(primeiraLinha(secaoDaNota(f.nota, 'Observações')))} |`,
    );
  }
  if (fluxos.length === 0) linhas.push('| — | Nenhum fluxo entregue | — | — | — | — | — |');
  linhas.push('');
  return linhas.join('\n');
}

function blocoDoFluxo(f) {
  const linhas = [`### ${f.id} · ${f.titulo}`, '', `Pasta \`${f.nome}/\`, ${f.quadros} quadro(s), superfície ${SUPERFICIE_NO_INDICE[f.superficie] ?? f.superficie}${f.paginaInteira ? ', com `pagina-inteira.png`' : ''}.`, ''];
  if (!f.nota) return [...linhas, 'Sem nota.', ''];
  const secoes = [...SECOES_DA_NOTA, ...(SECOES_EXTRAS[idBase(f.id)] ?? [])];
  for (const s of secoes) {
    const corpo = secaoDaNota(f.nota, s);
    linhas.push(`#### ${s}`, '', corpo === null ? '(seção ausente na nota)' : corpo ? rebaixar(corpo, 2) : '(vazia)', '');
  }
  return linhas;
}

function gerarRelatorio({ pasta, fluxos, resultado, totalBytes, foraDoPacote, geral, dataGeracao }) {
  const totalQuadros = fluxos.reduce((s, f) => s + f.quadros, 0);
  const linhas = [
    '# Capturas para vídeos — relatório',
    '',
    `Gerado por \`app/e2e/marketing/gerar-indice-videos.mjs\` em ${dataGeracao}.`,
    '',
    'Sequências de quadros por fluxo, para montar fora do repositório o vídeo de demonstração do produto e os vídeos curtos por funcionalidade. ' +
      'Cada pasta `<ID>-<nome>/` tem os quadros `NN-<passo>.png` na ordem, o `fluxo.json` (toque, foco e rolagem de cada quadro) e, nas telas que rolam, `pagina-inteira.png`. ' +
      'Dados só da Consultoria Aurora (fictícios). Índice em [INDEX.md](./INDEX.md).',
    '',
    '## Resumo',
    '',
    `- Fluxos: ${fluxos.length}`,
    `- Quadros: ${totalQuadros}`,
    `- Tamanho: ${(totalBytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`,
    `- Validação (\`validar-videos.mjs\`): ${resultado.totalErros === 0 ? 'sem erro' : `${resultado.totalErros} erro(s)`}`,
    '',
    '```text',
    ...formatarResultado(resultado),
    '```',
    '',
    'Nas seções abaixo, os títulos das notas (`##`) aparecem dois níveis abaixo (`####`), para ficarem dentro do fluxo.',
    '',
  ];

  for (const lote of LOTES) {
    linhas.push(`## ${lote.titulo}`, '');
    const doLote = fluxos.filter((f) => f.lote === lote.numero);
    if (lote.numero === 0) {
      const partes = PARTES_DO_D01.map((id) => {
        const f = fluxos.find((x) => idBase(x.id) === id);
        return `${id} ${f ? `(\`${f.nome}/\`, ${f.quadros} quadro(s))` : '(sem pasta)'}`;
      });
      linhas.push('### D01 · Montagem de treino, dieta e mobilidade', '', `Sem pasta própria: usa os quadros de ${partes.join(', ')}.`, '');
      const notaD01 = lerNota(pasta, 'D01');
      if (notaD01) for (const s of SECOES_DA_NOTA) {
        const corpo = secaoDaNota(notaD01, s);
        if (corpo) linhas.push(`#### ${s}`, '', rebaixar(corpo, 2), '');
      }
    }
    for (const f of doLote) linhas.push(...blocoDoFluxo(f));
    if (doLote.length === 0 && lote.numero !== 0) linhas.push('Nenhum fluxo entregue neste lote.', '');
  }

  const semLote = fluxos.filter((f) => f.lote === null);
  if (semLote.length > 0) {
    linhas.push('## Fora da tabela de lotes', '');
    for (const f of semLote) linhas.push(...blocoDoFluxo(f));
  }

  linhas.push('## Ficou de fora do pacote', '');
  if (foraDoPacote.length === 0) linhas.push('Nenhum fluxo previsto ficou sem pasta.');
  else for (const { id, motivo } of foraDoPacote) linhas.push(`- ${id}: ${motivo}`);
  linhas.push('');

  if (geral) linhas.push('## Notas gerais da sessão', '', rebaixar(geral.trim(), 1), '');
  return linhas.join('\n');
}

function formatarDataPtBr(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} às ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function gerarIndiceVideos(pasta) {
  const resultado = validarVideos(pasta);
  const lote4ComA12 = a12NoLote4(pasta);
  const fluxos = resultado.pastas
    .filter((p) => p.completa && p.fluxo)
    .map((p) => {
      // O ID vem da pasta; divergência com o fluxo.json já sai como erro na validação.
      const id = p.id;
      return {
        nome: p.nome,
        id,
        titulo: p.fluxo.titulo ?? '—',
        superficie: p.fluxo.superficie,
        quadros: p.quadros,
        paginaInteira: fs.existsSync(path.join(pasta, p.nome, 'pagina-inteira.png')),
        lote: loteDe(id, pasta),
        nota: lerNota(pasta, id),
      };
    });
  const totalBytes = fluxos.reduce((s, f) => s + tamanhoDaPasta(path.join(pasta, f.nome)), 0);
  const geralCaminho = path.join(pasta, '.notas', '_geral.md');
  const geral = fs.existsSync(geralCaminho) ? fs.readFileSync(geralCaminho, 'utf8').replace(/\r\n/g, '\n') : null;
  const entregues = new Set(fluxos.map((f) => idBase(f.id)));
  const foraDoPacote = LOTES.flatMap((l) => l.ids)
    .filter((id) => id !== 'D01' && !entregues.has(id))
    .map((id) => {
      const pastaSemFluxo = resultado.pastas.find((p) => p.id && idBase(p.id) === id);
      const motivo = pastaSemFluxo
        ? `pasta \`${pastaSemFluxo.nome}/\` sem fluxo.json válido (ver a validação no Resumo)`
        : motivoDeFora(pasta, id, geral);
      return { id, motivo };
    });

  const dataGeracao = formatarDataPtBr(new Date());
  fs.mkdirSync(pasta, { recursive: true });
  fs.writeFileSync(path.join(pasta, 'INDEX.md'), gerarIndex(fluxos, dataGeracao), 'utf8');
  fs.writeFileSync(path.join(pasta, 'RELATORIO.md'), gerarRelatorio({ pasta, fluxos, resultado, totalBytes, foraDoPacote, geral, dataGeracao }), 'utf8');
  return { resultado, fluxos, foraDoPacote, lote4ComA12 };
}

if (ehExecutadoDireto(import.meta.url)) {
  const pasta = lerArgumentoPasta(process.argv.slice(2));
  const { resultado, fluxos, foraDoPacote, lote4ComA12 } = gerarIndiceVideos(pasta);
  console.log(`[videos] INDEX.md e RELATORIO.md gravados em ${pasta}: ${fluxos.length} fluxo(s), ${fluxos.reduce((s, f) => s + f.quadros, 0)} quadro(s).`);
  console.log(`[videos] A12 no Lote ${lote4ComA12 ? 4 : 2}. Sem pasta: ${foraDoPacote.map((f) => f.id).join(', ') || 'nenhum'}.`);
  if (resultado.totalErros > 0) console.log(`[videos] A validação tem ${resultado.totalErros} erro(s); está no RELATORIO.md.`);
}
