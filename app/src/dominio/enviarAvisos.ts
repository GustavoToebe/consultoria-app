import type { EntregaDeAutomacao, PaginaDeEntregas } from '../api/automacoes';

/**
 * "Enviar todos no app" das Automações (`docs/planos/menos-cliques.md`, D23 a D26): quem vai, quem fica de fora e por quê, e o
 * envio um por um pela rota de sempre (a API confere permissão, consultoria e validade de cada aviso e recusa o já enviado).
 */
export interface AvisoParaEnviar {
  id: string; aluno: string; regra: string;
  /** O que vai para o aluno: o do servidor ou o que o treinador editou no cartão. */
  texto: string;
  /** O texto que estava na fila: se mudar lá, este aviso não é mais o revisado. */
  doServidor: string;
}
export interface ForaDoEnvio { id: string; aluno: string; motivo: string }
export interface ResultadoDoEnvio {
  enviados: number;
  /** Não vão mais: nada a tentar de novo. */
  fora: ForaDoEnvio[];
  falhas: { aviso: AvisoParaEnviar; motivo: string }[];
  /** Falhou sem o servidor dizer que não enviou: pode ter chegado. */
  semResposta: ReadonlySet<string>;
}
/** A edição do cartão vale só para o texto que o servidor tinha quando ela foi feita. */
export type Editados = ReadonlyMap<string, { doServidor: string; texto: string }>;

export const resultadoVazio = (): ResultadoDoEnvio => ({ enviados: 0, fora: [], falhas: [], semResposta: new Set() });

const SAIU = 'Saiu da fila enquanto a lista estava aberta.';
const PODE_TER_IDO = 'Saiu da fila: pode ter sido enviado na primeira tentativa. Confira no Histórico.';

export function separarParaEnviar(fila: readonly EntregaDeAutomacao[], noWhatsapp: readonly string[], editados: Editados): { vao: AvisoParaEnviar[]; fora: ForaDoEnvio[] } {
  const vao: AvisoParaEnviar[] = [];
  const fora: ForaDoEnvio[] = [];
  for (const e of fila) {
    const edicao = editados.get(e.id);
    const texto = (edicao?.doServidor === e.texto ? edicao.texto : e.texto).trim();
    const motivo = e.situacao !== 'PENDENTE' ? 'Resposta do aluno: responda na conversa.'
      : noWhatsapp.includes(e.id) ? 'Você já abriu este aviso no WhatsApp.'
        : !texto ? 'A mensagem está em branco.' : null;
    if (motivo) fora.push({ id: e.id, aluno: e.aluno, motivo });
    else vao.push({ id: e.id, aluno: e.aluno, regra: e.regra, texto, doServidor: e.texto });
  }
  return { vao, fora };
}

/** Todas as páginas. Se a fila andar no meio da leitura (o total muda ou não bate), lê de novo: pular um aviso diria que ele saiu. */
// shortcut: uma saída e uma entrada entre duas páginas mantêm o total; só um cursor na API fecharia.
export async function lerFilaInteira(buscar: (pagina: number) => Promise<PaginaDeEntregas>): Promise<EntregaDeAutomacao[]> {
  let lidos = new Map<string, EntregaDeAutomacao>();
  for (let tentativa = 0; tentativa < 3; tentativa++) {
    lidos = new Map();
    let total = 0;
    let andou = false;
    for (let pagina = 0; ; pagina++) {
      const p = await buscar(pagina);
      p.itens.forEach((e) => lidos.set(e.id, e));
      andou ||= pagina > 0 && p.total !== total;
      total = p.total;
      if (p.itens.length === 0 || lidos.size >= total) break;
    }
    if (!andou && lidos.size === total) break;
  }
  return [...lidos.values()];
}

/**
 * Na hora de enviar: só vai o que continua na fila com o mesmo texto. O aviso cancelado que volta reaproveita o id com texto novo,
 * e a rota aceitaria o antigo.
 */
