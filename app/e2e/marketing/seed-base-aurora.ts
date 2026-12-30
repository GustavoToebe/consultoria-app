import zlib from 'node:zlib';

import type { Page } from '@playwright/test';

import type {
  ConsultoriaResponse,
  EuResponse,
  LoginResponse,
  Marca,
  PainelAluno,
  PainelTreinador,
  UsuarioResumo,
} from '../../src/api/tipos';
import { erroApi, simularApi, type RespostasApi } from '../api-falsa';

export const HOJE_DATA = '2026-11-30';
export const HOJE_ISO_TREINADORA = '2026-11-30T14:30:00-03:00';
export const HOJE_ISO_ALUNO = '2026-11-30T18:24:15-03:00';

export const CONSULTORIA_AURORA_ID = 'a1000000-0000-4000-8000-000000000001';
export const COR_MARCA_AURORA = '#0F766E';

export const MARCA_AURORA: Marca = {
  id: CONSULTORIA_AURORA_ID,
  nome: 'Consultoria Aurora',
  corPrimaria: COR_MARCA_AURORA,
  fonteTitulo: 'PADRAO',
  temaPadrao: 'ESCURO',
  logoUrl: '/consultoria/marca/logo?v=1',
  temaPdf: 'CLASSICO',
  opcoesPdf: null,
  mostrarViaOvertraining: true,
};

export const TREINADORA_AURORA = {
  id: 'a1000000-0000-4000-8000-000000000010',
  nome: 'Marina Duarte',
  email: 'marina.duarte@exemplo.com',
  papel: 'TREINADOR' as const,
  consultoriaId: CONSULTORIA_AURORA_ID,
};

export interface AlunoSeedAurora {
  id: string;
  usuarioId: string | null;
  nome: string;
  email: string | null;
  telefone: string;
  temAcesso: boolean;
  objetivo: string;
  dataInicio: string;
}

export const ALUNOS_AURORA: readonly AlunoSeedAurora[] = [
  {
    id: 'a1000000-0000-4000-8000-000000000101',
    usuarioId: 'a1000000-0000-4000-8000-000000000201',
    nome: 'Lucas Almeida',
    email: 'lucas.almeida@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Hipertrofia e recomposição corporal',
    dataInicio: '2026-08-10',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000102',
    usuarioId: 'a1000000-0000-4000-8000-000000000202',
    nome: 'Camila Rocha',
    email: 'camila.rocha@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Redução de gordura e condicionamento',
    dataInicio: '2026-09-01',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000103',
    usuarioId: 'a1000000-0000-4000-8000-000000000203',
    nome: 'Pedro Henrique Costa',
    email: 'pedro.costa@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Ganho de massa muscular',
    dataInicio: '2026-07-15',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000104',
    usuarioId: 'a1000000-0000-4000-8000-000000000204',
    nome: 'Juliana Ferreira',
    email: 'juliana.ferreira@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Fortalecimento e definição',
    dataInicio: '2026-08-20',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000105',
    usuarioId: 'a1000000-0000-4000-8000-000000000205',
    nome: 'Gabriel Ribeiro',
    email: 'gabriel.ribeiro@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Hipertrofia de membros superiores',
    dataInicio: '2026-06-12',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000106',
    usuarioId: 'a1000000-0000-4000-8000-000000000206',
    nome: 'Fernanda Martins',
    email: 'fernanda.martins@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Recomposição corporal',
    dataInicio: '2026-09-14',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000107',
    usuarioId: 'a1000000-0000-4000-8000-000000000207',
    nome: 'Bruno Carvalho',
    email: 'bruno.carvalho@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Força e condicionamento geral',
    dataInicio: '2026-07-03',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000108',
    usuarioId: 'a1000000-0000-4000-8000-000000000208',
    nome: 'Larissa Gomes',
    email: 'larissa.gomes@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Hipertrofia de membros inferiores',
    dataInicio: '2026-10-05',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000109',
    usuarioId: 'a1000000-0000-4000-8000-000000000209',
    nome: 'Matheus Santana',
    email: 'matheus.santana@exemplo.com',
    telefone: '(11) 90000-0000',
    temAcesso: true,
    objetivo: 'Ganho de força e mobilidade',
    dataInicio: '2026-10-19',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000110',
    usuarioId: null,
    nome: 'Amanda Oliveira',
    email: null,
    telefone: '(11) 90000-0000',
    temAcesso: false,
    objetivo: 'Condicionamento e emagrecimento',
    dataInicio: '2026-11-25',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000111',
    usuarioId: null,
    nome: 'Diego Nascimento',
    email: null,
    telefone: '(11) 90000-0000',
    temAcesso: false,
    objetivo: 'Hipertrofia muscular',
    dataInicio: '2026-11-26',
  },
  {
    id: 'a1000000-0000-4000-8000-000000000112',
    usuarioId: null,
    nome: 'Patrícia Cardoso',
    email: null,
    telefone: '(11) 90000-0000',
    temAcesso: false,
    objetivo: 'Saúde e fortalecimento articular',
    dataInicio: '2026-11-28',
  },
];

