import zlib from 'node:zlib';

import type { MembroEquipe, PerfilEquipe } from '../../../src/api/equipeTipos';
import type { Lembretes, Painel } from '../../../src/api/financeiroTipos';
import type {
  AlunoDetalhe, AlunoResumo, ConsultoriaResponse, DiaDeTreino, EuResponse, LoginResponse, Marca, PainelAluno, RegistroPeso,
  SessoesConcluidasResponse, UsuarioResumo,
} from '../../../src/api/tipos';
import { CONTEUDO_TREINO, PLANO_TREINO_ID } from '../fatia-01-treino-dieta';
import { ALUNO_LUCAS, ALUNOS_AURORA, gerarLogoAuroraPng, HOJE_DATA, HOJE_ISO_ALUNO, MARCA_AURORA, TREINADORA_AURORA } from '../seed-base-aurora';

/** Dados do grupo gestao-b. Cópias do que a rodada 1 tinha em `fatia-03`/`fatia-04` (não exportam) e as duas marcas do M01. */

export const RESPONSAVEIS_AURORA = [{ id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome }];

export const ALUNOS_RESUMO_AURORA: AlunoResumo[] = ALUNOS_AURORA.map((a, i) => ({
  id: a.id,
  nome: a.nome,
  ativo: true,
  temAcesso: a.temAcesso,
  planoAtivo: a.temAcesso ? { id: `pl-aurora-${i + 1}`, titulo: i % 2 === 0 ? 'Hipertrofia · Ciclo 2' : 'Condicionamento · Ciclo 1' } : null,
  ultimoRegistro: a.temAcesso ? '2026-11-29T19:15:00Z' : null,
  responsavelId: TREINADORA_AURORA.id,
  atualizacao: null,
  tags: [],
}));

// ---- Equipe (P18) ----

export const PERFIS_AURORA: PerfilEquipe[] = [
  { id: 'p-adm', nome: 'Administrador', descricao: 'Acesso completo à consultoria, marca, financeiro, contratos e gestão da equipe.', acessoTotal: true, sistema: true, ativo: true, permissoes: [], usuarios: 1, versao: 1 },
  { id: 'p-tre', nome: 'Treinador', descricao: 'Monta e publica treinos, revisa atualizações e acompanha a evolução dos alunos atribuídos.', acessoTotal: false, sistema: true, ativo: true, permissoes: ['PAINEL_VER', 'ALUNO_LER', 'ALUNO_ALTERAR', 'TREINO_ALTERAR', 'BIBLIOTECA_LER'], usuarios: 1, versao: 1 },
  { id: 'p-nut', nome: 'Nutricionista', descricao: 'Monta e ajusta planos alimentares, revisa atualizações de peso e acompanha anamneses.', acessoTotal: false, sistema: true, ativo: true, permissoes: ['PAINEL_VER', 'ALUNO_LER', 'ALUNO_SENSIVEL_LER', 'DIETA_ALTERAR'], usuarios: 1, versao: 1 },
  { id: 'p-ass', nome: 'Assistente', descricao: 'Apoia o atendimento, cadastros iniciais, agenda e envio de convites de acesso.', acessoTotal: false, sistema: true, ativo: true, permissoes: ['PAINEL_VER', 'ALUNO_LER', 'ALUNO_ALTERAR'], usuarios: 1, versao: 1 },
];

