import type { Page } from '@playwright/test';

import type { AlteracaoDoAgente, ConversaDoAgente, EuResponse, IdentidadeDoAgente, PropostaDoPlano, RespostaDoAgente, SaldoDoAgente } from '../src/api/tipos';
import { erroApi, json, PERMISSOES_TREINADOR, sessao, simularApi, TREINADOR, type RespostasApi } from './api-falsa';
import { ALUNO_ID, BIBLIOTECA, PLANO_ID, planoDetalhe } from './editor-inspetor.dados';

/** A tela com o assistente ligado, só com dados fictícios (`agente-treinador.spec` e `balao-do-assistente.spec`). */
export const PERMISSOES = [...PERMISSOES_TREINADOR, 'AGENTE_USAR', 'TREINO_LER', 'TREINO_ALTERAR', 'TREINO_PUBLICAR', 'DIETA_LER', 'BIBLIOTECA_LER'];
const PASTA_ID = 'f0000000-0000-4000-8000-0000000000a1';
export const EDITOR = `/treinador/treinos/${PLANO_ID}/editar`;
export const CONFIGURACAO = '/treinador/configuracoes/assistente-de-ia';
/** O jeito de responder, atrás do botão "Força e jeito do Over" do Assistente de IA. */
export const APARENCIA = `${CONFIGURACAO}?ver=aparencia`;
export const OVER: IdentidadeDoAgente = { nome: 'Over', estiloAvatar: 'ORBE', tom: 'DIRETO', forca: 'EQUILIBRADO', temAvatarProprio: false, versao: null };
export const SALDO: SaldoDoAgente = { franquiaMensal: 200, usadosNoCiclo: 70, disponivelMensal: 130, saldoAvulso: 50, disponivelTotal: 180, percentualDisponivel: 72, renovaEm: '2027-01-01' };
export const ALTERACAO: AlteracaoDoAgente = { id: 'd0000000-0000-4000-8000-000000000001', tipo: 'TREINO', planoId: PLANO_ID, alunoId: ALUNO_ID, desfeita: false };
export const PROPOSTA: PropostaDoPlano = {
  id: 'e0000000-0000-4000-8000-000000000001', tipo: 'TREINO', planoId: PLANO_ID, alunoId: ALUNO_ID, aluno: 'Aluna Fictícia', plano: 'Treino de novembro',
  diferencas: [{ onde: 'Sessão A · Supino reto com barra', antes: 'Nome: Supino reto com barra\nSéries:\n  1. Tipo NORMAL · Repetições mín. 8',
    depois: 'Nome: Supino com halteres\nSéries:\n  1. Tipo NORMAL · Repetições mín. 8' }],
  consideracoes: [{ dado: 'Relatou dor no ombro direito: o desenvolvimento ficou de fora', origem: 'anamnese de 12/12/2026' }],
  situacao: 'ABERTA', expiraEm: new Date(Date.now() + 15 * 60_000).toISOString(), alteracaoId: null, desfeita: false,
};
export const APLICADA: PropostaDoPlano = { ...PROPOSTA, situacao: 'APLICADA', alteracaoId: ALTERACAO.id };
export const RESPOSTA: RespostaDoAgente = {
  mensagemId: 'c0000000-0000-4000-8000-000000000001', resposta: 'Preparei a troca do supino, mantendo as séries. Confira e aplique.',
  citacoes: [], proposta: PROPOSTA,
  creditos: { consumidos: 3, disponivelTotal: 60, disponivelMensal: 10, saldoAvulso: 50, percentualDisponivel: 24 },
};

/** Uma mensagem como o `GET` da conversa devolve. */
export const mensagem = (id: string, papel: 'USUARIO' | 'ASSISTENTE', texto: string, extra: Partial<ConversaDoAgente['mensagens'][number]> = {}): ConversaDoAgente['mensagens'][number] =>
  ({ id, papel, texto, criadoEm: '2026-12-21T12:00:00Z', citacoes: [], proposta: null, ...extra });

export interface Opcoes { largura: number; chave?: boolean; permissoes?: string[]; tema?: 'CLARO' | 'ESCURO'; rotas?: RespostasApi; caminho?: string; eu?: Partial<EuResponse> }