export const ALUNO_LUCAS = ALUNOS_AURORA[0];
export const ALUNO_CAMILA = ALUNOS_AURORA[1];

const PERMISSOES_ADMINISTRADOR_AURORA: readonly string[] = [
  'AGENDA_ALTERAR',
  'AGENDA_LER',
  'ALUNO_ALTERAR',
  'ALUNO_ANONIMIZAR',
  'ALUNO_CONVITE',
  'ALUNO_EXPORTAR',
  'ALUNO_LER',
  'ALUNO_SENSIVEL_ALTERAR',
  'ALUNO_SENSIVEL_LER',
  'ANAMNESE_ALTERAR',
  'ANAMNESE_LER',
  'ATUALIZACAO_LER',
  'ATUALIZACAO_RESPONDER',
  'AUDITORIA_LER',
  'BIBLIOTECA_ALTERAR',
  'BIBLIOTECA_LER',
  'COMUNIDADE_MODERAR',
  'CONTA_LER',
  'CONTRATO_ALTERAR',
  'CONTRATO_LER',
  'DIETA_ALTERAR',
  'DIETA_LER',
  'DIETA_PUBLICAR',
  'EQUIPE_LER',
  'ERGOGENICO_ALTERAR',
  'ERGOGENICO_LER',
  'FINANCEIRO_ALTERAR',
  'FINANCEIRO_LER',
  'INSCRICAO_ALTERAR',
  'INSCRICAO_LER',
  'MARCA_ALTERAR',
  'MODELO_ALTERAR',
  'MODELO_APLICAR',
  'MODELO_LER',
  'PAINEL_VER',
  'PASTA_ALTERAR',
  'PERFIL_ALTERAR',
  'QUESTIONARIO_ALTERAR',
  'QUESTIONARIO_LER',
  'REGISTRO_LER',
  'REGISTRO_REAGIR',
  'REGRA_ATENCAO_ALTERAR',
  'TREINO_ALTERAR',
  'TREINO_LER',
  'TREINO_PUBLICAR',
  'USUARIO_ALTERAR',
  'VITRINE_ALTERAR',
  'VITRINE_LER',
  'WHATSAPP_ALTERAR',
];

// ---- Gerador PNG RGBA em puro Node (sem dependências externas) ----

const TABELA_CRC32 = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = TABELA_CRC32[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function blocoPng(tipo: string, dados: Buffer): Buffer {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length, 0);
  const nome = Buffer.from(tipo, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([nome, dados])), 0);
  return Buffer.concat([tamanho, nome, dados, crcBuf]);
}

function codificarPngRgba(largura: number, altura: number, pixels: Uint8Array): Buffer {
  const assinatura = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(largura, 0);
  ihdr.writeUInt32BE(altura, 4);
  ihdr[8] = 8; // 8 bits por canal
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = largura * 4;
  const bruto = Buffer.alloc((stride + 1) * altura);
  for (let y = 0; y < altura; y++) {
    const destino = y * (stride + 1);
    bruto[destino] = 0; // filtro None
    bruto.set(pixels.subarray(y * stride, (y + 1) * stride), destino + 1);
  }
  const comprimido = zlib.deflateSync(bruto, { level: 6 });

  return Buffer.concat([
    assinatura,
    blocoPng('IHDR', ihdr),
    blocoPng('IDAT', comprimido),
    blocoPng('IEND', Buffer.alloc(0)),
  ]);
}

