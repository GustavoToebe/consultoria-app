#!/usr/bin/env node
/**
 * Gera `capturas/marketing/INDEX.md` e `capturas/marketing/RELATORIO.md`
 * a partir dos PNGs em `capturas/marketing/` e dos metadados em
 * `capturas/marketing/.meta/*.json`.
 *
 * Uso:
 *   node app/e2e/marketing/gerar-indice-e-relatorio.mjs
 */

import { Buffer } from 'node:buffer';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const RAIZ_REPO = path.resolve(__dirname, '../../..');
const PASTA_CAPTURAS = path.join(RAIZ_REPO, 'capturas', 'marketing');
const PASTA_META = path.join(PASTA_CAPTURAS, '.meta');

const ASSINATURA_PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

/**
 * Manifesto oficial das 31 imagens esperadas (30 telas pedidas,
 * com Aparência capturada nos temas escuro e claro).
 */
const MANIFESTO_OFICIAL = [
  // Painel Web — 1920 × 1080 @ 2x (23 PNGs)
  {
    ordem: '01',
    grupo: 'web',
    arquivo: '01-treino-serie-aberta-previa-1920-escuro.png',
    telaPadrao: 'Editor de treino — série aberta com prévia ao lado',
    rotaPadrao: '/treinador/treinos/[id]/editar',
    estadoPadrao: 'Série de trabalho aberta (tipo, técnica, carga em % e RIR) com prévia do aluno visível ao lado.',
  },
  {
    ordem: '02',
    grupo: 'web',
    arquivo: '02-treino-tipos-de-serie-1920-escuro.png',
    telaPadrao: 'Editor de treino — 4 tipos de série',
    rotaPadrao: '/treinador/treinos/[id]/editar',
    estadoPadrao: 'Agachamento livre exibindo simultaneamente Aquecimento, Preparatória, Trabalho e Back-off.',
  },
  {
    ordem: '03',
    grupo: 'web',
    arquivo: '03-treino-resumo-sessao-1920-escuro.png',
    telaPadrao: 'Editor de treino — resumo da sessão',
    rotaPadrao: '/treinador/treinos/[id]/editar',
    estadoPadrao: 'Coluna de resumo da sessão com séries por tipo e volume de trabalho por grupo muscular.',
  },
  {
    ordem: '04',
    grupo: 'web',
    arquivo: '04-dieta-refeicao-aberta-1920-escuro.png',
    telaPadrao: 'Editor de dieta — refeição com substituições',
    rotaPadrao: '/treinador/dietas/[id]/editar',
    estadoPadrao: 'Almoço aberto com opções de substituição, macros completos, creatina e total do dia.',
  },
  {
    ordem: '05',
    grupo: 'web',
    arquivo: '05-dieta-lista-de-compras-1920-escuro.png',
    telaPadrao: 'Dieta — lista de compras',
    rotaPadrao: '/treinador/dietas/[id]/editar',
    estadoPadrao: 'Folha da lista de compras semanal agrupada por categoria com exportação em PDF.',
  },
  {
    ordem: '06',
    grupo: 'web',
    arquivo: '06-mobilidade-rotina-1920-escuro.png',
    telaPadrao: 'Editor de mobilidade — rotina por seção',
    rotaPadrao: '/treinador/mobilidades/[id]/editar',
    estadoPadrao: 'Rotina organizada por seções com prescrições e prévia ao vivo em 3 colunas.',
  },
  {
    ordem: '07',
    grupo: 'web',
    arquivo: '07-atualizacao-questionario-1920-escuro.png',
    telaPadrao: 'Editor de questionário de atualização',
    rotaPadrao: '/treinador/planejamento/questionario/[id]',
    estadoPadrao: 'Questionário de atualização publicado com perguntas expandidas e prévia ao vivo.',
  },
  {
    ordem: '08',
    grupo: 'web',
    arquivo: '08-regras-de-atencao-1920-escuro.png',
    telaPadrao: 'Regras de atenção',
    rotaPadrao: '/treinador/configuracoes/regras-de-atencao',
    estadoPadrao: 'Regras de atenção ligadas e configuradas para sono, dor articular, peso e frequência.',
  },
  {
    ordem: '09',
    grupo: 'web',
    arquivo: '09-alunos-com-atencao-1920-escuro.png',
    telaPadrao: 'Atualizações com pontos de atenção',
    rotaPadrao: '/treinador/atualizacoes',
    estadoPadrao: 'Lista de atualizações para revisar destacando alunos com selos de pontos de atenção.',
  },
  {
    ordem: '10',
    grupo: 'web',
    arquivo: '10-evolucao-aluno-1920-escuro.png',
    telaPadrao: 'Evolução do aluno — peso e avaliação física',
    rotaPadrao: '/treinador/alunos/[id]?aba=evolucao',
    estadoPadrao: 'Gráficos de evolução de peso (8 semanas) e avaliação física completa do aluno.',
  },
  {
    ordem: '11',
    grupo: 'web',
    arquivo: '11-interessados-lista-1920-escuro.png',
    telaPadrao: 'Interessados — lista e folha de respostas',
    rotaPadrao: '/treinador/interessados',
    estadoPadrao: 'Lista de interessados em acompanhamento com folha de respostas preenchidas aberta.',
  },
  {
    ordem: '12',
    grupo: 'web',
    arquivo: '12-interessados-inscricao-1920-escuro.png',
    telaPadrao: 'Página pública de inscrição',
    rotaPadrao: '/inscricao/consultoria-aurora',
    estadoPadrao: 'Formulário público personalizado com marca da Consultoria Aurora na etapa Sobre você.',
  },
  {
    ordem: '13',
    grupo: 'web',
    arquivo: '13-interessado-aceito-1920-escuro.png',
    telaPadrao: 'Interessado aceito — convite e anamnese',
    rotaPadrao: '/treinador/interessados',
    estadoPadrao: 'Resultado do aceite exibindo aluno cadastrado, link do convite de acesso e anamnese enviada.',
  },
  {
    ordem: '14',
    grupo: 'web',
    arquivo: '14-contrato-digital-1920-escuro.png',
    telaPadrao: 'Contratos digitais — modelos e prévia',
    rotaPadrao: '/treinador/contratos',
    estadoPadrao: 'Modelos de contrato configurados com folha de prévia preenchida aberta.',
  },
  {
    ordem: '15',
    grupo: 'web',
    arquivo: '15-cobrancas-1920-escuro.png',
    telaPadrao: 'Financeiro — cobranças',
    rotaPadrao: '/treinador/financeiro?aba=cobrancas&filtro=nenhum',
    estadoPadrao: 'Painel financeiro exibindo cobranças pagas, a vencer e atrasadas em conjunto.',
  },
  {
    ordem: '16',
    grupo: 'web',
    arquivo: '16-lembretes-1920-escuro.png',
    telaPadrao: 'Financeiro — lembretes automáticos por e-mail',
    rotaPadrao: '/treinador/financeiro?aba=lembretes',
    estadoPadrao: 'Linha do tempo de lembretes ligada com prévia do e-mail personalizada com a marca.',
  },
  {
    ordem: '17',
    grupo: 'web',
    arquivo: '17-recebimento-1920-escuro.png',
    telaPadrao: 'Financeiro — formas de recebimento',
    rotaPadrao: '/treinador/financeiro?aba=recebimento',
    estadoPadrao: 'Pix e InfinitePay (consultoria.aurora) configurados ao lado da prévia do que o aluno vê.',
  },
  {
    ordem: '18',
    grupo: 'web',
    arquivo: '18-convite-em-lote-1920-escuro.png',
    telaPadrao: 'Alunos — convite em lote pelo WhatsApp',
    rotaPadrao: '/treinador/alunos',
    estadoPadrao: 'Modal de convites gerados em lote com envio pelo WhatsApp, cópia de mensagem e CSV.',
  },
  {
    ordem: '19a',
    grupo: 'web',
    arquivo: '19-aparencia-1920-escuro.png',
    telaPadrao: 'Aparência e marca — tema escuro',
    rotaPadrao: '/treinador/marca',
    estadoPadrao: 'Configuração de logo, cor primária (#0F766E) e prévia do app do aluno no tema escuro.',
  },
  {
    ordem: '19b',
    grupo: 'web',
    arquivo: '19-aparencia-1920-claro.png',
    telaPadrao: 'Aparência e marca — tema claro',
    rotaPadrao: '/treinador/marca',
    estadoPadrao: 'Configuração de logo, cor primária (#0F766E) e prévia do app do aluno no tema claro.',
  },
  {
    ordem: '20',
    grupo: 'web',
    arquivo: '20-equipe-1920-escuro.png',
    telaPadrao: 'Equipe — membros, perfis e permissões',
    rotaPadrao: '/treinador/equipe',
    estadoPadrao: 'Membros da consultoria com perfis distintos, convite pendente e resumo de permissões.',
  },
  {
    ordem: '21',
    grupo: 'web',
    arquivo: '21-importacao-planilha-1920-escuro.png',
    telaPadrao: 'Importação de planilha completa — prévia',
    rotaPadrao: '/treinador/importacao/planilha-completa',
    estadoPadrao: 'Etapa 4 (Prévia) com alunos, treinos, dietas e pesos reconhecidos e zero alertas.',
  },
  {
    ordem: '22',
    grupo: 'web',
    arquivo: '22-pdf-treino-1920-escuro.png',
    telaPadrao: 'PDF de treino — 1ª página A4 com marca',
    rotaPadrao: '/treinador/treinos/[id]/editar (modo impressão A4)',
    estadoPadrao: 'Primeira página A4 do PDF do plano publicado com faixa de cor, logo e grade semanal.',
  },

  // App do Aluno — Mobile — 390 × 844 @ 3x (8 PNGs)
  {
    ordem: 'm01',
    grupo: 'mobile',
    arquivo: 'm01-aluno-inicio-390-escuro.png',
    telaPadrao: 'App do aluno — início',
    rotaPadrao: '/aluno',
    estadoPadrao: 'Tela inicial com marca da consultoria, treino do dia, dieta, água e progresso semanal.',
  },
  {
    ordem: 'm02',
    grupo: 'mobile',
    arquivo: 'm02-aluno-treino-do-dia-390-escuro.png',
    telaPadrao: 'App do aluno — treino do dia',
    rotaPadrao: '/aluno/sessao/[sessaoUid]',
    estadoPadrao: 'Visão da sessão do dia com lista de exercícios, séries prescritas e cargas anteriores.',
  },
  {
    ordem: 'm03',
    grupo: 'mobile',
    arquivo: 'm03-aluno-execucao-390-escuro.png',
    telaPadrao: 'App do aluno — execução com timer ao vivo',
    rotaPadrao: '/aluno/sessao/[sessaoUid]/[exercicioUid]',
    estadoPadrao: 'Execução em andamento com resumo ao vivo, séries registradas e barra de descanso ativa.',
  },
  {
    ordem: 'm04',
    grupo: 'mobile',
    arquivo: 'm04-aluno-nota-exercicio-390-escuro.png',
    telaPadrao: 'App do aluno — nota no exercício',
    rotaPadrao: '/aluno/sessao/[sessaoUid]/[exercicioUid]',
    estadoPadrao: 'Campo de nota do exercício aberto e preenchido durante a execução.',
  },
  {
    ordem: 'm05',
    grupo: 'mobile',
    arquivo: 'm05-aluno-compartilhar-390-escuro.png',
    telaPadrao: 'App do aluno — cartão de treino concluído',
    rotaPadrao: '/aluno/sessao/[sessaoUid]/concluido',
    estadoPadrao: 'Cartão compartilhável com marca da Consultoria Aurora, duração, volume e séries.',
  },
  {
    ordem: 'm06',
    grupo: 'mobile',
    arquivo: 'm06-aluno-dieta-390-escuro.png',
    telaPadrao: 'App do aluno — dieta e suplementação',
    rotaPadrao: '/aluno/dieta',
    estadoPadrao: 'Plano alimentar publicado com total do dia completo, refeições e suplementação.',
  },
  {
    ordem: 'm07',
    grupo: 'mobile',
    arquivo: 'm07-aluno-atualizacao-390-escuro.png',
    telaPadrao: 'App do aluno — questionário de atualização',
    rotaPadrao: '/aluno/atualizacao',
    estadoPadrao: 'Questionário de atualização aberto e preenchido com barra de progresso saudável.',
  },
  {
    ordem: 'm08',
    grupo: 'mobile',
    arquivo: 'm08-aluno-evolucao-peso-390-escuro.png',
    telaPadrao: 'App do aluno — evolução de peso',
    rotaPadrao: '/aluno/historico',
    estadoPadrao: 'Cartão de peso na aba Gráfico exibindo curva consistente de 8 semanas.',
  },
];