export const MEMBROS_AURORA: MembroEquipe[] = [
  { id: TREINADORA_AURORA.id, nome: TREINADORA_AURORA.nome, email: TREINADORA_AURORA.email, perfilId: 'p-adm', perfilNome: 'Administrador', ativo: true, convitePendente: false, conviteExpiraEm: null, ultimoAcesso: '2026-11-30T14:10:00Z', limiteDeAlunos: null },
  { id: 'm1000000-0000-4000-8000-000000000021', nome: 'Rafael Mendes', email: 'rafael.mendes@exemplo.com', perfilId: 'p-tre', perfilNome: 'Treinador', ativo: true, convitePendente: false, conviteExpiraEm: null, ultimoAcesso: '2026-11-30T11:45:00Z', limiteDeAlunos: 40 },
  { id: 'm1000000-0000-4000-8000-000000000022', nome: 'Beatriz Nogueira', email: 'beatriz.nogueira@exemplo.com', perfilId: 'p-nut', perfilNome: 'Nutricionista', ativo: true, convitePendente: false, conviteExpiraEm: null, ultimoAcesso: '2026-11-29T18:20:00Z', limiteDeAlunos: 35 },
  { id: 'm1000000-0000-4000-8000-000000000023', nome: 'Thiago Barros', email: 'thiago.barros@exemplo.com', perfilId: 'p-ass', perfilNome: 'Assistente', ativo: true, convitePendente: false, conviteExpiraEm: null, ultimoAcesso: '2026-11-30T09:15:00Z', limiteDeAlunos: null },
];

/** A convidada do P18 (a mesma do convite pendente da rodada 1). */
export const CONVIDADA_P18 = { nome: 'Carolina Lima', email: 'carolina.lima@exemplo.com' };

// ---- Financeiro (Início e lembretes) ----

export const PAINEL_FINANCEIRO_AURORA: Painel = {
  periodo: { de: '2026-11-01', ate: '2026-11-30' },
  somenteMeus: false,
  cartoes: {
    recebidoCentavos: 247000, aReceberCentavos: 118000, vencidas: { valorCentavos: 35000, cobrancas: 1 }, venceuNoPeriodo: { valorCentavos: 35000, cobrancas: 1 },
    receitaRecorrenteMensalCentavos: 400000, alunosPagantes: 8, valorMedioPorAlunoCentavos: 50000,
  },
  serie: [{ mes: '2026-11', parcial: false, recebidoCentavos: 247000, previstoCentavos: 118000, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 247000 }],
  inadimplencia: { percentual: 8.8, vencidoCentavos: 35000, cobradoCentavos: 400000 },
  porForma: [{ forma: 'PIX', cobrancas: 4, valorCentavos: 247000 }],
  porPlano: [{ planoId: 'pl-trimestral', nome: 'Consultoria Trimestral', cobrancas: 4, valorCentavos: 192000 }],
  movimentoDeAlunos: [{ mes: '2026-11', contratacoesNovas: 3, contratacoesEncerradas: 0 }],
  proximosRecebimentos: { fonte: 'VENCIMENTO', em7Dias: { valorCentavos: 48000, cobrancas: 1 }, em30Dias: { valorCentavos: 118000, cobrancas: 3 } },
  resultadoDoMes: { rotulo: 'entradas − saídas registradas', mes: '2026-11', recebidoCentavos: 247000, entradasAvulsasCentavos: 0, saidasAvulsasCentavos: 0, resultadoCentavos: 247000 },
  liquido: { disponivel: false, motivo: null, brutoCentavos: 247000, liquidoCentavos: null, cobrancasSemLiquido: 0 },
};

export const LEMBRETES_LIGADOS: Lembretes = {
  ligado: true, diasAntes: 3, noDia: true, diasDepois: 3, versao: 2, emailDisponivel: true,
  atrasoAvisoLigado: false, atrasoAvisoDias: 7, pausaAutomaticaLigada: false, pausaAutomaticaDias: 30,
};

// ---- Ficha do Lucas (P19) ----

export const FICHA_LUCAS: AlunoDetalhe = {
  id: ALUNO_LUCAS.id, nome: ALUNO_LUCAS.nome, email: ALUNO_LUCAS.email, telefone: ALUNO_LUCAS.telefone, objetivo: ALUNO_LUCAS.objetivo,
  metaDoPeso: 'AUMENTAR', ativo: true, temAcesso: true, conviteExpiraEm: null, versao: 2, diasAtualizacao: 15, anonimizado: false,
  emailDeAcesso: ALUNO_LUCAS.email, aguardandoPrimeiroAcesso: false,
};

