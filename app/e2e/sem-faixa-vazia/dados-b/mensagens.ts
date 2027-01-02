import type { ConversaResumo, MensagemDaConversa, SobreAConversa } from '../../../src/api/tipos';
import { erroApi, json, type PedidoFalso, type RespostasApi } from '../../api-falsa';

/** Mensagens do WhatsApp (grupo B): conversas fictícias, com "hoje" em 19/10/2026, 12:00 de Brasília (`fixarHoje`). */
const id = (letra: string, n: number) => `${letra}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const PERMISSOES_DAS_MENSAGENS = ['WHATSAPP_CONVERSAS_VER', 'WHATSAPP_CONVERSAS_RESPONDER'];

const conversa = (n: number, parte: Partial<ConversaResumo>): ConversaResumo => ({
  id: id('f', n), nome: `Pessoa Fictícia ${String(n).padStart(2, '0')}`, telefone: `55459000000${String(n).padStart(2, '0')}`, vinculo: 'ALUNO', alunoId: id('a', n), inscricaoId: null,
  previa: { tipo: 'TEXTO', texto: 'Combinado, até lá!', daConsultoria: false, apagada: false }, ultimaMensagemEm: `2026-10-${String(18 - (n % 12)).padStart(2, '0')}T14:${String(59 - n).padStart(2, '0')}:00Z`,
  naoLidas: 0, arquivada: false, respostaLivreAte: null, sugestoes: [], ...parte,
});
const previa = (texto: string, daConsultoria = false): ConversaResumo['previa'] => ({ tipo: 'TEXTO', texto, daConsultoria, apagada: false });

export const ANA = conversa(1, {
  nome: 'Ana Fictícia', previa: previa('Consegui aumentar a carga no agachamento! Posso subir de novo na próxima?'), ultimaMensagemEm: '2026-10-19T14:42:00Z', naoLidas: 2, respostaLivreAte: '2026-10-20T14:42:00Z',
});
/** A janela de 24 h já fechou. */
export const BRUNO = conversa(2, { nome: 'Bruno Fictício', previa: previa('Obrigado, vou testar hoje.'), ultimaMensagemEm: '2026-10-17T21:10:00Z', respostaLivreAte: '2026-10-18T21:10:00Z' });
export const CARLA = conversa(3, {
  nome: 'Carla Interessada de Nome Bem Comprido da Silva', vinculo: 'INTERESSADO', alunoId: null, inscricaoId: id('d', 3), previa: previa('Vocês atendem à distância?'), ultimaMensagemEm: '2026-10-19T13:05:00Z', naoLidas: 1,
  respostaLivreAte: '2026-10-20T13:05:00Z',
});
export const SEM_CADASTRO = conversa(4, { nome: null, vinculo: 'SEM_CADASTRO', alunoId: null, previa: { tipo: 'AUDIO', texto: null, daConsultoria: false, apagada: false }, ultimaMensagemEm: '2026-10-19T11:20:00Z', respostaLivreAte: '2026-10-20T11:20:00Z' });
export const CONVERSAS: ConversaResumo[] = [
  ANA, CARLA, SEM_CADASTRO,
  conversa(5, { previa: previa('Te mandei o treino novo pelo app.', true), ultimaMensagemEm: '2026-10-18T19:30:00Z' }),
  BRUNO,
  ...Array.from({ length: 14 }, (_, i) => conversa(i + 6, i % 5 === 4 ? { vinculo: 'INTERESSADO', alunoId: null, inscricaoId: id('d', i + 6) } : {})),
].sort((a, b) => Date.parse(b.ultimaMensagemEm) - Date.parse(a.ultimaMensagemEm));

const mensagem = (n: number, enviadaEm: string, texto: string | null, parte: Partial<MensagemDaConversa> = {}): MensagemDaConversa => ({
  id: id('e', n), idDoAparelho: null, origem: 'CONTATO', tipo: 'TEXTO', situacao: 'RECEBIDA', motivo: null, texto, autorId: null, autorNome: null, respondeA: null, importada: false,
  enviadaEm, editadaEm: null, apagadaEm: null, ...parte,
});
const nossa = (situacao: MensagemDaConversa['situacao'], parte: Partial<MensagemDaConversa> = {}): Partial<MensagemDaConversa> => ({ origem: 'APP', situacao, autorId: 'u0000000-0000-4000-8000-000000000001', autorNome: 'Treinadora Teste', ...parte });

/** A conversa da Ana: dias, situações, mídia que o app ainda não mostra, reação, resposta citada, aviso e outra pessoa da equipe. */
export const MENSAGENS_DA_ANA: MensagemDaConversa[] = [
  mensagem(101, '2026-10-16T12:00:00Z', 'Oi, Ana! Seu treino novo já está no app.', nossa('LIDA', { origem: 'AVISO', tipo: 'MODELO', autorId: null, autorNome: null })),
  mensagem(102, '2026-10-16T13:10:00Z', 'Vi sim, obrigada!'),
  mensagem(103, '2026-10-18T18:00:00Z', 'Como foi o treino de pernas?', nossa('LIDA', { autorId: id('u', 9), autorNome: 'Assistente Fictício' })),
  mensagem(104, '2026-10-18T18:20:00Z', null, { tipo: 'AUDIO' }),
  mensagem(105, '2026-10-18T18:25:00Z', 'Foi bom, mas senti a última série mais pesada do que na semana passada.\nDescansei dois minutos entre uma e outra.', {}),
  mensagem(106, '2026-10-18T18:40:00Z', 'Pode manter dois minutos. Se a última repetição sair limpa, sobe 2 kg na próxima.', nossa('LIDA', { origem: 'CELULAR', autorId: null, autorNome: null, respondeA: id('e', 105) })),
  mensagem(107, '2026-10-18T18:41:00Z', '👍', { tipo: 'REACAO', respondeA: id('e', 106) }),
  mensagem(108, '2026-10-19T14:20:00Z', 'Bom dia! Hoje é agachamento, certo?', nossa('ENTREGUE')),
  mensagem(109, '2026-10-19T14:41:00Z', 'Consegui aumentar a carga no agachamento!'),
  mensagem(110, '2026-10-19T14:42:00Z', 'Posso subir de novo na próxima?'),
];

const SINCRONIZADO = '2026-10-19T15:00:00Z';
const casa = (c: ConversaResumo, filtro: string | null) => (filtro === 'NAO_LIDAS' ? c.naoLidas > 0 : filtro === 'ALUNOS' ? c.vinculo === 'ALUNO' : filtro === 'INTERESSADOS' ? c.vinculo === 'INTERESSADO'
  : filtro === 'SEM_CADASTRO' ? c.vinculo === 'SEM_CADASTRO' : true);

/** Um servidor em memória com o contrato de `ConversasController`: guarda o que foi enviado, lido e arquivado. */
export function servidorDeConversas({ conversas = CONVERSAS, mensagens = { [ANA.id]: MENSAGENS_DA_ANA } as Record<string, MensagemDaConversa[]>, situacao = 'CONECTADA' } = {}) {
  const lista = conversas.map((c) => ({ ...c }));
  const daConversa = (c: ConversaResumo) => (mensagens[c.id] ??= [mensagem(200 + Number(c.id.slice(-3)), c.ultimaMensagemEm, c.previa?.texto ?? null, { tipo: c.previa?.tipo ?? 'TEXTO', ...(c.previa?.daConsultoria ? nossa('ENTREGUE') : {}) })]);
  /** O que a próxima consulta das mudanças (`?depois=`) devolve. */
  let mudancas: MensagemDaConversa[] = [];
  const escondidas = new Set<string>();
  const apagar = (c: ConversaResumo) => { lista.splice(lista.indexOf(c), 1); };
  const achar = (p: PedidoFalso) => lista.find((c) => c.id === p.caminho.split('/')[3]);
  const mudar = (c: ConversaResumo, parte: Partial<ConversaResumo>) => Object.assign(c, parte);
  const comConversa = (fazer: (c: ConversaResumo, p: PedidoFalso) => unknown, status = 200): RespostasApi[string] => (p, route) => {
    const c = achar(p);
    if (!c) return json(route, erroApi(404, 'Conversa não encontrada.', 'NAO_ENCONTRADO').corpo, 404);
    const corpo = fazer(c, p);
    return corpo === undefined ? route.fulfill({ status: 204 }) : json(route, corpo, status);
  };
  const ordenar = () => lista.sort((a, b) => Date.parse(b.ultimaMensagemEm) - Date.parse(a.ultimaMensagemEm));
  const rotas: RespostasApi = {
    'GET /whatsapp/conversas/situacao': { corpo: { situacao } },
    'GET /whatsapp/conversas/historico': { corpo: { situacao: 'NENHUMA', progresso: 0, fase: 0, contatos: 0, conversas: 0 } },
    'GET /whatsapp/conversas/contadores': (_p, route) => json(route, { naoLidas: lista.filter((c) => c.naoLidas > 0 && !c.arquivada && !escondidas.has(c.id)).length }),
    // Na lista a resposta livre não vem (só no detalhe), como no servidor.
    'GET /whatsapp/conversas': (p, route) => json(route, { conversas: ordenar().filter((c) => (p.busca.get('filtro') === 'ESCONDIDAS' ? escondidas.has(c.id) : !escondidas.has(c.id) && !c.arquivada && casa(c, p.busca.get('filtro')))).map((c) => ({ ...c, respostaLivreAte: null, sugestoes: [] })), proximoCursor: null }),
    'POST /whatsapp/conversas/buscar': (p, route) => {
      const termo = (p.corpo as { termo: string }).termo.toLowerCase();
      return json(route, { conversas: ordenar().filter((c) => c.nome?.toLowerCase().includes(termo) || c.telefone?.includes(termo)).map((c) => ({ ...c, respostaLivreAte: null, sugestoes: [] })), proximoCursor: null });
    },
    'GET /whatsapp/conversas/{id}': comConversa((c) => c),
    'GET /whatsapp/conversas/{id}/mensagens': comConversa((c, p) => {
      if (!p.busca.get('depois')) return { mensagens: daConversa(c), antes: null, sincronizadoAte: SINCRONIZADO };
      const novas = mudancas;
      mudancas = [];
      return { mensagens: novas, antes: null, sincronizadoAte: SINCRONIZADO };
    }),
    'POST /whatsapp/conversas/{id}/mensagens': comConversa((c, p) => {
      const { idDoAparelho, texto } = p.corpo as { idDoAparelho: string; texto: string };
      // Idempotente pelo id do aparelho, como no servidor.
      const existente = daConversa(c).find((m) => m.idDoAparelho === idDoAparelho);
      if (existente) return existente;
      const nova = mensagem(500 + daConversa(c).length, '2026-10-19T15:00:01Z', texto, nossa('ENVIADA', { idDoAparelho }));
      mensagens[c.id] = [...daConversa(c), nova];
      mudancas = [...mudancas, nova];
      mudar(c, { previa: previa(texto, true), ultimaMensagemEm: nova.enviadaEm });
      return nova;
    }, 201),
    'PUT /whatsapp/conversas/{id}/vinculo': comConversa((c, p) => {
      const { inscricaoId } = p.corpo as { inscricaoId: string };
      const nome = c.sugestoes.find((s) => s.inscricaoId === inscricaoId)?.nome ?? c.nome;
      return mudar(c, { vinculo: 'INTERESSADO', inscricaoId, nome, sugestoes: [] });
    }),
    // "Sobre o aluno": abre sozinho na coluna (tela larga) ou pelo botão de informações.
    'GET /whatsapp/conversas/{id}/sobre': comConversa((c): SobreAConversa => ({
      vinculo: c.vinculo, alunoId: c.alunoId, inscricaoId: c.inscricaoId, podeDesfazer: c.vinculo !== 'SEM_CADASTRO', podeApagar: c.vinculo !== 'ALUNO', candidatos: [],
      ...(c.alunoId ? {
        aluno: { nome: c.nome ?? 'Pessoa Fictícia', desde: '2026-03-07' },
        ultimoTreino: { data: '2026-10-19', sessao: 'Treino A', series: 18 },
        plano: { nome: 'Plano trimestral', proximoVencimento: '2026-11-05', diasDeAtraso: null },
        compromisso: { inicio: null, tipo: null },
      } : {}),
    })),
    'POST /whatsapp/conversas/{id}/esconder': comConversa((c) => { escondidas.add(c.id); }),
    'DELETE /whatsapp/conversas/{id}/esconder': comConversa((c) => { escondidas.delete(c.id); }),
    'DELETE /whatsapp/conversas/{id}': comConversa(apagar),
    'PUT /whatsapp/conversas/{id}/lida': comConversa((c) => { mudar(c, { naoLidas: 0 }); }),
    'PUT /whatsapp/conversas/{id}/nao-lida': comConversa((c) => { mudar(c, { naoLidas: Math.max(1, c.naoLidas) }); }),
    'PUT /whatsapp/conversas/{id}/arquivada': comConversa((c, p) => { mudar(c, { arquivada: (p.corpo as { arquivada: boolean }).arquivada }); }),
  };
  /** Chega mensagem da pessoa (o WhatsApp dá o instante em segundos: duas podem ter o mesmo): entra na conversa e na próxima consulta das mudanças. */
  const chega = (c: ConversaResumo, texto: string) => {
    const nova = mensagem(800 + daConversa(c).length, '2026-10-19T15:00:02Z', texto);
    mensagens[c.id] = [...daConversa(c), nova];
    mudancas = [...mudancas, nova];
    const viva = lista.find((x) => x.id === c.id);
    if (viva) mudar(viva, { naoLidas: viva.naoLidas + 1, previa: previa(texto), ultimaMensagemEm: nova.enviadaEm, arquivada: false });
  };
  return { rotas, chega };
}

/** Uma conversa comprida, em duas páginas: a mais recente e as anteriores. */
export const paginasCompridas = (): RespostasApi => {
  const todas = Array.from({ length: 80 }, (_, i) => mensagem(i + 1, new Date(Date.parse('2026-10-19T10:00:00Z') + i * 60_000).toISOString(), `Mensagem fictícia ${i + 1}`, i % 3 === 0 ? nossa('LIDA') : {}));
  return {
    'GET /whatsapp/conversas/{id}/mensagens': (p, route) => json(route, p.busca.get('depois') ? { mensagens: [], antes: null, sincronizadoAte: SINCRONIZADO }
      : p.busca.get('antes') ? { mensagens: todas.slice(0, 30), antes: null, sincronizadoAte: SINCRONIZADO } : { mensagens: todas.slice(30), antes: 'cursor-ficticio', sincronizadoAte: SINCRONIZADO }),
  };
};