function misturarPixel(
  pixels: Uint8Array,
  idx: number,
  r: number,
  g: number,
  b: number,
  a: number,
): void {
  const alpha = Math.max(0, Math.min(1, a));
  if (alpha <= 0) return;
  const inv = 1 - alpha;
  pixels[idx] = Math.round(r * alpha + pixels[idx] * inv);
  pixels[idx + 1] = Math.round(g * alpha + pixels[idx + 1] * inv);
  pixels[idx + 2] = Math.round(b * alpha + pixels[idx + 2] * inv);
  pixels[idx + 3] = Math.min(255, Math.round(alpha * 255 + pixels[idx + 3] * inv));
}

function distanciaSegmento(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(px - x1, py - y1);
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}

function sdfRetanguloArredondado(
  px: number,
  py: number,
  cx: number,
  cy: number,
  meiaLargura: number,
  meiaAltura: number,
  raio: number,
): number {
  const qx = Math.abs(px - cx) - (meiaLargura - raio);
  const qy = Math.abs(py - cy) - (meiaAltura - raio);
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - raio;
}

let cacheLogoAurora: Buffer | null = null;

/**
 * Logo PNG 256×256 da Consultoria Aurora: quadrado com cantos arredondados escuro (`#0D1520` → `#0F766E`),
 * arco luminoso de aurora em degradê turquesa/esmeralda (`#2DD4BF` → `#0F766E`) e pico geométrico minimalista
 * em branco (`#F8FAFC`) no centro. Sem dependências externas e sem rostos/pessoas.
 */
export function gerarLogoAuroraPng(): Buffer {
  if (cacheLogoAurora) return cacheLogoAurora;

  const tamanho = 256;
  const pixels = new Uint8Array(tamanho * tamanho * 4);
  const centro = tamanho / 2;
  const raioCanto = 48;

  for (let y = 0; y < tamanho; y++) {
    for (let x = 0; x < tamanho; x++) {
      const idx = (y * tamanho + x) * 4;
      const distForma = sdfRetanguloArredondado(x + 0.5, y + 0.5, centro, centro, 124, 124, raioCanto);
      const coberturaForma = Math.max(0, Math.min(1, 0.5 - distForma));
      if (coberturaForma <= 0) continue;

      // Degradê de fundo #0D1520 -> #0F3D3E -> #0F766E (sutil no canto inferior direito)
      const grad = (x * 0.45 + y * 0.55) / tamanho;
      const fundoR = Math.round(13 + grad * 2);
      const fundoG = Math.round(21 + grad * 68);
      const fundoB = Math.round(32 + grad * 64);

      pixels[idx] = fundoR;
      pixels[idx + 1] = fundoG;
      pixels[idx + 2] = fundoB;
      pixels[idx + 3] = Math.round(coberturaForma * 255);

      // Borda interna sutil turquesa
      if (distForma > -4 && distForma < -0.5) {
        const forcaBorda = Math.max(0, 1 - Math.abs(distForma + 2) / 1.8) * 0.35;
        misturarPixel(pixels, idx, 45, 212, 191, forcaBorda * coberturaForma);
      }

      // Arco luminoso de aurora (curva suave atravessando o terço superior/central)
      const dxArco = x - centro;
      const dyArco = y - 186;
      const distCirculo = Math.hypot(dxArco, dyArco);
      const raioArco = 104;
      const distDoArco = Math.abs(distCirculo - raioArco);
      const naFaixaHorizontal = y < 142 && Math.abs(dxArco) < 92;

      if (naFaixaHorizontal) {
        const atenuacaoPontas = Math.max(0, 1 - (Math.abs(dxArco) / 92) ** 2.2);
        const tCor = Math.max(0, Math.min(1, (x - 40) / 176));
        const arcoR = Math.round(45 + (15 - 45) * tCor);
        const arcoG = Math.round(212 + (118 - 212) * tCor);
        const arcoB = Math.round(191 + (110 - 191) * tCor);

        // Brilho suave da aurora
        const brilho = Math.exp(-((distDoArco / 20) ** 2)) * 0.45 * atenuacaoPontas;
        misturarPixel(pixels, idx, arcoR, arcoG, arcoB, brilho * coberturaForma);

        // Faixa principal nítida do arco
        const faixa = Math.max(0, Math.min(1, (8.5 - distDoArco) / 2.2)) * atenuacaoPontas;
        if (faixa > 0) {
          misturarPixel(pixels, idx, arcoR, arcoG, arcoB, faixa * 0.95 * coberturaForma);
        }
      }

      // Pico geométrico minimalista em branco #F8FAFC (chevron/A estilizado no centro)
      const dEsq = distanciaSegmento(x, y, 74, 184, 128, 86);
      const dDir = distanciaSegmento(x, y, 128, 86, 182, 184);
      const dBarra = distanciaSegmento(x, y, 102, 152, 154, 152);
      const dPico = Math.min(dEsq, dDir);

      const espessuraPico = 7.5;
      const coberturaPico = Math.max(0, Math.min(1, (espessuraPico - dPico) / 1.6));
      if (coberturaPico > 0) {
        misturarPixel(pixels, idx, 248, 250, 252, coberturaPico * coberturaForma);
      }

      const espessuraBarra = 5.5;
      const coberturaBarra = Math.max(0, Math.min(1, (espessuraBarra - dBarra) / 1.6));
      if (coberturaBarra > 0) {
        misturarPixel(pixels, idx, 45, 212, 191, coberturaBarra * 0.95 * coberturaForma);
      }
    }
  }

  cacheLogoAurora = codificarPngRgba(tamanho, tamanho, pixels);
  return cacheLogoAurora;
}

