import type { Page, Route } from '@playwright/test';

import type {
  AnteriorDoExercicio, ConsultoriaResponse, DiaDeTreino, EuResponse, Exercicio, ExercicioParaTroca, LoginResponse, Marca, PainelAluno,
  PesoSugeridoDaPasta, PlacasDoExercicio, PlanoPuladoNaCopia, PlanoResumo, RegistroEnvio, TipoPlano, TreinoAtual, TrocaDeExercicio,
  UltimaCarga, UsuarioResumo,
} from '../src/api/tipos';
import type { HistoricoDeTemporadas, Ranking, ResumoDaGamificacao } from '../src/api/gamificacaoTipos';
import { NOVIDADES_FICTICIAS } from '../src/novidades/ficticias';
import { vigiarConfirmacoes } from './confirmacaoPorCima';
import { REGRAS_DO_ALUNO, regrasDaEquipe } from './regrasDaGamificacao';

/**
 * API falsa dos testes de tela (`page.route` em `/api/**`, a mesma origem da web servida). As respostas vão por
 * `MÉTODO /caminho` relativo à API (`GET /eu`, `POST /inscricoes/{id}/aceitar`); `{x}` casa um segmento. O que não
 * estiver no mapa responde 404 no formato do `ApiError` e entra em `naoTratadas`, para o teste mostrar o que faltou
 * simular. Pedidos para fora da origem são abortados (nada sai da máquina). Só dados fictícios.
 */
export type Resposta =
  | { status?: number; corpo?: unknown }
  | ((pedido: PedidoFalso, route: Route) => Promise<void> | void);

export interface PedidoFalso {
  metodo: string;
  caminho: string;
  busca: URLSearchParams;
  corpo: unknown;
}

export type RespostasApi = Record<string, Resposta>;

export const MARCA: Marca = {
  id: 'c0000000-0000-4000-8000-000000000001',
  nome: 'Equipe Teste',
  corPrimaria: '#B91C1C',
  fonteTitulo: 'PADRAO',
  temaPadrao: 'CLARO',
  logoUrl: null,
};

/** `GET /consultoria` padrão (a opção da troca livre ligada, como a V131); `rotasDaConsultoria` grava o PUT. */
export const CONSULTORIA: ConsultoriaResponse = { marca: MARCA, versao: 1, diasAtualizacaoPadrao: null, metaDoPeso: 'REDUZIR', alunoTrocaLivre: true, alunosAnotamAquecimento: false };

export const TREINADOR: UsuarioResumo = {
  id: 'u0000000-0000-4000-8000-000000000001',
  nome: 'Treinadora Teste',
  email: 'treinadora@exemplo.test',
  papel: 'TREINADOR',
};

export const ALUNO: UsuarioResumo = {
  id: 'u0000000-0000-4000-8000-000000000002',
  nome: 'Aluno Teste',
  email: 'aluno@exemplo.test',
  papel: 'ALUNO',
};

/** Permissões do perfil Treinador que as telas testadas usam. */
/** O termo aprovado, versão 1, como a API o manda (`FeedbackEmPostService.TEXTO`). */
export const TERMO_DO_FEEDBACK = 'Autorizo a consultoria a usar trechos do que escrevi nas minhas atualizações, inclusive nas que já enviei, em posts de divulgação, sem o meu nome e sem a minha foto. O trecho pode ser encurtado, sem mudar o sentido. Autorizar é opcional e não muda nada no meu acompanhamento. Posso retirar quando quiser; o que já foi baixado ou publicado não some sozinho.';

export const PERMISSOES_TREINADOR = [
  'PAINEL_VER', 'ALUNO_LER', 'ALUNO_ALTERAR', 'ALUNO_CONVITE', 'ALUNO_SENSIVEL_LER', 'ALUNO_SENSIVEL_ALTERAR',
  'INSCRICAO_LER', 'INSCRICAO_ALTERAR', 'ANAMNESE_LER', 'ANAMNESE_ALTERAR', 'QUESTIONARIO_LER',
];

export function erroApi(status: number, mensagem: string, codigo: string | null = null, fieldErrors: { field: string; message: string }[] = []) {
  return { status, corpo: { status, message: mensagem, codigo, fieldErrors } };
}

function casar(rota: string, chave: string): boolean {
  const re = new RegExp(`^${rota.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{[^}]+\}/g, '[^/]+')}$`);
  return re.test(chave);
}

/**
 * Liga a API falsa na página. Devolve os pedidos recebidos (para conferir corpo e quantidade), os não simulados e as exceções da página.
 * `/actuator/health` e `/publico/configuracao` (verificação humana desligada) já vêm prontos; sem sessão, o refresh é
 * recusado (401) e a web abre como anônima.
 */
/** Gamificação de quem ainda não treinou: Ferro III, 0 XP, gamificação e ranking ligados. Só dados fictícios. */
export const RESUMO_SEM_TREINO: ResumoDaGamificacao = {
  ativa: true, rankingAtivo: true, xp: 0,
  patente: { codigo: 'FERRO', nome: 'Ferro', divisao: 3, inicio: 0, proximo: 80 },
  seguinte: { codigo: 'FERRO', nome: 'Ferro', divisao: 2, inicio: 80, proximo: 160 },
  sequencia: { atual: 0, maior: 0, folgas: 0 },
  participaDoRanking: true, podeParticipar: true, impedimentoDoRanking: null, avisoDoRanking: false, avisarEmblemas: true, modo: 'PERMANENTE', temporada: null, molduraDaTemporada: null,
};

/** Elos fictícios dos colegas. */
export const PATENTE_BRONZE: ResumoDaGamificacao['patente'] = { codigo: 'BRONZE', nome: 'Bronze', divisao: 2, inicio: 410, proximo: 580 };
export const PATENTE_FERRO = RESUMO_SEM_TREINO.patente;

const SEM_TEMPORADAS: HistoricoDeTemporadas = { melhor: null, itens: [] };
const RANKING_VAZIO: Ranking = { periodo: 'TEMPORADA', mes: null, preTemporada: true, ativo: true, participa: true, podeParticipar: true, impedimentoDoRanking: null, primeiros: [], voce: null };

