import { expect, type Page, type Route } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { crc32, deflateSync } from 'node:zlib';

import type {
  ContratoDaConsultoriaResumo, ContratoDetalhe, ContratoDoAlunoDetalhe, ContratoDoAlunoResumo, ContratoResumo, PaginaDeContratos,
} from '../src/api/contratos';
import type { LayoutDeEnvio } from '../src/api/layouts';
import type { PedidoFalso } from './api-falsa';
import { caixaParada } from './layoutEstavel';

/**
 * Peças comuns dos e2e de Layouts e Contratos 2.0 (`layouts-e-contratos.spec.ts`, `contratos-aluno.spec.ts`). Só dados
 * fictícios. Fica fora de um `.spec.ts` para não registrar testes de outro arquivo ao importar.
 */

// ---------------------------------------------------------------- capturas (fora do git: `e2e-capturas/` no .gitignore)

const PASTA_CAPTURAS = process.env.E2E_CAPTURAS ? join(process.env.E2E_CAPTURAS, 'layouts-contratos') : null;
export const COM_CAPTURAS = PASTA_CAPTURAS !== null;
export const TEMAS = ['claro', 'escuro'] as const;
export type TemaDaCaptura = (typeof TEMAS)[number];

/** Grava o tema antes de a página abrir (a preferência da conta no aparelho). */
export async function usarTema(page: Page, usuarioId: string, tema: TemaDaCaptura) {
  await page.addInitScript(([id, t]) => {
    try { localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema: t })); } catch { /* quadro sem armazenamento */ }
  }, [usuarioId, tema === 'claro' ? 'CLARO' : 'ESCURO'] as const);
}

/**
 * Captura da tela inteira: a rolagem é da `Tela`, então a janela cresce até a altura do conteúdo (no mínimo a dela) antes
 * da foto e volta depois. Só grava com `E2E_CAPTURAS`.
 */
export async function capturar(page: Page, nome: string) {
  if (!PASTA_CAPTURAS) return;
  mkdirSync(PASTA_CAPTURAS, { recursive: true });
  const janela = page.viewportSize()!;
  const conteudo = await page.evaluate(() => Math.max(...[...document.querySelectorAll('div')].map((d) => d.scrollHeight)));
  await page.setViewportSize({ width: janela.width, height: Math.min(3200, Math.max(janela.height, conteudo)) });
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(PASTA_CAPTURAS, `${nome}.png`) });
  await page.setViewportSize(janela);
}

/**
 * A área das páginas do `VisualizadorPdf` (a `ScrollView` horizontal) e o "Baixar PDF" ficam dentro da janela. A raiz do
 * react-native-web corta o que passa da largura, então o `scrollWidth` do documento não acusa o estouro: só a caixa.
 */
export async function dentroDaColuna(page: Page, largura: number) {
  for (const alvo of [page.getByLabel('Páginas do documento'), page.getByRole('button', { name: 'Baixar PDF' })]) {
    const caixa = await caixaParada(alvo);
    expect(caixa).toBeTruthy();
    expect(caixa!.x).toBeGreaterThanOrEqual(0);
    expect(caixa!.x + caixa!.width).toBeLessThanOrEqual(largura + 0.5);
  }
}

// ---------------------------------------------------------------- página do PDF em PNG

function pedaco(tipo: string, dados: Buffer) {
  const tamanho = Buffer.alloc(4);
  tamanho.writeUInt32BE(dados.length);
  const corpo = Buffer.concat([Buffer.from(tipo, 'ascii'), dados]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(corpo));
  return Buffer.concat([tamanho, corpo, crc]);
}

/** PNG pequeno em proporção A4 (120 × 170): folha branca com faixas cinza no lugar das linhas de texto. */
function pngDePagina(): Buffer {
  const [l, a] = [120, 170];
  const linhas: Buffer[] = [];
  for (let y = 0; y < a; y += 1) {
    const texto = y > 14 && y < a - 14 && y % 8 < 3;
    const linha = Buffer.alloc(1 + l * 3, 255);
    linha[0] = 0;
    if (texto) for (let x = 12; x < l - 12; x += 1) linha.fill(170, 1 + x * 3, 4 + x * 3);
    linhas.push(linha);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(l, 0);
  ihdr.writeUInt32BE(a, 4);
  ihdr.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pedaco('IHDR', ihdr), pedaco('IDAT', deflateSync(Buffer.concat(linhas))), pedaco('IEND', Buffer.alloc(0)),
  ]);
}