export function gerarLogoAuroraDataUri(): string {
  return `data:image/png;base64,${gerarLogoAuroraPng().toString('base64')}`;
}

/**
 * Retângulo escuro neutro (`#111827`) com sutil emblema geométrico central em PNG RGBA válido.
 */
export function gerarMarcadorEscuroPng(largura = 320, altura = 200): Buffer {
  const pixels = new Uint8Array(largura * altura * 4);
  const cx = largura / 2;
  const cy = altura / 2;
  const raioEmblema = Math.min(largura, altura) * 0.16;

  for (let y = 0; y < altura; y++) {
    for (let x = 0; x < largura; x++) {
      const idx = (y * largura + x) * 4;
      // Fundo #111827
      pixels[idx] = 17;
      pixels[idx + 1] = 24;
      pixels[idx + 2] = 39;
      pixels[idx + 3] = 255;

      // Borda discreta #1F2937
      if (x === 0 || y === 0 || x === largura - 1 || y === altura - 1) {
        pixels[idx] = 31;
        pixels[idx + 1] = 41;
        pixels[idx + 2] = 55;
      }

      // Losango geométrico minimalista no centro
      const distLosango = Math.abs(x - cx) + Math.abs(y - cy);
      if (Math.abs(distLosango - raioEmblema) < 1.8) {
        misturarPixel(pixels, idx, 15, 118, 110, 0.75);
      } else if (distLosango < raioEmblema * 0.45) {
        misturarPixel(pixels, idx, 55, 65, 81, 0.45);
      }
    }
  }

  return codificarPngRgba(largura, altura, pixels);
}

// ---- Relógio e interceptação de logo ----

/**
 * Congela `Date` no navegador na data indicada (padrão: segunda-feira, 30/11/2026 às 14h30),
 * mantendo `setTimeout`, `setInterval` e `performance.now` reais.
 */
export async function fixarRelogioAurora(page: Page, iso: string = HOJE_ISO_TREINADORA): Promise<void> {
  await page.clock.setFixedTime(new Date(iso));
}

async function interceptarLogoAurora(page: Page): Promise<void> {
  const corpoLogo = gerarLogoAuroraPng();
  await page.route(
    (url) =>
      url.pathname.includes('/marca/logo') || /\/publico\/inscricoes\/[^/]+\/logo$/.test(url.pathname),
    // Só a leitura: PUT/DELETE do logo seguem para a rota do fluxo (ou 404 simulado), nunca viram PNG.
    (route) =>
      route.request().method() === 'GET'
        ? route.fulfill({ status: 200, contentType: 'image/png', body: corpoLogo })
        : route.fallback(),
  );
}

// ---- Sessões Aurora (Treinadora, Aluno, Público) ----

export interface OpcoesSessaoTreinadora {
  tema?: 'ESCURO' | 'CLARO';
  menuRecolhido?: boolean;
  previaSempreAberta?: boolean;
  larguraConteudo?: 'AUTOMATICA' | 'LIMITADA';
  rotasExtras?: RespostasApi;
}