export async function simularApi(page: Page, respostas: RespostasApi = {}) {
  const naoTratadas: string[] = [];
  const pedidos: PedidoFalso[] = [];
  /** Exceções não tratadas na página (tela branca costuma ser isto). */
  const errosDaPagina: string[] = [];
  page.on('pageerror', (erro) => errosDaPagina.push(erro.stack ?? erro.message));
  await vigiarConfirmacoes(page);
  // A academia na conta guarda o que o aparelho enviou, como o servidor: um GET depois do envio não pode "esquecer".
  let academiaNaConta: Record<string, unknown> = { versao: 0, academia: null, equipamentos: {} };
  const mapa: RespostasApi = {
    'GET /actuator/health': { corpo: { status: 'UP' } },
    'GET /publico/configuracao': { corpo: { verificacaoHumana: false, siteKey: '', cadastroAberto: false } },
    // "Avisos no sino" em Aparência e preferências (V626): tudo ligado; o `avisos-do-sino.spec.ts` troca.
    'GET /notificacoes/preferencias': { corpo: { atraso: true, mensagem: true, contrato: true, cobrancaPaga: true, interessado: true } },
    'POST /auth/refresh': erroApi(401, 'Sessão expirada.'),
    // O app do aluno busca as séries já gravadas no servidor ao abrir; sem histórico nos testes.
    // Só contagens, na tela do fim do teste e nos planos; o `assinatura-teste-encerrado.spec.ts` troca.
    'GET /minha-conta/resumo': { corpo: { alunos: 0, equipe: 1, treinos: 0, dietas: 0 } },
    // Janela do fim do teste: nunca, para não cobrir as telas; o `cartao-do-teste.spec.ts` troca.
    'POST /minha-conta/aviso-do-teste': { corpo: { mostrar: false } },
    'GET /aluno/cardios': { corpo: [] },
    'GET /aluno/execucoes': { corpo: [] },
    // O ciclo da aluna: sem ele nos testes que não o conferem (o Início pergunta quando o perfil diz que está ligado).
    'GET /aluno/ciclo': { corpo: { disponivel: false } },
    'POST /aluno/ciclo/convite/dispensar': { status: 204 },
    // "Treinando agora": o sinal do aluno e o bloco do Início; ninguém nos testes que não conferem isso.
    'POST /aluno/treino-ao-vivo': { status: 204 },
    'GET /aluno/treino-ao-vivo/preferencia': { corpo: { ligado: true } },
    'GET /painel/treinando-agora': { corpo: { itens: [] } },
    'GET /aluno/satisfacao/pendente': { corpo: { disponivel: false, conviteId: null, expiraEm: null, areas: [] } },
    // Idem para os itens de mobilidade já marcados no servidor.
    'GET /aluno/mobilidade/registros': { corpo: [] },
    // Imagens dos exercícios do plano (própria ou do catálogo); nenhuma nos testes que não conferem isso.
    'GET /aluno/exercicios/demonstracoes': { corpo: [] },
    // O ponto da aba do aluno pergunta pela anamnese; 404 = nenhuma atribuída (o teste da anamnese troca).
    'GET /aluno/anamnese': erroApi(404, 'Nenhuma anamnese.', 'NAO_ENCONTRADO'),
    // O cartão "Meu perfil" da Conta e o aviso da Comunidade leem isto; visível por escolha (sem aviso) e sem conquistas.
    'GET /aluno/comunidade/perfil': { corpo: { perfilReservado: false, reservadoEfetivo: false, destaques: [], cor: 'AZUL', moldura: 'SIMPLES', opcoesDeDestaque: [] } },
    // Gamificação: o cartão do elo (Início, mural, perfil) e as novidades do "Mandou bem!"; o `gamificacao.spec.ts` troca.
    'GET /aluno/gamificacao': { corpo: RESUMO_SEM_TREINO },
    'GET /aluno/gamificacao/novidades': { corpo: { emblemas: [], xpDeHoje: [], conquistasAtualizadas: false, patenteNova: null, fimDeTemporada: null } },
    'POST /aluno/gamificacao/patente/comemorada': { corpo: { patenteNova: null } },
    'POST /aluno/gamificacao/temporada/comemorada': { corpo: { fimDeTemporada: null } },
    'GET /aluno/gamificacao/temporadas': { corpo: SEM_TEMPORADAS },
    'GET /aluno/gamificacao/ranking': { corpo: RANKING_VAZIO },
    'POST /aluno/gamificacao/ranking/aviso/visto': { status: 204 },
    'GET /aluno/comunidade/perfil/recordes': { corpo: { escolhidos: [], opcoes: [] } },
    'PUT /aluno/comunidade/perfil/recordes': { corpo: { escolhidos: [], opcoes: [] } },
    'GET /aluno/gamificacao/emblemas': { corpo: [] },
    'GET /aluno/gamificacao/extrato': { corpo: { itens: [], temMais: false } },
    'GET /aluno/gamificacao/regras': { corpo: REGRAS_DO_ALUNO },
    // Ficha e Configurações do treinador: desligada nos testes que não conferem isso (o cartão da ficha some).
    'GET /alunos/{id}/gamificacao': { corpo: { resumo: { ...RESUMO_SEM_TREINO, ativa: false }, emblemas: [], temporadas: SEM_TEMPORADAS } },
    'GET /consultoria/gamificacao': { corpo: { gamificacaoAtiva: true, rankingAtivo: true } },
    'GET /consultoria/gamificacao/regras': { corpo: regrasDaEquipe() },
    // Coleções dos vídeos (V088): nenhuma nos testes que não conferem isso (sem elas, a tela não mostra o filtro por coleção).
    // O "Em alta" dos Posts: vazio (a seção some); o `posts-em-alta.spec.ts` troca.
    'GET /posts/em-alta': { corpo: { data: null, atualizadoEm: null, itens: [] } },
    // Vídeo e papel animado com a marca: sem base publicada, nada aparece; o `posts-video.spec.ts` troca.
    'GET /posts/videos': { corpo: [] },
    'GET /comunidade/playlists': { corpo: [] },
    'GET /aluno/comunidade/playlists': { corpo: [] },
    // A faixa do ciclo na pasta e nos editores do aluno consulta isto; desligado não desenha nada.
    'GET /alunos/{id}/ciclo': { corpo: { situacao: 'INDISPONIVEL' } },
    // Ficha: a linha "Avisos pelo WhatsApp" (só com a chave ligada e `WHATSAPP_ALTERAR`).
    'GET /alunos/{id}/avisos-pelo-whatsapp': { corpo: { ligado: false, ultimoAviso: null } },
    // Ficha: o cartão "Prazo de acesso" (V245). Sem prazo nos testes que não conferem isso.
    'GET /alunos/{id}/acesso-ate': { corpo: { motivoBloqueio: null, ate: null, origem: null, contrato: null, financeiroVisivel: false } },
    // Editor da Inscrição: o cartão "Oferta do link", sem oferta por padrão.
    'GET /questionarios/{id}/link/oferta': { corpo: { versao: null, ativa: false, planoComercialId: null, categoria: null, descricao: null,
      diasDeTeste: null, modeloReceitaId: null, modeloNome: null, modeloDesatualizado: false, publicarModelo: false,
      anamneseQuestionarioId: null, validaAte: null, limiteEntradas: null, entradas: 0 } },
    // "Atividade recente" do Resumo da ficha: vazia nos testes que não conferem isso.
    'GET /alunos/{id}/atividade-recente': { corpo: { itens: [] } },
    // A ficha pré-carrega as outras abas 800 ms depois de abrir (texto D, 15/12, `treinador/preCarregarDaFicha`): listas vazias
    // nos testes que abrem uma aba só e não conferem as outras.
    'GET /alunos/{id}/anamneses': { corpo: [] },
    'GET /alunos/{id}/cuidados': { corpo: [] },
    'GET /alunos/{id}/cuidados/exercicios': { corpo: { restrito: false, cuidados: [], semAlerta: [], exercicios: [], semRegioes: [] } },
    'GET /cuidados/para-revisar': { corpo: [] },
    'GET /aluno/cuidados': { corpo: [] },
    'GET /planejamento/orientacoes': { corpo: [] },
    'GET /alunos/{id}/cuidados/alimentos': { corpo: { restrito: false, alergias: [], semAlerta: [], alimentos: [] } },
    'GET /alunos/{id}/liberacoes-medicas': { corpo: { arquivoHabilitado: true, liberacoes: [] } },
    'GET /alunos/{id}/avaliacoes-fisicas': { corpo: [] },
    'GET /alunos/{id}/pesos': { corpo: [] },
    'GET /alunos/{id}/fotos': { corpo: [] },
    // "O que mudou" da revisão da atualização compara com o histórico do aluno: nenhuma anterior nos testes que não conferem isso.
    'GET /alunos/{id}/atualizacoes': { corpo: [] },
    'GET /pastas/{id}/atualizacoes': { corpo: [] },
    // O selo "Vigente" da Folha da pasta (e o cartão de frequência) perguntam isto; nenhuma vigente nos testes que não conferem.
    'GET /alunos/{id}/pastas/vigente': { corpo: { pasta: null } },
    // Os números do menu do treinador (pontos de Atualizações e Interessados); nada nos testes que não conferem isso.
    'GET /painel/contadores-menu': { corpo: { atualizacoesParaRevisar: 0, inscricoesNovas: 0, semRegistro: 0 } },
    // A lista do bloco e da tela "Sem registro" (14/12): ninguém nos testes que não conferem isso.
    'GET /painel/sem-registro': { corpo: { dias: 7, total: 0, itens: [], voltaram: [], avisosEnviados7Dias: 0, mensagem: 'Oi, {primeiro_nome}!' } },
    // O número das abas de Atualizações (os mesmos filtros da lista); zero nos testes que não conferem isso.
    'GET /atualizacoes/contagens': { corpo: { PARA_REVISAR: 0, ATRASADAS: 0, AVISARAM_ATRASO: 0, PROXIMAS: 0 } },
    // Alertas de troca (Início e ficha): nenhuma troca nos testes que não conferem isso.
    'GET /trocas-de-exercicio/pendentes': { corpo: { de: '2026-10-13', ate: '2026-10-19', total: 0, trocas: [] } },
    // Pendências de cobrança do Início (com Financeiro): nenhuma nos testes que não conferem isso.
    'GET /financeiro/pendencias-de-cobranca': { corpo: { itens: [], total: 0 } },
    'GET /alunos/{id}/trocas-de-exercicio': { corpo: { de: '2026-10-13', ate: '2026-10-19', trocas: [] } },
    // Cartão Cardio da ficha: nenhum nos testes que não conferem isso (`cardio-treinador.spec.ts` troca).
    'GET /alunos/{id}/cardios': { corpo: [] },
    // Aniversariantes do Início (com ALUNO_LER): ninguém nos testes que não conferem isso (o bloco diz que não há).
    'GET /alunos/aniversariantes': { corpo: [] },
    // Sugestões do campo e opções do filtro "Profissão"; o `profissao.spec.ts` troca.
    'GET /alunos/profissoes': { corpo: { itens: [], naoInformada: 0 } },
    'GET /inscricoes/profissoes': { corpo: { itens: [], naoInformada: 0 } },
    // Bloco Satisfação do Início (com SATISFACAO_LER): nenhuma resposta nos testes que não conferem isso.
    'GET /satisfacao/painel': { corpo: { totalRespostas: 0, nps: null, promotores: 0, neutros: 0, detratores: 0, convidados: 0, respondidos: 0, taxaDeResposta: null, comAtencao: 0, poucasRespostas: true, areas: [] } },
    // Tags de aluno: nenhuma na consultoria nem no aluno nos testes que não conferem isso (o `e2e/tags-de-aluno.spec.ts` troca).
    'GET /tags-de-alunos': { corpo: [] },
    // Configuração da dieta (22/12): os membros da equipe no Profissional e as sugestões do Objetivo.
    'GET /responsaveis': { corpo: [] },
    'GET /objetivos-de-dieta': { corpo: [] },
    // Novidades do painel: todas as fictícias já vistas (sem janela de entrada e sem selo no menu); o `e2e/novidades.spec.ts` troca.
    'GET /novidades/estado': { corpo: { vistas: NOVIDADES_FICTICIAS.map((n) => n.id), adiadoHoje: false } },
    // Primeiros passos: consultoria nova; só o Início sem o dispensado do aparelho e a Ajuda perguntam (`e2e/primeiros-passos.spec.ts` troca).
    'GET /primeiros-passos': { corpo: { feitos: [], dispensado: false, alunoId: null, plano: null } },
    'PUT /primeiros-passos/marcas/{marca}': { status: 204 },
    'DELETE /primeiros-passos/marcas/DISPENSADO': { status: 204 },
    // Tarefas: só o app de computador pede (o aviso do layout do treinador, `e2e/desktop-atualizacao.spec.ts`).
    'GET /tarefas': { corpo: [] },
    // Sino (N4/N5): nada por ler e lista vazia nos testes que não conferem isso (`e2e/sino-*.spec.ts` trocam).
    'GET /notificacoes/contagem': { corpo: { naoLidas: 0 } },
    // O cartão "Contas a pagar" do Início (quem vê o financeiro): sem nada a pagar, ele não aparece.
    'GET /financeiro/a-pagar': { corpo: { itens: [], atrasadas: { valorCentavos: 0, quantidade: 0 }, hoje: { valorCentavos: 0, quantidade: 0 }, proximos7: { valorCentavos: 0, quantidade: 0 }, depois: { valorCentavos: 0, quantidade: 0 } } },
    'GET /notificacoes': { corpo: { itens: [], naoLidas: 0, novidades: null } },
    'PUT /alunos/{id}/tags': { corpo: [] },
    // Overtraining Pay do aluno: cartão pela página de pagamento do Asaas (nunca formulário no app); URL https fictícia.
    'POST /aluno/financeiro/cobrancas/{id}/overtraining-pay/fatura': { corpo: { url: 'https://pagamento.asaas.exemplo.invalid/i/fatura-ficticia' } },
    // Overtraining Pay: não configurado por padrão quando a flag estiver ligada sem mock específico.
    'GET /financeiro/overtraining-pay': {
      corpo: {
        situacao: 'NAO_CONFIGURADA',
        etapas: { titular: false, documentos: false, cobrancaTeste: false },
        tipoPessoa: null,
        documentoMascarado: null,
        nomeTitular: null,
        emailFinanceiro: null,
        telefoneMascarado: null,
        cep: null,
        enderecoResumo: null,
        rendaMensalCentavos: null,
        repasseAutomatico: true,
        onboardingUrl: null,
        cobrancasLiquidadas: 0,
        homologadaEm: null,
        cobrancaTesteAtiva: null,
        versao: null,
      },
    },
    // Vídeo próprio do exercício: envio desligado nos testes que não conferem isso (o `exercicio-video.spec.ts` troca).
    'GET /exercicios/videos/uso': { corpo: { usadoBytes: 0, limiteBytes: 1_073_741_824, habilitado: false } },
    // Categorias da vitrine: nenhuma nos testes que não conferem isso (o `e2e/vitrine-categorias.spec.ts` troca).
    'GET /vitrine/categorias': { corpo: [] },
    // A Metodologia mostra a troca livre da consultoria (lê o `GET /consultoria`); o teste que grava usa `rotasDaConsultoria`.
    'GET /consultoria': { corpo: CONSULTORIA },
    // Placas por exercício (V131): nenhuma escolha nos testes que não conferem isso (`rotasDePlacasETrocaLivre` troca).
    'GET /aluno/placas': { corpo: [] },
    'GET /alunos/{id}/placas': { corpo: [] },
    // Aparelhos do aluno (V270): nada no servidor; o envio do cadastro é aceito como veio.
    'GET /aluno/aparelhos': { corpo: [] },
    // A academia na conta: nada lá ainda; o que o aparelho enviar é aceito.
    'GET /aluno/academia': (_pedido, route) => json(route, academiaNaConta),
    'POST /aluno/academia': (pedido, route) => {
      const { versaoBase, ...academia } = pedido.corpo as { versaoBase: number } & Record<string, unknown>;
      academiaNaConta = { ...academia, versao: versaoBase + 1 };
      return json(route, { situacao: 'ACEITO', academia: academiaNaConta });
    },
    'POST /aluno/aparelhos': (pedido, route) => {
      const { aparelhos } = pedido.corpo as { aparelhos: ({ id: string; versaoBase: number } & Record<string, unknown>)[] };
      return json(route, {
        resultados: aparelhos.map(({ versaoBase, ...a }) => ({ id: a.id, situacao: 'ACEITO', motivo: null, aparelho: { ...a, versao: versaoBase + 1, ultimas: {} } })),
      });
    },
    // Meta de água do treinador no cadastro (21/12): nenhuma nos testes que não conferem isso (`agua-do-aluno.spec.ts` troca).
    'GET /alunos/{id}/agua/meta': { corpo: { metaMl: null, atualizadaEm: null } },
    // A inscrição que virou o aluno: ele não veio de uma nos testes que não conferem isso (`interessados-aceitos.spec.ts` troca).
    'GET /alunos/{id}/inscricao': { status: 204 },
    // Lembrete de saúde da conversa com o assistente: liberado nos testes que não conferem isso.
    'GET /agente/alunos/{id}/saude': { corpo: { bloqueada: false } },
    // Blocos do formulário e coleta de avaliação (4A): padrões e nenhuma coleta.
    'GET /avaliacao-configuracao': {
      corpo: {
        medidas: ['bracoDireito', 'bracoEsquerdo', 'peitoral', 'cintura', 'abdomen', 'quadril', 'coxaDireita', 'coxaEsquerda', 'panturrilhaDireita', 'panturrilhaEsquerda'],
        vistas: ['FRENTE', 'COSTAS', 'LADO_DIREITO', 'LADO_ESQUERDO'], unidade: 'CM', instrucoes: null, videoUrl: null, versao: null, fotosHabilitadas: false,
      },
    },
    'GET /alunos/{id}/coletas-de-avaliacao': { corpo: [] },
    'GET /aluno/coleta-de-avaliacao': { status: 204 },
    // Avisos no celular (Ajustes): quem tem `INSCRICAO_LER` vê o cartão; tudo ligado nos testes que não conferem isso.
    'GET /eu/preferencias-de-push': { corpo: { atencao: true, inscricao: true, inscricaoPaga: true, retornos: true } },
    ...respostas,
  };
  const rotas = Object.keys(mapa).sort((a, b) => b.length - a.length);
  await page.route((url) => url.hostname !== 'localhost', (route) => route.abort());
  await page.route('**/api/**', async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const caminho = url.pathname.replace(/^\/api/, '');
    const chave = `${req.method()} ${caminho}`;
    let corpo: unknown = null;
    try {
      corpo = req.postDataJSON();
    } catch {
      corpo = req.postData();
    }
    const pedido: PedidoFalso = { metodo: req.method(), caminho, busca: url.searchParams, corpo };
    pedidos.push(pedido);
    const rota = rotas.find((r) => r === chave) ?? rotas.find((r) => casar(r, chave));
    const r = rota ? mapa[rota] : undefined;
    if (typeof r === 'function') return r(pedido, route);
    if (!r) naoTratadas.push(chave);
    const { status = 200, corpo: resposta = undefined } = r ?? erroApi(404, 'Não encontrado.', 'NAO_ENCONTRADO');
    if (status === 204 || resposta === undefined) return route.fulfill({ status: status === 200 ? 204 : status });
    return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(comoAApi(resposta)) });
  });
  semRespostaSemRede(page);
  return { naoTratadas, pedidos, errosDaPagina };
}