export const PESOS_LUCAS: RegistroPeso[] = [
  { id: 'pl-08', data: HOJE_DATA, pesoKg: 82.6, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-07', data: '2026-11-23', pesoKg: 82.2, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-06', data: '2026-11-16', pesoKg: 81.7, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-05', data: '2026-11-09', pesoKg: 81.3, variacao: 0.5, observacao: null, metaDoPeso: 'AUMENTAR' },
  { id: 'pl-04', data: '2026-11-02', pesoKg: 80.8, variacao: 0.4, observacao: null, metaDoPeso: 'AUMENTAR' },
];

// ---- Importação de planilha (P16): pesos dos alunos com acesso, em CSV de verdade ----

const PESOS_DA_PLANILHA: Record<string, string> = {
  'Lucas Almeida': '82,6', 'Camila Rocha': '64,9', 'Pedro Henrique Costa': '78,3', 'Juliana Ferreira': '61,2', 'Gabriel Ribeiro': '85,4',
  'Fernanda Martins': '67,8', 'Bruno Carvalho': '90,1', 'Larissa Gomes': '58,7', 'Matheus Santana': '76,5',
};
export const COLUNAS_DA_PLANILHA = ['E-mail do aluno', 'Data', 'Peso (kg)', 'Observação'];
export const LINHAS_DA_PLANILHA: string[][] = ALUNOS_AURORA.filter((a) => a.temAcesso).map((a, i) => [
  a.email!, i < 5 ? '30/11/2026' : '29/11/2026', PESOS_DA_PLANILHA[a.nome], i === 0 ? 'Pesagem em jejum' : '',
]);
export const NOME_DA_PLANILHA = 'pesos-novembro-aurora.csv';
export function csvDaPlanilha(): Buffer {
  return Buffer.from(`${[COLUNAS_DA_PLANILHA, ...LINHAS_DA_PLANILHA].map((l) => l.join(';')).join('\r\n')}\r\n`, 'utf8');
}

// ---- Logos geradas (nunca marca real) ----

const TABELA_CRC = (() => {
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
  for (const b of buf) c = TABELA_CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function bloco(tipo: string, dados: Buffer): Buffer {
  const tam = Buffer.alloc(4);
  tam.writeUInt32BE(dados.length, 0);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo), 0);
  return Buffer.concat([tam, corpo, crc]);
}
function png(lado: number, px: Uint8Array): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(lado, 0);
  ihdr.writeUInt32BE(lado, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const bruto = Buffer.alloc((lado * 4 + 1) * lado);
  for (let y = 0; y < lado; y++) bruto.set(px.subarray(y * lado * 4, (y + 1) * lado * 4), y * (lado * 4 + 1) + 1);
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), bloco('IHDR', ihdr), bloco('IDAT', zlib.deflateSync(bruto)), bloco('IEND', Buffer.alloc(0))]);
}
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const segmento = (px: number, py: number, x1: number, y1: number, x2: number, y2: number) => {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
};

export type FormaDoLogo = 'pico' | 'anel' | 'losango';

/**
 * Logo 256×256 gerada: quadrado arredondado em degradê do quase preto para a cor da marca, um traço de destaque e um
 * símbolo em branco (`pico`: o A da Aurora; `anel`: círculo com ponto; `losango`: losango facetado). Sem pessoa nem marca real.
 */