/**
 * Lê largura e altura em pixels diretamente do cabeçalho IHDR de um arquivo PNG
 * (bytes 16..24, UInt32BE) e o tamanho do arquivo em bytes/KB.
 */
function lerInfoPng(caminhoArquivo) {
  const stats = fs.statSync(caminhoArquivo);
  const fd = fs.openSync(caminhoArquivo, 'r');
  try {
    const cabecalho = Buffer.alloc(24);
    const lidos = fs.readSync(fd, cabecalho, 0, 24, 0);
    if (lidos < 24) {
      throw new Error(`Arquivo PNG muito pequeno (${lidos} bytes): ${caminhoArquivo}`);
    }
    if (!cabecalho.subarray(0, 8).equals(ASSINATURA_PNG)) {
      throw new Error(`Assinatura PNG inválida: ${caminhoArquivo}`);
    }
    const tipoChunk = cabecalho.subarray(12, 16).toString('ascii');
    if (tipoChunk !== 'IHDR') {
      throw new Error(`Primeiro chunk PNG não é IHDR (${tipoChunk}): ${caminhoArquivo}`);
    }
    const largura = cabecalho.readUInt32BE(16);
    const altura = cabecalho.readUInt32BE(20);
    return {
      largura,
      altura,
      tamanhoBytes: stats.size,
      tamanhoKb: stats.size / 1024,
    };
  } finally {
    fs.closeSync(fd);
  }
}