/**
 * `setOffline(true)` não cala os mocks de `page.route`, e para o app qualquer resposta da API é "a internet voltou"
 * (`aoResponderApi`). Sem rede a API falsa cai junto, inclusive as rotas que o spec registrou por cima: o abort é a
 * rota mais nova enquanto durar.
 */
function semRespostaSemRede(page: Page) {
  const daApi = (url: URL) => /^\/(api|actuator)\//.test(url.pathname);
  const cair = (route: Route) => route.abort('internetdisconnected');
  const contexto = page.context();
  const setOffline = contexto.setOffline.bind(contexto);
  contexto.setOffline = async (semRede) => {
    await page.unroute(daApi, cair);
    if (semRede) await page.route(daApi, cair);
    await setOffline(semRede);
  };
}

/** Como a API: a resposta com `dieta` sempre traz `alergenos` (nulo sem cuidado); sem o campo é a cópia de antes dele. */
const comoAApi = (corpo: unknown) => (corpo && typeof corpo === 'object' && 'dieta' in corpo && !('alergenos' in corpo) ? { ...corpo, alergenos: null } : corpo);

/** Responde JSON a partir de uma função de pedido (atalho para `route.fulfill`). */
export function json(route: Route, corpo: unknown, status = 200) {
  return route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(comoAApi(corpo)) });
}