export async function prepararTreinadoraAurora(
  page: Page,
  opcoes: OpcoesSessaoTreinadora = {},
): Promise<{ naoTratadas: string[]; errosDaPagina: string[] }> {
  const tema = opcoes.tema ?? 'ESCURO';
  const larguraConteudo = opcoes.larguraConteudo ?? 'AUTOMATICA';

  await fixarRelogioAurora(page, HOJE_ISO_TREINADORA);

  await page.addInitScript(
    ({ id, preferencias, menuRecolhido }) => {
      try {
        localStorage.setItem(`treinos:${id}:passeioVisto`, '1');
        localStorage.setItem(`treinos:${id}:primeirosPassos`, JSON.stringify({ dispensado: true }));
        localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify(preferencias));
        if (menuRecolhido) {
          localStorage.setItem('menu-lateral-recolhido', '1');
        } else {
          localStorage.removeItem('menu-lateral-recolhido');
        }
      } catch {
        // Quadro sem acesso ao localStorage (ex.: iframe sandbox)
      }
    },
    {
      id: TREINADORA_AURORA.id,
      preferencias: {
        tema,
        larguraConteudo,
        ...(opcoes.previaSempreAberta ? { previaNoEditor: 'SEMPRE_ABERTA' } : {}),
      },
      menuRecolhido: Boolean(opcoes.menuRecolhido),
    },
  );

  const marca: Marca = { ...MARCA_AURORA, temaPadrao: tema };
  const usuario: UsuarioResumo = {
    id: TREINADORA_AURORA.id,
    nome: TREINADORA_AURORA.nome,
    email: TREINADORA_AURORA.email,
    papel: 'TREINADOR',
  };

  const login: LoginResponse = {
    accessToken: 'token-aurora-treinadora',
    expiresIn: 900,
    usuario,
    marca,
  };

  const eu: EuResponse = {
    usuario,
    marca,
    perfil: { id: 'p-aurora-admin', nome: 'Administrador', acessoTotal: true },
    permissoes: [...PERMISSOES_ADMINISTRADOR_AURORA],
    funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'],
    termosPendentes: false,
    termosVersao: '2026-10',
    contratosHabilitados: true,
    pagamentosHabilitados: true,
    recebimentoOnlineHabilitado: true,
    overtrainingPayHabilitado: false,
    kiwifyHabilitada: false,
    regrasAtencaoHabilitada: true,
    retornoHabilitado: true,
    vitrineHabilitada: true,
    lojaHabilitada: true,
    marketplaceHabilitado: true,
    migracaoAssistidaHabilitada: true,
    cicloHabilitado: true,
    unidadeDeCargaHabilitada: true,
    cardioIntervaladoHabilitado: true,
    importacaoPorImagemHabilitada: true,
    pushHabilitado: true,
    whatsappHabilitado: false,
    pagarNoIos: true,
    pagarNoAndroid: true,
  };

  const consultoria: ConsultoriaResponse = {
    marca,
    versao: 4,
    diasAtualizacaoPadrao: 14,
    metaDoPeso: 'REDUZIR',
    textosFasesCiclo: null,
    whatsapp: '(11) 90000-0000',
    emailRemetenteNome: 'Consultoria Aurora',
    emailResponderPara: 'contato@exemplo.com',
    redesSociais: {
      instagram: 'https://instagram.com/consultoria.aurora',
      tiktok: null,
      youtube: null,
      facebook: null,
      linkedin: null,
      telegram: null,
      x: null,
      site: 'https://aurora.exemplo.com',
    },
  };

  const painelPadrao: PainelTreinador = {
    atualizacoesParaRevisar: 3,
    atualizacoesAtrasadas: 1,
    atualizacoesAvisaramAtraso: 0,
    atualizacoesProximas: 4,
    alunosAtivos: ALUNOS_AURORA.length,
    alunosSemRegistro: [],
    ultimasExecucoes: [
      {
        aluno: { id: ALUNO_LUCAS.id, nome: ALUNO_LUCAS.nome },
        data: HOJE_DATA,
        sessao: 'Treino A — Peito e tríceps',
        series: 16,
      },
      {
        aluno: { id: ALUNO_CAMILA.id, nome: ALUNO_CAMILA.nome },
        data: '2026-11-29',
        sessao: 'Treino B — Inferiores',
        series: 14,
      },
    ],
    planosTerminando: [],
    pastasARenovar: 2,
    pastasParaRenovar: [],
    alunosSemPastaComPeriodo: 0,
    alunosSemRegistroTotal: 0,
    alunosSemAcesso: ALUNOS_AURORA.filter((a) => !a.temAcesso).length,
    alunosInativos: 0,
    sessoesConcluidas7Dias: 28,
  };

  const rotasBase: RespostasApi = {
    'POST /auth/refresh': { corpo: login },
    'GET /eu': { corpo: eu },
    'GET /consultoria': { corpo: consultoria },
    'GET /painel': { corpo: painelPadrao },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    'GET /inscricoes/contagens': {
      corpo: {
        porSituacao: { NOVA: 2, EM_CONTATO: 3, EM_NEGOCIACAO: 1, ACEITA: 8, RECUSADA: 1, DESISTIU: 0 },
        abertas: 6,
        encerradas: 1,
        todas: 15,
        retornosAtrasados: 0,
        retornosHoje: 1,
      },
    },
    'GET /alunos': {
      corpo: {
        itens: ALUNOS_AURORA.map((a) => ({
          id: a.id,
          nome: a.nome,
          ativo: true,
          temAcesso: a.temAcesso,
          acessoDesativadoMotivo: null,
          planoAtivo: a.temAcesso ? { id: `plano-${a.id.slice(-3)}`, titulo: 'Ciclo Novembro' } : null,
          ultimoRegistro: a.temAcesso ? HOJE_DATA : null,
          responsavelId: TREINADORA_AURORA.id,
          atualizacao: null,
          tags: [],
        })),
        total: ALUNOS_AURORA.length,
      },
    },
    'GET /equipe/membros': {
      corpo: [
        {
          id: TREINADORA_AURORA.id,
          nome: TREINADORA_AURORA.nome,
          email: TREINADORA_AURORA.email,
          perfil: { id: 'p-aurora-admin', nome: 'Administrador', acessoTotal: true },
          ativo: true,
        },
      ],
    },
    ...opcoes.rotasExtras,
  };

  const api = await simularApi(page, rotasBase);
  await interceptarLogoAurora(page);
  return { naoTratadas: api.naoTratadas, errosDaPagina: api.errosDaPagina };
}