export const PAGINA_PNG = pngDePagina();
export const paginaPng = (_p: PedidoFalso, r: Route) => r.fulfill({ status: 200, contentType: 'image/png', body: PAGINA_PNG });

/** PDF fictício mínimo (só o cabeçalho `%PDF-` importa ao app). */
export const PDF = Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n');
export const arquivoPdf = (_p: PedidoFalso, r: Route) => r.fulfill({ status: 200, contentType: 'application/pdf', body: PDF });

// ---------------------------------------------------------------- layouts

export const layout = (n: number, p: Partial<LayoutDeEnvio> = {}): LayoutDeEnvio => ({
  id: `lay-0000-0000-4000-8000-00000000000${n}`,
  nome: `Layout ${n}`,
  tipoLayout: 'ANIVERSARIO',
  tipoEnvio: 'WHATSAPP',
  assunto: null,
  conteudo: 'Olá, #PESSOA.PRIMEIRO_NOME#!',
  metaModeloNome: null,
  metaModeloIdioma: null,
  metaVariaveis: null,
  ativo: true,
  padrao: false,
  versao: 1,
  atualizadoEm: '2026-12-08T10:00:00Z',
  ...p,
});

// ---------------------------------------------------------------- contratos

export const HASH = '9b74c9897bac770ffc029102a200c5de4c1a6e3f0d2b8a7c6e5f4d3c2b1a0f9e';

export const contrato = (n: number, alunoId: string, p: Partial<ContratoResumo> = {}): ContratoResumo => ({
  id: `k0000000-0000-4000-8000-00000000010${n}`, alunoId, titulo: 'Prestação de serviço', origem: 'MODELO', signatario: 'ALUNO',
  situacao: 'PENDENTE', prazoAte: null, vencido: false, contratacaoId: null, geradoEm: '2026-12-01T15:00:00Z',
  assinadoEm: null, canceladoEm: null, versao: 0, grupoId: null, linkExpiraEm: null, ...p,
});

export const detalheDoContrato = (r: ContratoResumo, paginasPdf: number | null = null): ContratoDetalhe => ({
  ...r, motivoCancelamento: null, sha256: HASH, geradoPorNome: 'Treinador Teste', link: null, paginasPdf,
  texto: r.origem === 'PDF' ? null : '<p>Contratante: <strong>Aluno Teste</strong>.</p><p>Plano Trimestral, valor R$ 997,00.</p>',
  formato: r.origem === 'PDF' ? null : 'HTML',
  assinatura: r.situacao === 'ASSINADO'
    ? { assinadoEm: r.assinadoEm!, nome: 'Aluno Teste da Silva', cpf: null, ip: '203.0.113.7', agente: 'Navegador de teste' }
    : null,
});

export const resumoDoAluno = (r: ContratoResumo): ContratoDoAlunoResumo => ({
  id: r.id, titulo: r.titulo, origem: r.origem, signatario: r.signatario, situacao: r.situacao, prazoAte: r.prazoAte,
  vencido: r.vencido, geradoEm: r.geradoEm, assinadoEm: r.assinadoEm,
});

export const detalheDoAluno = (r: ContratoResumo, paginasPdf: number | null = null): ContratoDoAlunoDetalhe => {
  const d = detalheDoContrato(r, paginasPdf);
  return {
    ...resumoDoAluno(r), texto: d.texto, formato: d.formato, paginasPdf, sha256: d.sha256,
    assinatura: d.assinatura ? { assinadoEm: d.assinatura.assinadoEm, nome: d.assinatura.nome } : null,
  };
};

/** `GET /contratos` como a API responde: a situação filtra, a contagem ignora esse filtro e a página vem cortada. */
export function paginaDeContratos(lista: ContratoDaConsultoriaResumo[], busca: URLSearchParams): PaginaDeContratos {
  const situacao = busca.get('situacao');
  const filtrados = lista.filter((c) => !situacao || c.situacao === situacao);
  const tamanho = Number(busca.get('tamanho') ?? 20);
  const inicio = Number(busca.get('pagina') ?? 0) * tamanho;
  const conta = (s: ContratoDaConsultoriaResumo['situacao']) => lista.filter((c) => c.situacao === s).length;
  return {
    itens: filtrados.slice(inicio, inicio + tamanho), total: filtrados.length,
    porSituacao: { PENDENTE: conta('PENDENTE'), ASSINADO: conta('ASSINADO'), CANCELADO: conta('CANCELADO') },
  };
}