export async function abrir(page: Page, o: Opcoes) {
  await page.setViewportSize({ width: o.largura, height: 900 });
  if (o.tema) await page.addInitScript(([id, tema]) => localStorage.setItem(`treinos:${id}:preferencias`, JSON.stringify({ tema })), [TREINADOR.id, o.tema] as const);
  // O rascunho do servidor: muda quando a pessoa aplica a proposta e volta ao desfazer.
  let trocado = false;
  const plano = () => {
    const d = planoDetalhe(false);
    // Num plano de pasta, como todo plano que o app cria: é a sessão da pasta que diz o que falta salvar.
    d.plano.pastaId = PASTA_ID;
    d.plano.versao = trocado ? 2 : 1;
    if (trocado) d.rascunho.sessoes[0].exercicios[0].nome = 'Supino com halteres';
    return d;
  };
  const api = await simularApi(page, {
    ...(await sessao(page, TREINADOR, { permissoes: o.permissoes ?? PERMISSOES, agenteHabilitado: o.chave ?? true, ...o.eu })),
    'GET /painel': { corpo: { atualizacoesParaRevisar: 0 } },
    'GET /inscricoes': { corpo: { itens: [], total: 0 } },
    [`GET /alunos/${ALUNO_ID}`]: { corpo: { id: ALUNO_ID, nome: 'Aluna Fictícia' } },
    [`GET /alunos/${ALUNO_ID}/foto-perfil`]: erroApi(404, 'Sem foto.', 'NAO_ENCONTRADO'),
    'GET /exercicios': { corpo: BIBLIOTECA },
    [`GET /planos-treino/${PLANO_ID}`]: (_p, route) => json(route, plano()),
    [`GET /alunos/${ALUNO_ID}/planos-treino`]: (_p, route) => json(route, [plano().plano]),
    [`GET /alunos/${ALUNO_ID}/planos-dieta`]: { corpo: [] },
    [`GET /alunos/${ALUNO_ID}/planos-mobilidade`]: { corpo: [] },
    [`PUT /planos-treino/${PLANO_ID}/rascunho`]: (p, route) => { const d = plano(); return json(route, { ...d, plano: { ...d.plano, versao: d.plano.versao + 1 }, rascunho: (p.corpo as { conteudo: unknown }).conteudo ?? d.rascunho }); },
    [`POST /planos-treino/${PLANO_ID}/validar`]: { corpo: { erros: [], avisos: [] } },
    'GET /agente/configuracao': { corpo: OVER },
    'GET /agente/creditos': { corpo: SALDO },
    'GET /agente/como-eu-trabalho': { corpo: { secoes: [], total: 0, maximo: 100, comecoRapido: [] } },
    'GET /agente/sugestoes': { corpo: { ativas: true, itens: [] } },
    'GET /agente/fontes': { corpo: [] },
    'POST /agente/conversas': { status: 201, corpo: { id: 'b0000000-0000-4000-8000-000000000001' } },
    'POST /agente/conversas/{id}/mensagens': { corpo: RESPOSTA },
    [`POST /agente/propostas/${PROPOSTA.id}/confirmar`]: (_p, route) => { trocado = true; return json(route, APLICADA); },
    [`POST /agente/propostas/${PROPOSTA.id}/recusar`]: { corpo: { ...PROPOSTA, situacao: 'RECUSADA' } },
    [`GET /agente/propostas/${PROPOSTA.id}`]: { corpo: PROPOSTA },
    [`POST /agente/alteracoes/${ALTERACAO.id}/desfazer`]: (_p, route) => { trocado = false; return json(route, { ...ALTERACAO, desfeita: true }); },
    ...o.rotas,
  });
  await page.goto(o.caminho ?? EDITOR);
  return api;
}

export async function capturar(page: Page, nome: string, inteira = false) {
  const pasta = process.env.E2E_CAPTURAS;
  if (!pasta) return;
  const janela = page.viewportSize()!;
  if (inteira) await page.setViewportSize({ width: janela.width, height: 1800 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${pasta}/${nome}.png` });
  if (inteira) await page.setViewportSize(janela);
}

export const botao = (page: Page) => page.getByRole('button', { name: /^Falar com / });
export const campo = (page: Page) => page.getByRole('textbox', { name: 'Pedido ao assistente' });
export const enviar = (page: Page) => page.getByRole('button', { name: 'Enviar', exact: true });
/** O balão (ou o ícone do topo) é `botao`; a conversa é a janela junto dele (PC) ou a folha (celular). */
export const painel = (page: Page, largura: number) => (largura >= 768 ? page.getByTestId('conversa-do-assistente') : page.getByRole('dialog', { name: /^Over/ }));
export const doAgente = (pedidos: { caminho: string }[]) => pedidos.filter((p) => p.caminho.startsWith('/agente'));