/**
 * O pedido falha porque o aparelho ficou sem internet: antes do abort, a página passa a dizer `navigator.onLine` falso e
 * recebe o evento `offline`, como o navegador faz quando a rede cai. Só o `route.abort` não basta desde 14/12: falha de
 * rede com o aparelho online é a API fora do ar na troca de versão e repete por até 2 min (`api/repetirNaTroca`); sem rede
 * no aparelho, o app falha na hora. Não usa `context().setOffline` para o teste ainda poder navegar (`page.goto`) e os
 * outros pedidos simulados seguirem; uma página nova volta a dizer online.
 */
export async function semInternet(page: Page, route: Route) {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    window.dispatchEvent(new Event('offline'));
  });
  return route.abort('internetdisconnected');
}

/** A rede voltou depois de {@link semInternet}: `navigator.onLine` verdadeiro e os avisos que o navegador dá (o NetInfo ouve `connection`). */
export async function voltaAInternet(page: Page) {
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    (navigator as Navigator & { connection?: EventTarget }).connection?.dispatchEvent(new Event('change'));
    window.dispatchEvent(new Event('online'));
  });
}

/** O que fica gravado no aparelho antes de a página abrir (ver {@link sessao}). */
export interface AparelhoFalso {
  /** Marca o passeio do primeiro acesso como visto (padrão). `false`: o passeio abre, como no primeiro acesso. */
  passeioVisto?: boolean;
  /**
   * Estado dos Primeiros passos do Início (`treinos:<id>:primeirosPassos`). Padrão `{"dispensado":true}`: o bloco não
   * cobre o Início nem faz consultas a mais. `null`: não grava nada (o bloco aparece, como no primeiro uso).
   */
  primeirosPassos?: string | null;
}

/**
 * Sessão aberta como na volta ao app: o refresh (cookie, na web) devolve a sessão e o `/eu` traz o perfil com os termos
 * aceitos. O passeio do primeiro acesso fica marcado como visto, para não cobrir a tela, e os Primeiros passos do Início
 * ficam dispensados (`aparelho` muda os dois). Só grava o que ainda não existe: recarregar a página mantém o que a tela
 * gravou (o teste de "Já conferi" depois de recarregar).
 */
export async function sessao(page: Page, usuario: UsuarioResumo, extra: Partial<EuResponse> = {}, aparelho: AparelhoFalso = {}): Promise<RespostasApi> {
  const primeirosPassos = aparelho.primeirosPassos === undefined ? JSON.stringify({ dispensado: true }) : aparelho.primeirosPassos;
  await page.addInitScript(({ id, passeio, passos }) => {
    // O script roda em todo quadro da página, inclusive no iframe do player (sandbox, outra origem), onde o localStorage nega acesso.
    try {
      if (passeio) localStorage.setItem(`treinos:${id}:passeioVisto`, '1');
      const chave = `treinos:${id}:primeirosPassos`;
      if (passos !== null && localStorage.getItem(chave) === null) localStorage.setItem(chave, passos);
    } catch { /* quadro sem acesso ao armazenamento: nada a preparar ali */ }
  }, { id: usuario.id, passeio: aparelho.passeioVisto !== false, passos: primeirosPassos });
  const login: LoginResponse = { accessToken: 'token-falso', expiresIn: 900, usuario, marca: MARCA };
  const eu: EuResponse = {
    usuario,
    marca: MARCA,
    termosPendentes: false,
    termosVersao: '2026-10',
    // As chaves da plataforma do "Pagar" no celular vêm sempre no /eu (padrão desligadas); a web não depende delas.
    pagarNoIos: false,
    pagarNoAndroid: false,
    // "Concluir treino" vem desligado; o teste que o usa liga por `extra`.
    retornoHabilitado: false,
    // A escolha de kg/lb vem desligada; o teste que a usa liga por `extra`.
    unidadeDeCargaHabilitada: false,
    // O contrato digital vem desligado (o app nem o consulta); o `e2e/contratos.spec.ts` liga por `extra`.
    contratosHabilitados: false,
    ...(usuario.papel === 'TREINADOR'
      ? { perfil: { id: 'p1', nome: 'Treinador', acessoTotal: false }, permissoes: PERMISSOES_TREINADOR }
      : { aluno: { id: 'a0000000-0000-4000-8000-000000000002', nome: usuario.nome }, alunoTrocaLivre: true, alunosAnotamAquecimento: false }),
    ...extra,
  };
  // O Início do treinador conta os interessados novos e os retornos pelas contagens da fila (zeradas aqui; o teste que
  // precisa de outro número a substitui). A Agenda pede os retornos do período;
  // Interessados, a fila "Para fazer agora" e as perguntas em destaque.
  const contagens: RespostasApi = usuario.papel === 'TREINADOR'
    ? { 'GET /inscricoes/contagens': { corpo: { porSituacao: { NOVA: 0, EM_CONTATO: 0, EM_NEGOCIACAO: 0, ACEITA: 0, RECUSADA: 0, DESISTIU: 0 }, abertas: 0, encerradas: 0, todas: 0, retornosAtrasados: 0, retornosHoje: 0 } }, 'GET /inscricoes/retornos': { corpo: [] },
      'GET /inscricoes/para-fazer': { corpo: { itens: [], total: 0 } }, 'GET /inscricoes/destaques': { corpo: { escolhidas: [], disponiveis: [] } } }
    // Nada na página da consultoria: as telas de acesso pausado e encerrado perguntam, para oferecer a retirada.
    : { 'GET /aluno/avaliacao': { corpo: { paginaPublicada: false, nomeCurto: '', iniciais: '', avaliacao: null, podeAvaliar: true, podeAutorizarFotos: true, fotosNaPagina: false, rostoNaPagina: false, resultados: [] } },
      // A Conta e as telas de bloqueio perguntam: desligado, como nasce (item 45).
      'GET /aluno/feedback-em-post': { corpo: { autorizadoEm: null, versao: 1, texto: TERMO_DO_FEEDBACK, podeAutorizar: true } } };
  return { 'POST /auth/refresh': { corpo: login }, 'GET /eu': { corpo: eu }, ...contagens };
}

/** Código do link do e-mail que a confirmação falsa aceita; qualquer outro é o 404 `CADASTRO_LINK_INVALIDO`. */
export const CODIGO_DE_CADASTRO_VALIDO = 'codigo-de-cadastro-ficticio-0001';

/**
 * Cadastro de treinador com confirmação de e-mail, como a API: o pedido responde 202 `{aceito:true}` igual para qualquer
 * e-mail (novo ou repetido), ou o 503 `CADASTRO_INDISPONIVEL` com `indisponivel`; a confirmação com
 * {@link CODIGO_DE_CADASTRO_VALIDO} devolve a sessão de {@link TREINADOR}, e com outro código o 404 `CADASTRO_LINK_INVALIDO`.
 */
export function rotasDoCadastroDeTreinador(opcoes: { indisponivel?: boolean; cepIndisponivel?: boolean } = {}): RespostasApi {
  return {
    // Busca de CEP pública do cadastro: 85800000 é achado; outro CEP dá 404; `cepIndisponivel` responde 503 (digitar à mão).
    'POST /publico/cadastro-treinador/cep': (pedido, route) => {
      const { cep } = (pedido.corpo ?? {}) as { cep?: string };
      if (opcoes.cepIndisponivel) {
        const e = erroApi(503, 'A busca de CEP está indisponível.', 'CEP_INDISPONIVEL');
        return json(route, e.corpo, e.status);
      }
      if (cep !== '85800000') {
        const e = erroApi(404, 'CEP não encontrado.', 'CEP_NAO_ENCONTRADO');
        return json(route, e.corpo, e.status);
      }
      return json(route, { logradouro: 'Rua Fictícia', bairro: 'Centro', cidade: 'Cascavel', uf: 'PR' });
    },
    'POST /auth/cadastro-treinador': opcoes.indisponivel
      ? erroApi(503, 'O cadastro está indisponível no momento. Tente de novo mais tarde.', 'CADASTRO_INDISPONIVEL')
      : { status: 202, corpo: { aceito: true } },
    'POST /auth/cadastro-treinador/consultar': (pedido, route) => {
      const { codigo } = (pedido.corpo ?? {}) as { codigo?: string };
      if (codigo !== CODIGO_DE_CADASTRO_VALIDO) {
        const e = erroApi(404, 'Link inválido ou vencido. Faça o cadastro de novo.', 'CADASTRO_LINK_INVALIDO');
        return json(route, e.corpo, e.status);
      }
      return json(route, { nome: 'Pessoa Fictícia' });
    },
    'GET /publico/termos': { corpo: { versao: '2026-01-01', rascunho: false, documentos: [] } },
    'POST /auth/cadastro-treinador/confirmar': (pedido, route) => {
      const { codigo } = (pedido.corpo ?? {}) as { codigo?: string };
      if (codigo !== CODIGO_DE_CADASTRO_VALIDO) {
        const e = erroApi(404, 'Link inválido ou vencido. Faça o cadastro de novo.', 'CADASTRO_LINK_INVALIDO');
        return json(route, e.corpo, e.status);
      }
      const login: LoginResponse = { accessToken: 'token-falso', expiresIn: 900, usuario: TREINADOR, marca: MARCA };
      return json(route, login);
    },
  };
}