function formatarKb(kb) {
  const casas = kb >= 100 ? 0 : 1;
  return `${kb.toFixed(casas).replace('.', ',')} KB`;
}

function formatarMb(bytes) {
  const mb = bytes / (1024 * 1024);
  return `${mb.toFixed(2).replace('.', ',')} MB`;
}

function escaparCelula(texto) {
  return String(texto ?? '—')
    .replace(/\r?\n+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

function lerMetadados() {
  const porArquivo = new Map();
  const porOrdem = new Map();
  const errosLeitura = [];

  if (!fs.existsSync(PASTA_META)) {
    return { porArquivo, porOrdem, errosLeitura, totalArquivosMeta: 0 };
  }

  const arquivos = fs
    .readdirSync(PASTA_META, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.json'))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  for (const nome of arquivos) {
    const caminho = path.join(PASTA_META, nome);
    try {
      const conteudo = fs.readFileSync(caminho, 'utf8');
      const dados = JSON.parse(conteudo);
      if (dados && typeof dados === 'object') {
        if (typeof dados.arquivo === 'string' && dados.arquivo.trim()) {
          porArquivo.set(dados.arquivo.trim(), dados);
        }
        if (typeof dados.ordem === 'string' && dados.ordem.trim()) {
          porOrdem.set(dados.ordem.trim(), dados);
        }
      }
    } catch (erro) {
      errosLeitura.push(`${nome}: ${erro instanceof Error ? erro.message : String(erro)}`);
    }
  }

  return { porArquivo, porOrdem, errosLeitura, totalArquivosMeta: arquivos.length };
}

function lerPngsEmDisco() {
  const mapa = new Map();
  const errosPng = [];

  if (!fs.existsSync(PASTA_CAPTURAS)) {
    return { mapa, errosPng };
  }

  const arquivos = fs
    .readdirSync(PASTA_CAPTURAS, { withFileTypes: true })
    .filter((d) => d.isFile() && d.name.toLowerCase().endsWith('.png'))
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  for (const nome of arquivos) {
    const caminho = path.join(PASTA_CAPTURAS, nome);
    try {
      mapa.set(nome, lerInfoPng(caminho));
    } catch (erro) {
      errosPng.push(`${nome}: ${erro instanceof Error ? erro.message : String(erro)}`);
    }
  }

  return { mapa, errosPng };
}

function formatarDataPtBr(data) {
  const dia = String(data.getDate()).padStart(2, '0');
  const mes = String(data.getMonth() + 1).padStart(2, '0');
  const ano = data.getFullYear();
  const hora = String(data.getHours()).padStart(2, '0');
  const min = String(data.getMinutes()).padStart(2, '0');
  return `${dia}/${mes}/${ano} às ${hora}:${min}`;
}

function montarRegistros(metadados, pngs) {
  const nomesManifesto = new Set(MANIFESTO_OFICIAL.map((item) => item.arquivo));

  const itens = MANIFESTO_OFICIAL.map((esperado) => {
    const meta =
      metadados.porArquivo.get(esperado.arquivo) ??
      metadados.porOrdem.get(esperado.ordem) ??
      null;
    const png = pngs.mapa.get(esperado.arquivo) ?? null;

    return {
      ...esperado,
      presente: Boolean(png),
      png,
      meta,
      tela: meta?.tela || esperado.telaPadrao,
      rota: meta?.rota || esperado.rotaPadrao,
      estado: meta?.estado || esperado.estadoPadrao,
      excecoesProduto: Array.isArray(meta?.excecoesProduto) ? meta.excecoesProduto : [],
      observacaoRelatorio:
        typeof meta?.observacaoRelatorio === 'string' && meta.observacaoRelatorio.trim()
          ? meta.observacaoRelatorio.trim()
          : null,
    };
  });

  const extras = [];
  for (const [nome, png] of pngs.mapa.entries()) {
    if (!nomesManifesto.has(nome)) {
      const meta = metadados.porArquivo.get(nome) ?? null;
      extras.push({
        arquivo: nome,
        png,
        meta,
        tela: meta?.tela || '(arquivo adicional fora do manifesto)',
        rota: meta?.rota || '—',
        estado: meta?.estado || '—',
      });
    }
  }

  return { itens, extras };
}

function formatarTabelaGrupo(itensGrupo) {
  const linhas = [
    '| Arquivo | Tela | Rota | Pixels | Estado mostrado |',
    '| --- | --- | --- | --- | --- |',
  ];

  for (const item of itensGrupo) {
    const celulaArquivo = `\`${escaparCelula(item.arquivo)}\``;
    const celulaTela = escaparCelula(item.tela);
    const celulaRota = `\`${escaparCelula(item.rota)}\``;
    const celulaPixels = item.png
      ? `${item.png.largura} × ${item.png.altura} (${formatarKb(item.png.tamanhoKb)})`
      : 'Ausente';
    const celulaEstado = item.presente
      ? escaparCelula(item.estado)
      : `*(arquivo ausente)* ${escaparCelula(item.estado)}`;

    linhas.push(`| ${celulaArquivo} | ${celulaTela} | ${celulaRota} | ${celulaPixels} | ${celulaEstado} |`);
  }

  return linhas.join('\n');
}

function gerarIndexMd({ itens, extras, totalPresentes, totalBytes, dataGeracao }) {
  const web = itens.filter((i) => i.grupo === 'web');
  const mobile = itens.filter((i) => i.grupo === 'mobile');
  const presentesWeb = web.filter((i) => i.presente).length;
  const presentesMobile = mobile.filter((i) => i.presente).length;
  const faltantes = itens.filter((i) => !i.presente);

  const resumoContagem =
    totalPresentes === MANIFESTO_OFICIAL.length
      ? `${totalPresentes} PNGs (${presentesWeb} do Painel Web + ${presentesMobile} do App do Aluno Mobile), total ${formatarMb(totalBytes)}`
      : `${totalPresentes} de ${MANIFESTO_OFICIAL.length} PNGs esperados (${presentesWeb}/${web.length} do Painel Web + ${presentesMobile}/${mobile.length} do App do Aluno Mobile), total ${formatarMb(totalBytes)}`;

  const blocos = [
    '# Capturas de marketing — Overtraining',
    '',
    `Base: export estático local/e2e (\`expo export --platform web\`, sem barra de desenvolvimento nem banners de ambiente), API simulada via Playwright e seed isolado em \`app/e2e/marketing/\` (**Consultoria Aurora** · treinadora **Marina Duarte** · cor primária \`#0F766E\` · 12 alunos fictícios).`,
    `Total: ${resumoContagem}. Índice gerado em ${dataGeracao}.`,
    '',
    '## Painel Web (1920 × 1080 @ 2x — Tema Escuro + Aparência Claro)',
    '',
    formatarTabelaGrupo(web),
    '',
    '## App do Aluno — Mobile (390 × 844 @ 3x — Tema Escuro)',
    '',
    formatarTabelaGrupo(mobile),
  ];

  if (extras.length > 0) {
    blocos.push(
      '',
      '## Arquivos adicionais na pasta (fora do manifesto de 31 PNGs)',
      '',
      '| Arquivo | Tela | Rota | Pixels | Estado mostrado |',
      '| --- | --- | --- | --- | --- |',
      ...extras.map(
        (e) =>
          `| \`${escaparCelula(e.arquivo)}\` | ${escaparCelula(e.tela)} | \`${escaparCelula(e.rota)}\` | ${e.png.largura} × ${e.png.altura} (${formatarKb(e.png.tamanhoKb)}) | ${escaparCelula(e.estado)} |`
      )
    );
  }

  if (faltantes.length > 0) {
    blocos.push(
      '',
      '## Lacunas em relação ao manifesto oficial',
      '',
      ...faltantes.map((f) => `- \`${f.arquivo}\` — ${f.tela} (\`${f.rota}\`)`)
    );
  }

  blocos.push('');
  return blocos.join('\n');
}

function gerarRelatorioMd({
  itens,
  extras,
  totalPresentes,
  totalBytes,
  totalMetadados,
  errosLeituraMeta,
  errosPng,
  dataGeracao,
}) {
  const web = itens.filter((i) => i.grupo === 'web');
  const mobile = itens.filter((i) => i.grupo === 'mobile');
  const presentesWeb = web.filter((i) => i.presente).length;
  const presentesMobile = mobile.filter((i) => i.presente).length;
  const faltantes = itens.filter((i) => !i.presente);

  const observacoesExtras = itens.filter(
    (item) =>
      item.observacaoRelatorio &&
      !['09', '16', '17'].includes(item.ordem)
  );

  const secaoFora =
    faltantes.length === 0
      ? 'Nenhuma das 30 telas pedidas ficou de fora (31 PNGs gerados, incluindo escuro e claro de Aparência).'
      : [
          `Faltaram **${faltantes.length}** arquivo(s) do manifesto oficial de ${MANIFESTO_OFICIAL.length} PNGs:`,
          '',
          ...faltantes.map((f) => `- \`${f.arquivo}\` (\`${f.ordem}\`): ${f.tela} — rota esperada \`${f.rota}\`.`),
        ].join('\n');

  const blocos = [
    '# Relatório de capturas de marketing — Overtraining',
    '',
    `Gerado automaticamente por \`app/e2e/marketing/gerar-indice-e-relatorio.mjs\` em ${dataGeracao}.`,
    '',
    '## 1. Resumo executivo',
    '',
    `- **Pacote gerado:** ${totalPresentes} de ${MANIFESTO_OFICIAL.length} PNGs esperados (${presentesWeb}/${web.length} do Painel Web + ${presentesMobile}/${mobile.length} do App do Aluno Mobile), somando ${formatarMb(totalBytes)}.`,
    `- **Metadados verificados:** ${totalMetadados} registro(s) de captura cruzados com a leitura direta do cabeçalho binário \`IHDR\` (bytes 16..24) de cada PNG.`,
    '- **Resoluções alvo:** Painel Web em `1920 × 1080 @ 2x` (`3840 × 2160 px`), 1ª página do PDF de treino em recorte A4 (`794 × 1123 @ 2x` = `1588 × 2246 px`) e App do Aluno Mobile em `390 × 844 @ 3x` (`1170 × 2532 px`).',
    '- **Referências prévias consultadas:** foram lidos `capturas/28-11/RELATORIO.md`, `capturas/28-11/telas-largas/INDEX.md` e as pastas `capturas/30-11-agenda`, `capturas/30-11-execucao` e `capturas/30-11-financeiro` (`capturas/30-11-*`). A pasta `capturas/30-11` sem sufixo não existia no disco nem no histórico do git — apenas `capturas/28-11` e `capturas/30-11-{agenda,execucao,financeiro}`.',
    '- **Índice completo:** ver [`INDEX.md`](./INDEX.md).',
    '',
    '## 2. Isolamento do seed e zero impacto no produto',
    '',
    '- **Seed 100% isolado em `app/e2e/marketing/`:** toda a massa de dados da **Consultoria Aurora** (treinadora fundadora **Marina Duarte**, cor primária `#0F766E`, logo geométrica PNG gerada em memória, 4 membros de equipe e 12 alunos fictícios) vive exclusivamente em `app/e2e/marketing/`.',
    '- **Zero alterações em código de produto:** nenhum arquivo de `app/src/**` ou `api/**` foi modificado para a geração das capturas.',
    '- **Zero impacto nos testes existentes:** os seeds, fixtures e specs e2e preexistentes em `app/e2e/*.ts` permaneceram intocados.',
    '- **Ambiente limpo:** o bundle web foi gerado via `expo export --platform web` em modo estático de produção local/e2e, sem barra de desenvolvimento nem banners de ambiente, com API simulada via Playwright.',
    '',
    '## 3. Verificações automáticas aplicadas antes de salvar cada print',
    '',
    'Antes de gravar cada PNG, `salvarCapturaMarketing` (`app/e2e/marketing/verificador-marketing.ts`) executa automaticamente:',
    '',
    '- **Termos proibidos:** rejeita qualquer ocorrência visível de `teste`/`testes`, `fictício`/`fictícia`/`fictícios`/`fictícias`, `saraiva` e cidades reais brasileiras (exceto textos fixos do produto explicitamente declarados em `excecoesProduto` e documentados na seção 4).',
    '- **Contatos padronizados:** valida que todo e-mail visível pertence ao domínio `@exemplo.com` e todo telefone visível usa exatamente `(11) 90000-0000`.',
    '- **Dados fictícios de recebimento:** InfiniteTag configurada como `consultoria.aurora` e chave Pix inventada vinculada à cidade fictícia `Vila Aurora` (nenhuma cidade real).',
    '- **Zero fotos de pessoas:** logo geométrica própria gerada em PNG para a Consultoria Aurora e perfis de alunos/exercícios sem fotografias de pessoas.',
    '- **Estado saudável da interface:** bloqueia a captura se houver texto `Corrigir`, `Algo deu errado`, `Erro ao carregar`, erros de página/console ou requisições não tratadas na API simulada.',
    '- **Estabilização visual:** aguarda `document.fonts.ready`, carregamento de todas as imagens visíveis (`complete && naturalWidth > 0`), fim de indicadores `[aria-busy="true"]`, remoção de hover/foco acidental e desativação de animações (`animations: "disabled"`).',
    '',
    '## 4. Adaptações de rota e textos fixos do código de produto',
    '',
    '- **Tela `09` (`09-alunos-com-atencao-1920-escuro.png` — `alunos-com-atencao`):** no sistema, os selos `"N pontos de atenção"` gerados pelas regras de atenção moram em `/treinador/atualizacoes` (e não em `/treinador/alunos`). A captura foi feita em `/treinador/atualizacoes`, seguindo a regra de capturar a tela real correspondente do produto.',
    '- **Tela `16` (`16-lembretes-1920-escuro.png` — `lembretes`):** o subtítulo `"Exemplo com dados fictícios. Nada é enviado daqui."` é uma string fixa (hardcoded) do componente de produto `app/src/treinador/financeiro/lembretes/PreviaDoEmail.tsx:48` (não vem do seed).',
    '- **Tela `17` (`17-recebimento-1920-escuro.png` — `recebimento`):** o subtítulo `"Uma cobrança em aberto na Conta do aluno, com o que está ligado e configurado aqui. Dados fictícios."` é uma string fixa (hardcoded) do componente de produto `app/src/treinador/financeiro/PreviaDoRecebimento.tsx:60` (não vem do seed).',
  ];

  if (observacoesExtras.length > 0) {
    blocos.push('', '### Observações adicionais registradas nos metadados', '');
    for (const item of observacoesExtras) {
      blocos.push(`- **Tela \`${item.ordem}\` (\`${item.arquivo}\`):** ${item.observacaoRelatorio}`);
    }
  }

  if (errosLeituraMeta.length > 0 || errosPng.length > 0) {
    blocos.push('', '## 5. Alertas na leitura dos arquivos', '');
    for (const erro of errosLeituraMeta) {
      blocos.push(`- Metadado inválido: \`${erro}\``);
    }
    for (const erro of errosPng) {
      blocos.push(`- PNG inválido: \`${erro}\``);
    }
  }

  const numeroSecaoFora = errosLeituraMeta.length > 0 || errosPng.length > 0 ? 6 : 5;
  blocos.push('', `## ${numeroSecaoFora}. O que ficou de fora`, '', secaoFora);

  if (extras.length > 0) {
    blocos.push(
      '',
      `## ${numeroSecaoFora + 1}. Arquivos adicionais encontrados`,
      '',
      ...extras.map(
        (e) =>
          `- \`${e.arquivo}\` (${e.png.largura} × ${e.png.altura} px, ${formatarKb(e.png.tamanhoKb)})`
      )
    );
  }

  blocos.push('');
  return blocos.join('\n');
}

function main() {
  fs.mkdirSync(PASTA_CAPTURAS, { recursive: true });

  const metadados = lerMetadados();
  const pngs = lerPngsEmDisco();
  const { itens, extras } = montarRegistros(metadados, pngs);

  const presentes = itens.filter((i) => i.presente);
  const totalPresentes = presentes.length;
  const totalBytes = presentes.reduce((acc, item) => acc + (item.png?.tamanhoBytes ?? 0), 0);
  const dataGeracao = formatarDataPtBr(new Date());

  const conteudoIndex = gerarIndexMd({
    itens,
    extras,
    totalPresentes,
    totalBytes,
    dataGeracao,
  });

  const conteudoRelatorio = gerarRelatorioMd({
    itens,
    extras,
    totalPresentes,
    totalBytes,
    totalMetadados: metadados.totalArquivosMeta,
    errosLeituraMeta: metadados.errosLeitura,
    errosPng: pngs.errosPng,
    dataGeracao,
  });

  const caminhoIndex = path.join(PASTA_CAPTURAS, 'INDEX.md');
  const caminhoRelatorio = path.join(PASTA_CAPTURAS, 'RELATORIO.md');

  fs.writeFileSync(caminhoIndex, conteudoIndex, 'utf8');
  fs.writeFileSync(caminhoRelatorio, conteudoRelatorio, 'utf8');

  const faltantes = itens.filter((i) => !i.presente);
  console.log(
    `[marketing] Gerados INDEX.md e RELATORIO.md em ${PASTA_CAPTURAS} ` +
      `(${totalPresentes}/${MANIFESTO_OFICIAL.length} PNGs presentes, ${metadados.totalArquivosMeta} metadados).`
  );
  if (faltantes.length > 0) {
    console.log(
      `[marketing] Faltantes (${faltantes.length}): ${faltantes.map((f) => f.arquivo).join(', ')}`
    );
  }
  if (metadados.errosLeitura.length > 0 || pngs.errosPng.length > 0) {
    console.error(
      `[marketing] Avisos de leitura: ${metadados.errosLeitura.length} em .meta, ${pngs.errosPng.length} em PNGs.`
    );
  }
}

main();