export function conferirComAFila(avisos: readonly AvisoParaEnviar[], fila: readonly EntregaDeAutomacao[], semResposta: ReadonlySet<string>): { enviar: AvisoParaEnviar[]; fora: ForaDoEnvio[] } {
  const pendentes = new Map(fila.filter((e) => e.situacao === 'PENDENTE').map((e) => [e.id, e.texto]));
  const enviar: AvisoParaEnviar[] = [];
  const fora: ForaDoEnvio[] = [];
  for (const a of avisos) {
    const agora = pendentes.get(a.id);
    if (agora === a.doServidor) { enviar.push(a); continue; }
    fora.push({ id: a.id, aluno: a.aluno, motivo: agora === undefined ? (semResposta.has(a.id) ? PODE_TER_IDO : SAIU)
      : 'A mensagem mudou enquanto a lista estava aberta. Revise a nova na fila.' });
  }
  return { enviar, fora };
}

/** O erro da API, sem depender da classe. */
const lerErro = (e: unknown): { status: number; codigo?: string } => {
  const { status, codigo } = (e ?? {}) as { status?: unknown; codigo?: unknown };
  return { status: typeof status === 'number' ? status : 0, codigo: typeof codigo === 'string' ? codigo : undefined };
};
const MOTIVO_DA_FALHA: Record<number, string> = {
  0: 'Sem resposta do servidor: não dá para saber se chegou.',
  401: 'Sua sessão terminou.',
  403: 'Você não tem permissão para enviar este aviso.',
  429: 'Muitos envios seguidos. Espere um pouco.',
};
/** Com um destes, os próximos falhariam igual. */
const INTERROMPEM = [0, 401, 403, 429, 502, 503, 504];

export async function enviarUmPorUm(avisos: readonly AvisoParaEnviar[], { enviar, parar, semResposta, aoAndar }: {
  enviar: (a: AvisoParaEnviar) => Promise<unknown>;
  /** Lido antes de cada aviso: o treinador parou ou saiu da tela. */
  parar: () => boolean;
  /** O que ficou sem resposta na tentativa anterior. */
  semResposta: ReadonlySet<string>;
  aoAndar: (feitos: number) => void;
}): Promise<ResultadoDoEnvio> {
  const r = resultadoVazio();
  const semRespostaAgora = new Set(semResposta);
  let interrompido = false;
  for (const [i, aviso] of avisos.entries()) {
    interrompido ||= parar();
    if (interrompido) { r.falhas.push({ aviso, motivo: 'Não chegou a ser enviado.' }); continue; }
    try {
      await enviar(aviso);
      r.enviados += 1;
    } catch (e) {
      const { status, codigo } = lerErro(e);
      if (status === 409 || status === 404) {
        r.fora.push({ id: aviso.id, aluno: aviso.aluno, motivo: codigo === 'AVISO_NAO_VALE_MAIS'
          ? 'Não vale mais: o aluno voltou a treinar, saiu do público ou está sem acesso ao app.'
          : semResposta.has(aviso.id) ? PODE_TER_IDO : status === 404 ? SAIU : 'Já tinha sido resolvido antes deste envio.' });
      } else {
        r.falhas.push({ aviso, motivo: MOTIVO_DA_FALHA[status] ?? 'O servidor não conseguiu enviar.' });
        if (status === 0 || status >= 500) semRespostaAgora.add(aviso.id);
        interrompido = INTERROMPEM.includes(status);
      }
    }
    aoAndar(i + 1);
  }
  // A dúvida de antes continua no que nem chegou a ser pedido agora.
  return { ...r, semResposta: new Set(r.falhas.map((f) => f.aviso.id).filter((id) => semRespostaAgora.has(id))) };
}

/** Um motivo, os alunos dele: a lista longa não repete a mesma frase. */
export function porMotivo(itens: readonly { aluno: string; motivo: string }[]): { motivo: string; alunos: string[] }[] {
  const grupos = new Map<string, string[]>();
  for (const { aluno, motivo } of itens) grupos.set(motivo, [...(grupos.get(motivo) ?? []), aluno]);
  return [...grupos].map(([motivo, alunos]) => ({ motivo, alunos }));
}

export const avisosNoTexto = (n: number): string => (n === 1 ? '1 aviso' : `${n} avisos`);
export const textoDosEnviados = (n: number): string => (n === 0 ? 'Nenhum aviso foi enviado.' : `${avisosNoTexto(n)} ${n === 1 ? 'enviado' : 'enviados'}.`);