export interface OpcoesSessaoAluno {
  aluno?: 'lucas' | 'camila';
  iniciosDeTreino?: Record<string, string>;
  chavesLocaisExtras?: Record<string, string>;
  rotasExtras?: RespostasApi;
}

export async function prepararAlunoAurora(
  page: Page,
  opcoes: OpcoesSessaoAluno = {},
): Promise<{ naoTratadas: string[]; errosDaPagina: string[] }> {
  const escolha = opcoes.aluno === 'camila' ? ALUNO_CAMILA : ALUNO_LUCAS;
  const uid = escolha.usuarioId!;
  const sexo = opcoes.aluno === 'camila' ? 'FEMININO' : 'MASCULINO';

  await fixarRelogioAurora(page, HOJE_ISO_ALUNO);

  await page.addInitScript(
    ({ id, inicios, extras }) => {
      try {
        localStorage.setItem(`treinos:${id}:passeioVisto`, '1');
        localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: 'ESCURO' }));
        if (inicios) {
          localStorage.setItem(`treinos:${id}:iniciosDeTreino`, JSON.stringify(inicios));
        }
        if (extras) {
          for (const [chave, valor] of Object.entries(extras)) {
            localStorage.setItem(chave, valor);
          }
        }
      } catch {
        // Quadro sem acesso ao localStorage
      }
    },
    {
      id: uid,
      inicios: opcoes.iniciosDeTreino ?? null,
      extras: opcoes.chavesLocaisExtras ?? null,
    },
  );

  const usuario: UsuarioResumo = {
    id: uid,
    nome: escolha.nome,
    email: escolha.email!,
    papel: 'ALUNO',
    telefone: escolha.telefone,
  };

  const login: LoginResponse = {
    accessToken: 'token-aurora-aluno',
    expiresIn: 900,
    usuario,
    marca: MARCA_AURORA,
  };

  const eu: EuResponse = {
    usuario,
    marca: MARCA_AURORA,
    aluno: {
      id: escolha.id,
      nome: escolha.nome,
      sexo,
      acessoDesativadoMotivo: null,
      contratoPendenteVencido: false,
    },
    termosPendentes: false,
    termosVersao: '2026-10',
    retornoHabilitado: true,
    pagamentosHabilitados: true,
    contratosHabilitados: true,
    pagarNoIos: true,
    pagarNoAndroid: true,
    cicloHabilitado: true,
    vitrineHabilitada: true,
    unidadeDeCargaHabilitada: true,
    cardioIntervaladoHabilitado: true,
    whatsappDaConsultoria: '11900000000',
  };

  const painelPadrao: PainelAluno = {
    atualizacao: null,
    marca: MARCA_AURORA,
    aluno: { nome: escolha.nome },
    treino: null,
    ultimasCargas: {},
    configuracao: { arredondamentoKg: 1, tipoTrabalho: 'WS' },
    geradoEm: HOJE_ISO_ALUNO,
  };

  const rotasBase: RespostasApi = {
    'POST /auth/refresh': { corpo: login },
    'GET /eu': { corpo: eu },
    'GET /aluno/painel': { corpo: painelPadrao },
    'GET /aluno/dieta': { corpo: { dieta: null } },
    'GET /aluno/atualizacao': erroApi(404, 'Nenhuma atualização.', 'NAO_ENCONTRADO'),
    'GET /aluno/mobilidade': erroApi(404, 'Sem mobilidade publicada.', 'NAO_ENCONTRADO'),
    'GET /aluno/pastas': { corpo: [] },
    'GET /aluno/fotos/configuracao': {
      corpo: { habilitado: false, maximoPorPergunta: 6, bytesMaximo: 1_000_000, porDia: 12 },
    },
    'GET /aluno/foto-perfil': erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /aluno/meus-dados': {
      corpo: {
        nome: escolha.nome,
        email: escolha.email!,
        emailDeAcesso: escolha.email!,
        telefone: escolha.telefone,
        cpf: null,
        endereco: null,
        sexo,
        versao: 1,
      },
    },
    'GET /aluno/indicacao': erroApi(404, 'Sem link de inscrição aberto.', 'NAO_ENCONTRADO'),
    'GET /aluno/compromissos': { corpo: [] },
    'GET /aluno/avisos-de-compromisso': { corpo: [] },
    'GET /aluno/agua': { corpo: [] },
    'GET /aluno/gamificacao': {
      corpo: {
        ativa: true,
        rankingAtivo: true,
        xp: 1720,
        patente: { codigo: 'OURO', nome: 'Ouro', divisao: 3, inicio: 1600, proximo: 2060 },
        seguinte: { codigo: 'OURO', nome: 'Ouro', divisao: 2, inicio: 2060, proximo: 2530 },
        sequencia: { atual: 7, maior: 7, folgas: 1 },
        participaDoRanking: true,
        podeParticipar: true,
        avisarEmblemas: true,
      },
    },
    'GET /aluno/financeiro': {
      corpo: {
        plano: null,
        abertas: [],
        historico: [],
        pagamentoOnline: false,
        formasDePagamento: [],
      },
    },
    'GET /aluno/contratos': { corpo: [] },
    'GET /aluno/sessoes-concluidas': { corpo: { totalConcluidos: 0, sessoes: [] } },
    'GET /aluno/notas-de-exercicio/ultimas': { corpo: { ultimas: [] } },
    'GET /aluno/notas-de-exercicio': { corpo: { notas: [] } },
    'GET /aluno/vitrine': { corpo: [] },
    ...opcoes.rotasExtras,
  };

  const api = await simularApi(page, rotasBase);
  await interceptarLogoAurora(page);
  return { naoTratadas: api.naoTratadas, errosDaPagina: api.errosDaPagina };
}

export async function prepararPublicoAurora(
  page: Page,
  rotasExtras: RespostasApi,
): Promise<{ naoTratadas: string[]; errosDaPagina: string[] }> {
  await fixarRelogioAurora(page, HOJE_ISO_TREINADORA);
  const api = await simularApi(page, rotasExtras);
  await interceptarLogoAurora(page);
  return { naoTratadas: api.naoTratadas, errosDaPagina: api.errosDaPagina };
}