/** Um plano da pasta simulada, com o tipo (o `PlanoResumo` não o traz). Mutável: publicar muda a versão. */
export interface PlanoDaPastaFalsa {
  tipo: TipoPlano;
  plano: PlanoResumo;
}

/** O que a pasta simulada responde em "Publicar tudo", "Copiar pasta para outro aluno" e "peso sugerido". */
export interface PastaFalsa {
  alunoId: string;
  pastaId: string;
  planos: PlanoDaPastaFalsa[];
  /** As permissões da sessão: a de publicar só é pedida dos tipos com alteração (403 e nada publicado). */
  permissoes: readonly string[];
  /** Problemas da validação de cada plano, com o campo já no formato da API (`dieta.<caminho>`). */
  erros?: { field: string; message: string }[];
  avisos?: { field: string; message: string }[];
  /** `null` = sem peso na atualização; `'erro'` = a rota falha (500). */
  pesoSugerido?: PesoSugeridoDaPasta | 'erro';
  /** Resposta da cópia: sucesso (padrão) ou um erro da API. */
  copia?: { status: number; codigo: string | null; mensagem: string };
  /** `pulados` da resposta da cópia (padrão: nenhum). */
  copiaPulados?: PlanoPuladoNaCopia[];
  /**
   * Ids de planos que "outra pessoa salvou" depois de a tela ler a lista: no primeiro "Publicar tudo" a versão deles sobe
   * antes da conferência (a tela mandou a velha, 409 `CONFLITO_EDICAO`) e as listas seguintes já trazem a nova.
   */
  outraPessoaSalvou?: string[];
  /** Tipos cuja lista de planos falha (500) nas primeiras chamadas e depois responde normal (o "Tentar de novo"). */
  listaFalhaNaPrimeiraVez?: TipoPlano[];
}

const PERMISSAO_DE_PUBLICAR: Record<TipoPlano, string> = { treino: 'TREINO_PUBLICAR', dieta: 'DIETA_PUBLICAR', mobilidade: 'TREINO_PUBLICAR' };
const PERMISSAO_DE_LER: Record<TipoPlano, string> = { treino: 'TREINO_LER', dieta: 'DIETA_LER', mobilidade: 'TREINO_LER' };
const PREFIXO_DAS_ROTAS: Record<TipoPlano, string> = { treino: 'planos-treino', dieta: 'planos-dieta', mobilidade: 'planos-mobilidade' };

/**
 * Rotas da pasta como a API (commit 797b9751 com o ajuste de 02/11 e os itens 1 a 5 da revisão): as listas de planos do
 * aluno e `POST /pastas/{id}/publicar` tudo ou nada, na ordem da API: `versoes` obrigatório (400) → permissão de publicar
 * só dos tipos com alteração (403) → dois pendentes do mesmo tipo (409 `PLANOS_PENDENTES_DUPLICADOS`, tipo em
 * `fieldErrors[].field` e id do plano na mensagem) → versão de cada pendente igual à `versao` do plano, ausente ou
 * diferente = 409 `CONFLITO_EDICAO` → erro em qualquer plano (422 `PLANO_INVALIDO`) → aviso sem `confirmarAvisos` (422
 * `CONFIRMAR_AVISOS`); em todos nada muda. `pulados` só traz tipos que a sessão lê. Também a cópia para outro aluno
 * (com `pulados`) e o peso sugerido. Plano com alteração = nunca publicado ou rascunho alterado depois da última publicação.
 */
export function rotasDaPasta(p: PastaFalsa): RespostasApi {
  const pendente = (x: PlanoDaPastaFalsa) => x.plano.versaoPublicada === 0 || x.plano.rascunhoAlteradoDepoisDePublicar;
  const aindaFalha = new Set(p.listaFalhaNaPrimeiraVez ?? []);
  const lista = (tipo: TipoPlano): Resposta => (_pedido, route) => {
    if (aindaFalha.delete(tipo)) {
      const e = erroApi(500, 'Erro.');
      return json(route, e.corpo, e.status);
    }
    return json(route, p.planos.filter((x) => x.tipo === tipo).map((x) => x.plano));
  };
  let jaSalvaramPorFora = false;
  return {
    [`GET /alunos/${p.alunoId}/${PREFIXO_DAS_ROTAS.treino}`]: lista('treino'),
    [`GET /alunos/${p.alunoId}/${PREFIXO_DAS_ROTAS.dieta}`]: lista('dieta'),
    [`GET /alunos/${p.alunoId}/${PREFIXO_DAS_ROTAS.mobilidade}`]: lista('mobilidade'),
    [`POST /pastas/${p.pastaId}/publicar`]: (pedido, route) => {
      const corpo = pedido.corpo as { confirmarAvisos?: boolean; versoes?: Record<string, number> } | null;
      const confirmar = corpo?.confirmarAvisos === true;
      if (!corpo?.versoes || typeof corpo.versoes !== 'object') {
        const e = erroApi(400, 'Informe as versões dos planos.', 'REQUISICAO_INVALIDA', [{ field: 'versoes', message: 'não deve ser nulo' }]);
        return json(route, e.corpo, e.status);
      }
      // A outra pessoa salva depois de a tela ler a lista e antes deste pedido (uma vez só).
      if (!jaSalvaramPorFora && p.outraPessoaSalvou?.length) {
        jaSalvaramPorFora = true;
        for (const x of p.planos) if (p.outraPessoaSalvou.includes(x.plano.id)) x.plano = { ...x.plano, versao: x.plano.versao + 1 };
      }
      const aPublicar = p.planos.filter(pendente);
      if (aPublicar.some((x) => !p.permissoes.includes(PERMISSAO_DE_PUBLICAR[x.tipo]))) {
        const e = erroApi(403, 'Sem permissão.', 'PERMISSAO_NEGADA');
        return json(route, e.corpo, e.status);
      }
      const repetidos = (['treino', 'dieta', 'mobilidade'] as const).flatMap((tipo) => {
        const doTipo = aPublicar.filter((x) => x.tipo === tipo);
        return doTipo.length > 1 ? doTipo.map((x) => ({ field: tipo, message: x.plano.id })) : [];
      });
      if (repetidos.length) {
        const e = erroApi(409, 'A pasta tem mais de um plano com alteração a publicar do mesmo tipo. Nada foi publicado.', 'PLANOS_PENDENTES_DUPLICADOS', repetidos);
        return json(route, e.corpo, e.status);
      }
      if (aPublicar.some((x) => corpo.versoes?.[x.plano.id] !== x.plano.versao)) {
        const e = erroApi(409, 'Outra pessoa alterou os planos desta pasta. Recarregue e confira antes de publicar. Nada foi publicado.', 'CONFLITO_EDICAO');
        return json(route, e.corpo, e.status);
      }
      if (p.erros?.length) {
        const e = erroApi(422, 'Há planos com erros que impedem a publicação. Nada foi publicado.', 'PLANO_INVALIDO', p.erros);
        return json(route, e.corpo, e.status);
      }
      if (p.avisos?.length && !confirmar) {
        const e = erroApi(422, 'Confira os avisos antes de publicar. Nada foi publicado.', 'CONFIRMAR_AVISOS', p.avisos);
        return json(route, e.corpo, e.status);
      }
      const pulados = p.planos.filter((x) => !pendente(x) && p.permissoes.includes(PERMISSAO_DE_LER[x.tipo])).map((x) => ({ tipo: x.tipo, planoId: x.plano.id }));
      const publicados = aPublicar.map((x) => {
        x.plano = { ...x.plano, versaoPublicada: x.plano.versaoPublicada + 1, rascunhoAlteradoDepoisDePublicar: false };
        return { tipo: x.tipo, planoId: x.plano.id, versao: x.plano.versaoPublicada };
      });
      return json(route, { publicados, pulados });
    },
    [`POST /pastas/${p.pastaId}/copiar-para-aluno`]: (_pedido, route) => {
      if (p.copia) {
        const e = erroApi(p.copia.status, p.copia.mensagem, p.copia.codigo);
        return json(route, e.corpo, e.status);
      }
      return json(route, {
        pastaId: 'f0000000-0000-4000-8000-0000000000c1',
        planos: p.planos
          .filter((x) => !(p.copiaPulados ?? []).some((pulado) => pulado.tipo === x.tipo))
          .map((x) => ({ tipo: x.tipo, planoId: `copia-${x.plano.id}` })),
        pulados: p.copiaPulados ?? [],
      });
    },
    [`GET /pastas/${p.pastaId}/peso-sugerido`]: (_pedido, route) => {
      if (p.pesoSugerido === 'erro') {
        const e = erroApi(500, 'Erro.');
        return json(route, e.corpo, e.status);
      }
      return json(route, p.pesoSugerido ?? { pesoKg: null, data: null });
    },
  };
}