export function gerarLogoPng(corMarca: string, destaque: string, forma: FormaDoLogo): Buffer {
  const lado = 256;
  const px = new Uint8Array(lado * lado * 4);
  const [mr, mg, mb] = hex(corMarca);
  const [dr, dg, db] = hex(destaque);
  const pintar = (i: number, r: number, g: number, b: number, a: number) => {
    if (a <= 0) return;
    const al = Math.min(1, a);
    px[i] = Math.round(r * al + px[i] * (1 - al));
    px[i + 1] = Math.round(g * al + px[i + 1] * (1 - al));
    px[i + 2] = Math.round(b * al + px[i + 2] * (1 - al));
  };
  for (let y = 0; y < lado; y++) {
    for (let x = 0; x < lado; x++) {
      const i = (y * lado + x) * 4;
      const qx = Math.abs(x + 0.5 - 128) - 76;
      const qy = Math.abs(y + 0.5 - 128) - 76;
      const dist = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - 48;
      const cobre = Math.max(0, Math.min(1, 0.5 - dist));
      if (cobre <= 0) continue;
      const t = (x * 0.45 + y * 0.55) / lado;
      px[i] = Math.round(13 + (mr - 13) * t * 0.85);
      px[i + 1] = Math.round(18 + (mg - 18) * t * 0.85);
      px[i + 2] = Math.round(28 + (mb - 28) * t * 0.85);
      px[i + 3] = Math.round(cobre * 255);
      let destaqueA = 0;
      let brancoA = 0;
      if (forma === 'pico') {
        destaqueA = Math.max(0, Math.min(1, (8 - Math.abs(Math.hypot(x - 128, y - 186) - 104)) / 2)) * (y < 142 && Math.abs(x - 128) < 92 ? 1 : 0);
        brancoA = Math.max(0, Math.min(1, (7.5 - Math.min(segmento(x, y, 74, 184, 128, 86), segmento(x, y, 128, 86, 182, 184))) / 1.6));
        destaqueA = Math.max(destaqueA, Math.max(0, Math.min(1, (5.5 - segmento(x, y, 102, 152, 154, 152)) / 1.6)));
      } else if (forma === 'anel') {
        brancoA = Math.max(0, Math.min(1, (9 - Math.abs(Math.hypot(x - 128, y - 128) - 58)) / 1.6));
        destaqueA = Math.max(0, Math.min(1, (22 - Math.hypot(x - 128, y - 128)) / 1.6));
      } else {
        const d = Math.abs(x - 128) + Math.abs(y - 128);
        brancoA = Math.max(0, Math.min(1, (8 - Math.abs(d - 74)) / 1.6));
        destaqueA = d < 40 ? 1 : Math.max(0, Math.min(1, (6 - Math.min(segmento(x, y, 54, 128, 202, 128), segmento(x, y, 128, 54, 128, 202))) / 1.6)) * (d < 70 ? 0.9 : 0);
      }
      pintar(i, dr, dg, db, destaqueA * cobre);
      pintar(i, 248, 250, 252, brancoA * cobre);
    }
  }
  return png(lado, px);
}

// ---- Três marcas (M01): a Aurora e duas criadas aqui. Nenhuma em vermelho. ----

export interface MarcaDoM01 {
  slug: string;
  marca: Marca;
  logo: Buffer;
  /** Quem atende pelo painel nesta consultoria (nomes inventados). */
  treinador: string;
  email: string;
}

export const MARCAS_M01: MarcaDoM01[] = [
  { slug: 'aurora', marca: MARCA_AURORA, logo: gerarLogoAuroraPng(), treinador: TREINADORA_AURORA.nome, email: TREINADORA_AURORA.email },
  {
    slug: 'cobalto',
    marca: { ...MARCA_AURORA, id: 'a2000000-0000-4000-8000-000000000001', nome: 'Consultoria Cobalto', corPrimaria: '#2B5FD9', fonteTitulo: 'ESPORTIVA', logoUrl: '/consultoria/marca/logo?v=7' },
    logo: gerarLogoPng('#2B5FD9', '#7DA6FF', 'anel'),
    treinador: 'Rodrigo Teixeira',
    email: 'rodrigo.teixeira@exemplo.com',
  },
  {
    slug: 'ametista',
    marca: { ...MARCA_AURORA, id: 'a3000000-0000-4000-8000-000000000001', nome: 'Método Ametista', corPrimaria: '#7C3AED', fonteTitulo: 'CONDENSADA', logoUrl: '/consultoria/marca/logo?v=3' },
    logo: gerarLogoPng('#7C3AED', '#C4B5FD', 'losango'),
    treinador: 'Helena Prado',
    email: 'helena.prado@exemplo.com',
  },
];