/**
 * `GET /exercicios/pagina` como o servidor responde: busca sem acento em nome e grupo, grupos repetidos (OU), modalidades
 * repetidas (OU), `video` e `imagem` (`true` só com, `false` só sem; imagem própria ou foto do catálogo), páginas de
 * `tamanho`, e `grupos` e `modalidades` de toda a lista (sem filtro nenhum, `modalidades` na ordem da tela). Guarda cada
 * consulta recebida em `consultas`, para o teste conferir o que a tela pediu.
 */
const semAcento = (t: string) => t.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase();

export function paginaDeExerciciosFalsa(todos: Exercicio[], consultas: string[] = []): Resposta {
  const ordemDasModalidades = ['LIVRE', 'MAQUINA', 'ELASTICO', 'PESO_CORPORAL', 'CARDIO', 'OUTRO'];
  const confere = (pedido: string | null, tem: boolean) => pedido === null || (pedido === 'true') === tem;
  return (pedido, route) => {
    consultas.push(pedido.busca.toString());
    const termo = semAcento(pedido.busca.get('busca') ?? '');
    const escolhidos = pedido.busca.getAll('grupo');
    const modalidades = pedido.busca.getAll('modalidade');
    const tamanho = Number(pedido.busca.get('tamanho') ?? 30);
    const pagina = Number(pedido.busca.get('pagina') ?? 0);
    const casaram = todos.filter((e) => (escolhidos.length === 0 || escolhidos.includes(e.grupoMuscular?.trim() ?? ''))
      && (modalidades.length === 0 || modalidades.includes(e.modalidade))
      && confere(pedido.busca.get('video'), !!e.videoUrl?.trim())
      && confere(pedido.busca.get('imagem'), e.imagemPropriaEm !== null || e.imagens.length > 0)
      && (!termo || semAcento(`${e.nome} ${e.grupoMuscular ?? ''}`).includes(termo)));
    const grupos = [...new Set(todos.map((e) => e.grupoMuscular?.trim()).filter((g): g is string => !!g))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
    const existentes = ordemDasModalidades.filter((m) => todos.some((e) => e.modalidade === m));
    return json(route, { itens: casaram.slice(pagina * tamanho, (pagina + 1) * tamanho), total: casaram.length, grupos, modalidades: existentes });
  };
}

/** O que a consultoria simulada responde em `GET /consultoria` e grava em `PUT /consultoria/marca`. Mutável. */
export interface ConsultoriaFalsa {
  consultoria: ConsultoriaResponse;
  /** "Outra aba salvou" antes do primeiro PUT: a versão sobe e esse PUT dá 409 `CONFLITO_EDICAO` (uma vez). */
  outraAbaSalvou?: boolean;
}

/**
 * `GET /consultoria` e `PUT /consultoria/marca` como a API (PUT parcial, revisão de 30/11): `versao` diferente da gravada =
 * 409 `CONFLITO_EDICAO` sem gravar; campo ausente mantém, `null` limpa (o `alunoTrocaLivre`, coluna NOT NULL, ignora o `null`);
 * campos da marca vão para `marca`. Cada PUT aceito sobe a versão. `PUT /consultoria/alunos-anotam-aquecimento` grava só a opção.
 */
export function rotasDaConsultoria(c: ConsultoriaFalsa): RespostasApi {
  const camposDaMarca = new Set(['nome', 'corPrimaria', 'fonteTitulo', 'temaPadrao', 'logoUrl', 'temaPdf', 'opcoesPdf', 'mostrarViaOvertraining']);
  return {
    'GET /consultoria': (_p, route) => json(route, c.consultoria),
    'PUT /consultoria/alunos-anotam-aquecimento': (pedido, route) => {
      c.consultoria = { ...c.consultoria, ...(pedido.corpo as { alunosAnotamAquecimento: boolean }) };
      return json(route, c.consultoria);
    },
    'PUT /consultoria/marca': (pedido, route) => {
      if (c.outraAbaSalvou) {
        c.outraAbaSalvou = false;
        c.consultoria = { ...c.consultoria, versao: c.consultoria.versao + 1 };
      }
      const corpo = (pedido.corpo ?? {}) as Record<string, unknown>;
      if (corpo.versao !== c.consultoria.versao) {
        const e = erroApi(409, 'Outra pessoa alterou os dados da consultoria. Recarregue.', 'CONFLITO_EDICAO');
        return json(route, e.corpo, e.status);
      }
      const marca: Record<string, unknown> = { ...c.consultoria.marca };
      const resto: Record<string, unknown> = { ...c.consultoria };
      for (const [campo, valor] of Object.entries(corpo)) {
        if (campo === 'versao' || (campo === 'alunoTrocaLivre' && valor === null)) continue;
        (camposDaMarca.has(campo) ? marca : resto)[campo] = valor;
      }
      c.consultoria = { ...(resto as unknown as ConsultoriaResponse), marca: marca as unknown as Marca, versao: c.consultoria.versao + 1 };
      return json(route, c.consultoria);
    },
  };
}

/** Exercício da biblioteca simulada (inclui os do plano). `ativo` ausente = ativo. */
export interface ExercicioDaBibliotecaFalsa extends ExercicioParaTroca {
  ativo?: boolean;
}

/** Estado da frente "placas no aluno" (`docs/planos/placas-no-aluno.md`) para {@link rotasDePlacasETrocaLivre}. Mutável. */
export interface PlacasETrocaFalsas {
  /** O aluno das rotas do treinador (`/alunos/{id}/...`); outro id = 404. */
  alunoId: string;
  biblioteca: ExercicioDaBibliotecaFalsa[];
  /** A opção da consultoria (D9): vale na busca e na sincronização (D10, D11). */
  trocaLivre: boolean;
  placas: PlacasDoExercicio[];
  /** O histórico: o que `/aluno/execucoes`, `/alunos/{id}/execucoes`, o painel e as trocas leem; o lote aceito entra aqui. */
  dias: DiaDeTreino[];
  /** A versão que o aluno executa (valida a série e o `exercicioId` do lote; dá o nome das trocas). Sem ela, o lote recusa tudo. */
  treino?: TreinoAtual | null;
  /** Base do `GET /aluno/painel`; com ela a rota entra, com `ultimasCargas` (e `anteriores`, se a base os tiver) refeitos do histórico. */
  painel?: PainelAluno;
  /** Erro do próximo `PUT /alunos/{id}/placas/{exercicioId}` (uma vez), para a folha do treinador mostrar. */
  erroNoPesoDoTreinador?: { status: number; codigo: string; mensagem: string; campo?: string } | null;
  /** "Hoje" de Brasília (padrão 19/10/2026, o do `fixarHoje`). */
  hoje?: string;
}

const pesoDaPlacaValido = (p: unknown): p is number =>
  typeof p === 'number' && p >= 0.5 && p <= 50 && Math.abs(p * 100 - Math.round(p * 100)) < 1e-9;
const TECNICAS_COM_ETAPAS = new Set(['CLUSTER', 'REST_PAUSE']);
const somarDiasIso = (data: string, dias: number) => new Date(Date.parse(`${data}T12:00:00Z`) + dias * 86_400_000).toISOString().slice(0, 10);

/**
 * Rotas da frente "placas no aluno" como a API (Onda A, `PlacasDoExercicioService`, `TrocaLivreService`, `SincronizacaoService`),
 * sem importar as regras do app (o falso tem de poder discordar dele):
 * - `GET/PUT /aluno/placas[/{exercicioId}]` e `GET/PUT /alunos/{id}/placas[/{exercicioId}]`, um estado só: o aluno manda
 *   `alteradoNoAparelhoEm` (o mais novo vence; ausente mantém o campo; mais antigo devolve o gravado), o treinador só o peso.
 *   Peso fora de 0,5 a 50 kg ou com 3 casas = 422 `PLACAS_INVALIDAS` no campo `pesoDaPlacaKg`; exercício fora da biblioteca = 404.
 * - `GET /aluno/exercicios/busca?q=&paraExercicioId=`: 403 `TROCA_LIVRE_DESLIGADA` com a opção desligada; ativos, sem o próprio,
 *   cardio só por cardio, trecho do nome sem acento, em ordem de nome, até 30.
 * - `POST /aluno/execucoes/lote`: placas e peso juntos, limites, `carga == placas × peso` em 2 casas, nunca em série com etapas
 *   nem em exercício livre; `exercicioId` vale se for o do plano, uma alternativa da versão ou, com a opção ligada, um ativo da
 *   biblioteca do mesmo tipo; idempotente por `id` e pela chave (versão, série, data), o `alteradoNoAparelhoEm` mais novo vence.
 * - Leituras do histórico (`GET /aluno/execucoes`, `GET /alunos/{id}/execucoes`, o painel) e `GET /alunos/{id}/trocas-de-exercicio`
 *   (últimos 7 dias; a troca livre com o nome do exercício escolhido, lido da biblioteca).
 */
export function rotasDePlacasETrocaLivre(f: PlacasETrocaFalsas): RespostasApi {
  const hoje = f.hoje ?? '2026-10-19';
  const chaveDoId = new Map<string, string>();
  const ultimoDaChave = new Map<string, string>();
  const erro = (route: Route, status: number, mensagem: string, codigo: string | null = null, campo?: string, doCampo?: string) => {
    const e = erroApi(status, mensagem, codigo, campo ? [{ field: campo, message: doCampo ?? mensagem }] : []);
    return json(route, e.corpo, e.status);
  };
  const semAluno = (route: Route) => erro(route, 404, 'Aluno não encontrado.', 'NAO_ENCONTRADO');
  const semExercicio = (route: Route) => erro(route, 404, 'Exercício não encontrado.', 'NAO_ENCONTRADO');
  const pesoInvalido = (route: Route) =>
    erro(route, 422, 'Confira as placas do exercício.', 'PLACAS_INVALIDAS', 'pesoDaPlacaKg', 'O peso da placa vai de 0,5 a 50 kg, com até 2 casas.');
  const naBiblioteca = (id: string | null | undefined) => f.biblioteca.find((e) => e.id === id);
  const linhaDasPlacas = (exercicioId: string, quando: string) => {
    let linha = f.placas.find((p) => p.exercicioId === exercicioId);
    if (!linha) {
      linha = { exercicioId, emPlacas: false, pesoDaPlacaKg: null, alteradoEm: quando };
      f.placas.push(linha);
    }
    return linha;
  };
  const doAluno = (pedido: PedidoFalso) => pedido.caminho.split('/')[2] === f.alunoId;
  const emOrdem = () => [...f.dias].sort((a, b) => a.data.localeCompare(b.data));
  const noPeriodo = (pedido: PedidoFalso) => {
    const de = pedido.busca.get('de') ?? '0000-01-01';
    const ate = pedido.busca.get('ate') ?? '9999-12-31';
    return emOrdem().filter((d) => d.data >= de && d.data <= ate);
  };
  const exercicioDoPlano = (exercicioUid: string) =>
    f.treino?.conteudo.sessoes.flatMap((s) => s.exercicios.map((e) => ({ sessao: s, e }))).find((x) => x.e.uid === exercicioUid);
  const tipoDaMetodologia = (codigo: string | null) => f.treino?.conteudo.metodologia?.configuracao.tipos.find((t) => t.codigo === codigo);
  const trabalhoDoTipo = (tipo: string | null) => {
    const doTipo = tipoDaMetodologia(tipo);
    return doTipo ? doTipo.papel === 'TRABALHO' : tipo === 'WORKING';
  };
  // O histórico mostra o nome do tipo na metodologia ("WS"), como `IndiceVersao.nomeDoTipo`; os anteriores levam o código.
  const nomeDoTipo = (codigo: string | null) => tipoDaMetodologia(codigo)?.nome?.trim() || (codigo ?? 'WORKING');
  const codigoDaSerie = (exercicioUid: string, serieUid: string, senao: string) =>
    exercicioDoPlano(exercicioUid)?.e.series.find((x) => x.uid === serieUid)?.tipo ?? senao;

  const motivoDoRegistro = (r: RegistroEnvio): string | null => {
    if (!r.id || !r.planoVersaoId || !r.sessaoUid || !r.exercicioUid || !r.serieUid || !r.data || !r.alteradoNoAparelhoEm) return 'Registro incompleto.';
    if (!f.treino || r.planoVersaoId !== f.treino.versaoId) return 'Plano não encontrado para este aluno.';
    const doPlano = exercicioDoPlano(r.exercicioUid);
    const serie = doPlano?.e.series.find((s) => s.uid === r.serieUid);
    if (!doPlano || !serie || doPlano.sessao.uid !== r.sessaoUid) return 'Série não existe nesta versão do plano.';
    const principal = doPlano.e.exercicioId;
    const foraDaVersao = !!r.exercicioId && r.exercicioId !== principal && !(doPlano.e.alternativas ?? []).some((a) => a.exercicioId === r.exercicioId);
    if (foraDaVersao) {
      if (!f.trocaLivre) return 'O exercício não é uma alternativa deste exercício nesta versão do plano.';
      const escolhido = naBiblioteca(r.exercicioId);
      if (!escolhido || escolhido.ativo === false || (escolhido.modalidade === 'CARDIO') !== (doPlano.e.modalidade === 'CARDIO')) {
        return 'O exercício escolhido não está disponível para esta troca.';
      }
    }
    if ((r.placas == null) !== (r.pesoDaPlacaKg == null)) return 'Placas e peso da placa vão sempre juntos.';
    if (r.placas != null && r.pesoDaPlacaKg != null) {
      if (serie.tecnica && TECNICAS_COM_ETAPAS.has(serie.tecnica.tipo)) return 'Série com etapas não é registrada em placas.';
      if (!r.exercicioId && !principal) return 'Exercício livre não é registrado em placas.';
      if (!Number.isInteger(r.placas) || r.placas < 1 || r.placas > 50 || !pesoDaPlacaValido(r.pesoDaPlacaKg) || r.placas * r.pesoDaPlacaKg > 2000) {
        return 'Placas de 1 a 50 e placa de 0,5 a 50 kg, com carga até 2000 kg.';
      }
      if (r.carga !== Math.round(r.placas * r.pesoDaPlacaKg * 100) / 100) return 'A carga não confere com as placas.';
    }
    const doId = chaveDoId.get(r.id);
    if (doId && doId !== `${r.planoVersaoId}|${r.serieUid}|${r.data}`) return 'Identificador já usado por outro registro.';
    return null;
  };

  /** Grava a série aceita no histórico (desfazer a troca leva a série de volta ao exercício do plano). */
  const gravar = (r: RegistroEnvio) => {
    const doPlano = exercicioDoPlano(r.exercicioUid)!;
    const serie = doPlano.e.series.find((s) => s.uid === r.serieUid)!;
    const exercicioId = r.exercicioId ?? doPlano.e.exercicioId;
    const daBiblioteca = naBiblioteca(exercicioId);
    const alternativa = doPlano.e.alternativas?.find((a) => a.exercicioId === exercicioId);
    let dia = f.dias.find((d) => d.data === r.data);
    if (!dia) f.dias.push(dia = { data: r.data, sessoes: [] });
    let sessao = dia.sessoes.find((s) => s.sessaoUid === r.sessaoUid && s.planoVersaoId === r.planoVersaoId);
    if (!sessao) dia.sessoes.push(sessao = { sessaoUid: r.sessaoUid, sessao: doPlano.sessao.nome, planoVersaoId: r.planoVersaoId, exercicios: [] });
    for (const e of sessao.exercicios) e.series = e.series.filter((s) => s.serieUid !== r.serieUid);
    sessao.exercicios = sessao.exercicios.filter((e) => e.series.length > 0);
    let exercicio = sessao.exercicios.find((e) => e.exercicioUid === r.exercicioUid && e.exercicioId === exercicioId);
    if (!exercicio) {
      sessao.exercicios.push(exercicio = {
        exercicioUid: r.exercicioUid, exercicioId, nome: alternativa?.nome ?? daBiblioteca?.nome ?? doPlano.e.nome,
        grupoMuscular: daBiblioteca?.grupoMuscular ?? null, series: [],
      });
    }
    exercicio.series.push({
      id: r.id, serieUid: r.serieUid, tipo: nomeDoTipo(serie.tipo), trabalho: trabalhoDoTipo(serie.tipo), carga: r.carga, unidade: 'kg',
      repeticoes: r.repeticoes, concluida: r.concluida, observacao: r.observacao, etapas: r.etapas,
      referenciaCarga: r.referenciaCarga, referenciaOrigem: r.referenciaOrigem, placas: r.placas ?? null, pesoDaPlacaKg: r.pesoDaPlacaKg ?? null,
    });
    // Na ordem do plano, como a API: série regravada ou troca desfeita não vão para o fim.
    const posicaoDaSerie = (uid: string) => doPlano.e.series.findIndex((x) => x.uid === uid);
    exercicio.series.sort((a, b) => posicaoDaSerie(a.serieUid) - posicaoDaSerie(b.serieUid));
    const posicaoDoExercicio = (uid: string) => doPlano.sessao.exercicios.findIndex((x) => x.uid === uid);
    sessao.exercicios.sort((a, b) => posicaoDoExercicio(a.exercicioUid) - posicaoDoExercicio(b.exercicioUid));
  };

  /** Exercícios da biblioteca no histórico, do dia mais antigo ao mais novo (antes de `ate`, se vier). */
  const exerciciosNoHistorico = (ate?: string) =>
    emOrdem().filter((d) => !ate || d.data < ate)
      .flatMap((d) => d.sessoes.flatMap((s) => s.exercicios.filter((e) => e.exercicioId).map((e) => ({ data: d.data, id: e.exercicioId!, exercicioUid: e.exercicioUid, series: e.series }))));
  const ultimasCargas = (): Record<string, UltimaCarga> => {
    const ultimas: Record<string, UltimaCarga> = {};
    for (const { data, id, series } of exerciciosNoHistorico()) {
      for (const s of series) {
        if (!s.trabalho || !s.concluida || s.carga === null) continue;
        const atual = ultimas[id];
        if (atual && atual.data === data && (atual.carga ?? 0) >= s.carga) continue;
        ultimas[id] = { carga: s.carga, repeticoes: s.repeticoes, data, placas: s.placas ?? null, pesoDaPlacaKg: s.pesoDaPlacaKg ?? null };
      }
    }
    return ultimas;
  };
  const anteriores = (ate: string): Record<string, AnteriorDoExercicio> => {
    const porExercicio: Record<string, AnteriorDoExercicio> = {};
    for (const { data, id, exercicioUid, series } of exerciciosNoHistorico(ate)) {
      const feitas = series.filter((s) => s.concluida);
      if (!feitas.length) continue;
      const ordem = new Map<string, number>();
      porExercicio[id] = {
        data,
        series: feitas.map((s) => {
          const tipo = codigoDaSerie(exercicioUid, s.serieUid, s.tipo);
          ordem.set(tipo, (ordem.get(tipo) ?? 0) + 1);
          return { tipo, ordem: ordem.get(tipo)!, carga: s.carga, repeticoes: s.repeticoes, etapas: s.etapas ?? null, placas: s.placas ?? null, pesoDaPlacaKg: s.pesoDaPlacaKg ?? null };
        }),
      };
    }
    return porExercicio;
  };
  const trocas = (): TrocaDeExercicio[] => {
    const de = somarDiasIso(hoje, -6);
    const lista: TrocaDeExercicio[] = [];
    for (const d of f.dias) {
      if (d.data < de || d.data > hoje) continue;
      for (const s of d.sessoes) for (const e of s.exercicios) {
        const doPlano = s.planoVersaoId === f.treino?.versaoId ? exercicioDoPlano(e.exercicioUid) : undefined;
        if (!doPlano?.e.exercicioId || !e.exercicioId || e.exercicioId === doPlano.e.exercicioId) continue;
        const nome = doPlano.e.alternativas?.find((a) => a.exercicioId === e.exercicioId)?.nome ?? naBiblioteca(e.exercicioId)?.nome ?? e.nome;
        lista.push({
          data: d.data, planoVersaoId: s.planoVersaoId, sessaoUid: s.sessaoUid, sessao: s.sessao, exercicioUid: e.exercicioUid,
          principal: { exercicioId: doPlano.e.exercicioId, nome: doPlano.e.nome }, alternativa: { exercicioId: e.exercicioId, nome },
          series: e.series.filter((x) => x.concluida).length, vistoEm: null,
        });
      }
    }
    return lista.sort((a, b) => b.data.localeCompare(a.data));
  };

  const rotas: RespostasApi = {
    'GET /aluno/placas': (_p, route) => json(route, f.placas),
    'PUT /aluno/placas/{exercicioId}': (pedido, route) => {
      const corpo = (pedido.corpo ?? {}) as { emPlacas?: boolean | null; pesoDaPlacaKg?: number | null; alteradoNoAparelhoEm?: string };
      const quando = corpo.alteradoNoAparelhoEm;
      if (!quando || Number.isNaN(Date.parse(quando))) {
        return erro(route, 422, 'Confira as placas do exercício.', 'PLACAS_INVALIDAS', 'alteradoNoAparelhoEm', 'Informe quando a mudança foi feita no aparelho.');
      }
      if (corpo.pesoDaPlacaKg != null && !pesoDaPlacaValido(corpo.pesoDaPlacaKg)) return pesoInvalido(route);
      const exercicioId = pedido.caminho.split('/')[3];
      if (!naBiblioteca(exercicioId)) return semExercicio(route);
      const linha = linhaDasPlacas(exercicioId, quando);
      if (Date.parse(quando) >= Date.parse(linha.alteradoEm)) {
        if (corpo.emPlacas != null) linha.emPlacas = corpo.emPlacas;
        if (corpo.pesoDaPlacaKg != null) linha.pesoDaPlacaKg = corpo.pesoDaPlacaKg;
        linha.alteradoEm = quando;
      }
      return json(route, linha);
    },
    'GET /alunos/{id}/placas': (pedido, route) => (doAluno(pedido) ? json(route, f.placas) : semAluno(route)),
    'PUT /alunos/{id}/placas/{exercicioId}': (pedido, route) => {
      if (!doAluno(pedido)) return semAluno(route);
      const forcado = f.erroNoPesoDoTreinador;
      if (forcado) {
        f.erroNoPesoDoTreinador = null;
        return erro(route, forcado.status, forcado.mensagem, forcado.codigo, forcado.campo);
      }
      const peso = (pedido.corpo as { pesoDaPlacaKg?: unknown } | null)?.pesoDaPlacaKg;
      if (!pesoDaPlacaValido(peso)) return pesoInvalido(route);
      const exercicioId = pedido.caminho.split('/')[4];
      if (!naBiblioteca(exercicioId)) return semExercicio(route);
      const agora = `${hoje}T15:00:00.000Z`;
      const linha = linhaDasPlacas(exercicioId, agora);
      if (linha.pesoDaPlacaKg !== peso) {
        linha.pesoDaPlacaKg = peso;
        linha.alteradoEm = agora;
      }
      return json(route, linha);
    },
    'GET /aluno/exercicios/busca': (pedido, route) => {
      if (!f.trocaLivre) return erro(route, 403, 'Sua consultoria não libera a troca por outro exercício.', 'TROCA_LIVRE_DESLIGADA');
      const para = naBiblioteca(pedido.busca.get('paraExercicioId'));
      if (!para) return semExercicio(route);
      const termo = semAcento(pedido.busca.get('q') ?? '').trim().slice(0, 60);
      const achados = f.biblioteca
        .filter((e) => e.ativo !== false && e.id !== para.id && (e.modalidade === 'CARDIO') === (para.modalidade === 'CARDIO')
          && (!termo || semAcento(e.nome).includes(termo)))
        .sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
        .slice(0, 30)
        .map(({ id, nome, grupoMuscular, modalidade }): ExercicioParaTroca => ({ id, nome, grupoMuscular, modalidade }));
      return json(route, achados);
    },
    'POST /aluno/execucoes/lote': (pedido, route) => {
      const registros = ((pedido.corpo ?? {}) as { registros?: RegistroEnvio[] }).registros ?? [];
      const resultados = registros.map((r) => {
        const motivo = motivoDoRegistro(r);
        if (motivo) return { id: r.id, situacao: 'RECUSADO', motivo };
        const chave = `${r.planoVersaoId}|${r.serieUid}|${r.data}`;
        const ultimo = ultimoDaChave.get(chave);
        if (ultimo && Date.parse(ultimo) > Date.parse(r.alteradoNoAparelhoEm)) return { id: r.id, situacao: 'IGNORADO_ANTIGO', motivo: null };
        chaveDoId.set(r.id, chave);
        ultimoDaChave.set(chave, r.alteradoNoAparelhoEm);
        gravar(r);
        return { id: r.id, situacao: 'ACEITO', motivo: null };
      });
      return json(route, { resultados });
    },
    'GET /aluno/execucoes': (pedido, route) => json(route, noPeriodo(pedido)),
    'GET /alunos/{id}/execucoes': (pedido, route) => (doAluno(pedido) ? json(route, noPeriodo(pedido)) : semAluno(route)),
    'GET /alunos/{id}/trocas-de-exercicio': (pedido, route) =>
      (doAluno(pedido) ? json(route, { de: somarDiasIso(hoje, -6), ate: hoje, trocas: trocas() }) : semAluno(route)),
  };
  if (f.painel) {
    const base = f.painel;
    rotas['GET /aluno/painel'] = (_p, route) => {
      const painel: PainelAluno = {
        ...base,
        ultimasCargas: { ...base.ultimasCargas, ...ultimasCargas() },
        ...(base.anteriores ? { anteriores: { ate: base.anteriores.ate, exercicios: { ...base.anteriores.exercicios, ...anteriores(base.anteriores.ate) } } } : {}),
      };
      return json(route, painel);
    };
  }
  return rotas;
}