/** Logo nova do P15: a mesma família da Aurora, redesenhada no azul escolhido no fluxo. */
export const COR_NOVA_P15 = '#3B5BDB';
export const LOGO_NOVA_P15 = gerarLogoPng(COR_NOVA_P15, '#93B4FF', 'pico');

// ---- Sessões com outra marca (o seed da sessão principal fixa a Aurora) ----

// Cópia de `PERMISSOES_ADMINISTRADOR_AURORA` do seed (não exportada): o menu das três consultorias fica igual ao da Aurora.
const PERMISSOES_DO_PAINEL = [
  'AGENDA_ALTERAR', 'AGENDA_LER', 'ALUNO_ALTERAR', 'ALUNO_ANONIMIZAR', 'ALUNO_CONVITE', 'ALUNO_EXPORTAR', 'ALUNO_LER', 'ALUNO_SENSIVEL_ALTERAR',
  'ALUNO_SENSIVEL_LER', 'ANAMNESE_ALTERAR', 'ANAMNESE_LER', 'ATUALIZACAO_LER', 'ATUALIZACAO_RESPONDER', 'AUDITORIA_LER', 'BIBLIOTECA_ALTERAR',
  'BIBLIOTECA_LER', 'COMUNIDADE_MODERAR', 'CONTA_LER', 'CONTRATO_ALTERAR', 'CONTRATO_LER', 'DIETA_ALTERAR', 'DIETA_LER', 'DIETA_PUBLICAR',
  'EQUIPE_LER', 'ERGOGENICO_ALTERAR', 'ERGOGENICO_LER', 'FINANCEIRO_ALTERAR', 'FINANCEIRO_LER', 'INSCRICAO_ALTERAR', 'INSCRICAO_LER',
  'MARCA_ALTERAR', 'MODELO_ALTERAR', 'MODELO_APLICAR', 'MODELO_LER', 'PAINEL_VER', 'PASTA_ALTERAR', 'PERFIL_ALTERAR', 'QUESTIONARIO_ALTERAR',
  'QUESTIONARIO_LER', 'REGISTRO_LER', 'REGISTRO_REAGIR', 'REGRA_ATENCAO_ALTERAR', 'TREINO_ALTERAR', 'TREINO_LER', 'TREINO_PUBLICAR',
  'USUARIO_ALTERAR', 'VITRINE_ALTERAR', 'VITRINE_LER', 'WHATSAPP_ALTERAR',
];

export function sessaoDoPainel(m: MarcaDoM01): { login: LoginResponse; eu: EuResponse; consultoria: ConsultoriaResponse } {
  const usuario: UsuarioResumo = { id: TREINADORA_AURORA.id, nome: m.treinador, email: m.email, papel: 'TREINADOR' };
  const eu: EuResponse = {
    usuario, marca: m.marca, perfil: { id: 'p-adm', nome: 'Administrador', acessoTotal: true }, permissoes: PERMISSOES_DO_PAINEL,
    funcionalidadesDoPlano: ['MOBILIDADE', 'PDF', 'EQUIPE'], termosPendentes: false, termosVersao: '2026-10', contratosHabilitados: true,
    pagamentosHabilitados: true, recebimentoOnlineHabilitado: true, overtrainingPayHabilitado: false, kiwifyHabilitada: false,
    regrasAtencaoHabilitada: true, retornoHabilitado: true, vitrineHabilitada: true, lojaHabilitada: true, marketplaceHabilitado: true,
    migracaoAssistidaHabilitada: true, cicloHabilitado: true, unidadeDeCargaHabilitada: true, cardioIntervaladoHabilitado: true,
    importacaoPorImagemHabilitada: true, pushHabilitado: true, whatsappHabilitado: false, pagarNoIos: true, pagarNoAndroid: true,
  };
  return {
    login: { accessToken: 'token-m01', expiresIn: 900, usuario, marca: m.marca },
    eu,
    consultoria: { marca: m.marca, versao: 4, diasAtualizacaoPadrao: 14, metaDoPeso: 'REDUZIR', emailRemetenteNome: m.marca.nome, emailResponderPara: m.email },
  };
}

// ---- Aluno (M01): o plano do Lucas da fatia 01, com o treino A de hoje concluído ----

const TREINO_VERSAO_ID = 't1000000-0000-4000-8000-000000000201';
export const SESSAO_DE_HOJE = CONTEUDO_TREINO.sessoes[0];

export function painelDoAluno(marca: Marca): PainelAluno {
  return {
    atualizacao: null,
    marca,
    aluno: { nome: ALUNO_LUCAS.nome },
    treino: {
      planoId: PLANO_TREINO_ID, versaoId: TREINO_VERSAO_ID, numero: 1, titulo: 'Ciclo 04 — Hipertrofia Superior/Inferior',
      inicio: '2026-11-02', fim: '2026-12-27', publicadoEm: '2026-11-24T13:15:00Z', conteudo: CONTEUDO_TREINO,
    },
    ultimasCargas: {},
    configuracao: { arredondamentoKg: 1, tipoTrabalho: 'WS' },
    geradoEm: HOJE_ISO_ALUNO,
  };
}

export function sessaoDoAluno(marca: Marca): { login: LoginResponse; eu: EuResponse } {
  const usuario: UsuarioResumo = { id: ALUNO_LUCAS.usuarioId!, nome: ALUNO_LUCAS.nome, email: ALUNO_LUCAS.email!, papel: 'ALUNO', telefone: ALUNO_LUCAS.telefone };
  return {
    login: { accessToken: 'token-m01-aluno', expiresIn: 900, usuario, marca },
    eu: {
      usuario, marca, aluno: { id: ALUNO_LUCAS.id, nome: ALUNO_LUCAS.nome, sexo: 'MASCULINO', acessoDesativadoMotivo: null, contratoPendenteVencido: false },
      termosPendentes: false, termosVersao: '2026-10', retornoHabilitado: true, pagamentosHabilitados: true, contratosHabilitados: true,
      pagarNoIos: true, pagarNoAndroid: true, cicloHabilitado: true, vitrineHabilitada: true, unidadeDeCargaHabilitada: true,
      cardioIntervaladoHabilitado: true, whatsappDaConsultoria: '11900000000',
    },
  };
}

/** Cargas de trabalho do treino A de hoje, por exercício (kg). */
const CARGAS_DE_HOJE = [72, 64, 22, 60, 0, 30, 26, 18];

export const EXECUCOES_DE_HOJE: DiaDeTreino[] = [{
  data: HOJE_DATA,
  sessoes: [{
    sessaoUid: SESSAO_DE_HOJE.uid, sessao: SESSAO_DE_HOJE.nome, planoVersaoId: TREINO_VERSAO_ID,
    exercicios: SESSAO_DE_HOJE.exercicios.map((e, i) => ({
      exercicioUid: e.uid, exercicioId: e.exercicioId, nome: e.nome,
      series: e.series.map((s) => {
        const aquecimento = s.tipo === 'WARM_UP';
        return {
          id: `reg-${s.uid}`, serieUid: s.uid, tipo: s.tipo ?? 'WORKING', trabalho: !aquecimento, carga: aquecimento ? Math.round((CARGAS_DE_HOJE[i] ?? 20) * 0.5) : (CARGAS_DE_HOJE[i] ?? 20),
          unidade: 'kg' as const, repeticoes: s.repsMax ?? s.repsMin ?? 10, concluida: true, observacao: null,
        };
      }),
    })),
  }],
}];

export const SESSOES_CONCLUIDAS: SessoesConcluidasResponse = {
  totalConcluidos: 14,
  sessoes: [{
    id: 'c1000000-0000-4000-8000-000000000114', planoVersaoId: TREINO_VERSAO_ID, sessaoUid: SESSAO_DE_HOJE.uid, data: HOJE_DATA,
    concluida: true, resultado: 'COMPLETA', duracaoSegundos: 3120, comentario: null,
  }],
};
