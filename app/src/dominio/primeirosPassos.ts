import type { FatoDosPrimeirosPassos, MarcaDosPrimeirosPassos, PrimeirosPassosDaApi } from '../api/tipos';
import { temFuncionalidade } from './funcionalidadesDoPlano';
import { podeAcessarTela } from './permissoes';
import { caminhoDoHref } from './telas';

/**
 * Primeiros passos do Início do treinador (22/12, `docs/planos/primeiros-passos-22-12.md`). TODOS os passos moram aqui, em
 * `PASSOS`: título, frase, ícone (pelo nome; quem desenha traduz), destino, permissão e o fato que diz que já foi feito.
 * Regras puras: o feito vem de `GET /primeiros-passos` (dado real da consultoria, ou o "já conferi" de alguém da equipe onde
 * não há dado) e o dispensado é da pessoa. O teste falha se um destino apontar para rota que não existe.
 */

/* ============================== passos ============================== */

export type IdDoPasso =
  | 'marca' | 'alunos' | 'plano' | 'acompanhamento' | 'ver' | 'acesso'
  | 'receber' | 'contratos' | 'lembretes' | 'agenda' | 'equipe' | 'modelos' | 'alimentos' | 'comunidade' | 'link';
export type IconeDoPasso = IdDoPasso;

/** Uma ação do passo. O passo está feito quando os fatos de todas as ações que a pessoa pode fazer aconteceram. */
export interface AcaoDoPasso {
  fato: FatoDosPrimeirosPassos;
  rotulo: string;
  /** Rota com a ação já aberta. `{aluno}` e `{plano}` são trocados pelo que a API devolve; sem nenhum, a ação espera. */
  destino: string;
  /** Basta um dos conjuntos; dentro dele, todas. A tela do destino também precisa abrir para a pessoa (`podeAcessarTela`). */
  permissoes: readonly (readonly string[])[];
  /** Sem dado que diga que foi feito: abrir já conta como conferido, para a consultoria toda. */
  marca?: MarcaDosPrimeirosPassos;
  recurso?: 'pagamentos' | 'contratos' | 'EQUIPE';
}

export interface Passo {
  id: IdDoPasso;
  grupo: 'comecar' | 'aproveite';
  titulo: string;
  frase: string;
  icone: IconeDoPasso;
  acoes: readonly AcaoDoPasso[];
}

export const PASSOS: readonly Passo[] = [
  {
    id: 'marca', grupo: 'comecar', icone: 'marca', titulo: 'Deixar com a sua cara',
    frase: 'O aluno abre o app e vê o nome, a logo e a cor da sua consultoria.',
    acoes: [{ fato: 'MARCA', rotulo: 'Personalizar', destino: '/treinador/marca', permissoes: [['MARCA_ALTERAR']] }],
  },
  {
    id: 'alunos', grupo: 'comecar', icone: 'alunos', titulo: 'Trazer seus alunos',
    frase: 'Importe alunos e planos de PDF, Word ou planilha, ou cadastre um só com o nome.',
    acoes: [
      { fato: 'ALUNO', rotulo: 'Importar', destino: '/treinador/importacao/assistida', permissoes: [['ALUNO_ALTERAR']] },
      { fato: 'ALUNO', rotulo: 'Cadastrar o primeiro', destino: '/treinador/alunos/novo', permissoes: [['ALUNO_ALTERAR']] },
    ],
  },
  {
    id: 'plano', grupo: 'comecar', icone: 'plano', titulo: 'Montar e publicar o primeiro plano',
    frase: 'Comece do zero, de um modelo ou de um arquivo, em Trazer pronto. Publicado, aparece no app do aluno.',
    acoes: [{
      fato: 'PLANO', rotulo: 'Montar plano', destino: '/treinador/alunos/{aluno}?aba=planos',
      permissoes: [['TREINO_ALTERAR', 'TREINO_PUBLICAR'], ['DIETA_ALTERAR', 'DIETA_PUBLICAR']],
    }],
  },
  {
    id: 'acompanhamento', grupo: 'comecar', icone: 'acompanhamento', titulo: 'Definir o acompanhamento',
    frase: 'Escolha o que perguntar na anamnese e de quanto em quanto tempo o aluno manda a atualização.',
    acoes: [
      { fato: 'ANAMNESE', rotulo: 'Criar anamnese', destino: '/treinador/planejamento?aba=anamnese&novo=1', permissoes: [['QUESTIONARIO_ALTERAR']] },
      // Toda consultoria nasce com uma atualização no fim do período: manter essa também é definir, então abrir conta.
      { fato: 'FREQUENCIA', marca: 'FREQUENCIA', rotulo: 'Definir a frequência', destino: '/treinador/configuracoes/padroes-do-acompanhamento', permissoes: [['MARCA_ALTERAR']] },
    ],
  },
  {
    id: 'ver', grupo: 'comecar', icone: 'ver', titulo: 'Conferir em "Ver como o aluno"',
    frase: 'Veja o plano publicado do jeito que ele aparece no app do aluno.',
    acoes: [{ fato: 'VER_COMO_ALUNO', marca: 'VER_COMO_ALUNO', rotulo: 'Ver como o aluno', destino: '{plano}?ver=aluno', permissoes: [['TREINO_LER'], ['DIETA_LER']] }],
  },
  {
    id: 'acesso', grupo: 'comecar', icone: 'acesso', titulo: 'Mandar o acesso para o aluno',
    frase: 'Com o acesso, ele abre o treino e a dieta no próprio celular e registra o que fez.',
    // Mandar o acesso pelo WhatsApp não deixa rastro: abrir conta; o convite gerado ou o aluno que já entrou também.
    acoes: [{ fato: 'ACESSO', marca: 'ACESSO', rotulo: 'Mandar acesso', destino: '/treinador/alunos/{aluno}?aba=ficha&secao=acesso', permissoes: [['ALUNO_CONVITE']] }],
  },
  {
    id: 'receber', grupo: 'aproveite', icone: 'receber', titulo: 'Receber pelo app e planos comerciais',
    frase: 'Pix e cartão, com a mensalidade de cada mês criada sozinha.',
    acoes: [
      { fato: 'RECEBER', recurso: 'pagamentos', rotulo: 'Ligar recebimento', destino: '/treinador/financeiro?aba=recebimento', permissoes: [['FINANCEIRO_ALTERAR']] },
      { fato: 'PLANO_COMERCIAL', recurso: 'pagamentos', rotulo: 'Criar plano comercial', destino: '/treinador/financeiro?aba=planos', permissoes: [['FINANCEIRO_ALTERAR']] },
    ],
  },
  {
    id: 'contratos', grupo: 'aproveite', icone: 'contratos', titulo: 'Contratos',
    frase: 'O aluno lê e assina pelo app, com a data e a hora guardadas.',
    acoes: [{ fato: 'CONTRATO', recurso: 'contratos', rotulo: 'Criar contrato', destino: '/treinador/contratos', permissoes: [['CONTRATO_ALTERAR']] }],
  },
  {
    id: 'lembretes', grupo: 'aproveite', icone: 'lembretes', titulo: 'Lembretes e notificações',
    frase: 'O app avisa sozinho quem tem cobrança a vencer e quem parou de treinar.',
    acoes: [
      { fato: 'LEMBRETES', recurso: 'pagamentos', rotulo: 'Lembrar cobranças', destino: '/treinador/financeiro?aba=lembretes', permissoes: [['FINANCEIRO_ALTERAR']] },
      { fato: 'REENGAJAMENTO', rotulo: 'Avisar quem sumiu', destino: '/treinador/configuracoes/reengajamento', permissoes: [['MARCA_ALTERAR']] },
    ],
  },
  {
    id: 'agenda', grupo: 'aproveite', icone: 'agenda', titulo: 'Agenda',
    frase: 'Compromissos com os alunos e prazos das atualizações no mesmo calendário.',
    acoes: [{ fato: 'AGENDA', rotulo: 'Marcar compromisso', destino: '/treinador/agenda?novo=1', permissoes: [['AGENDA_ALTERAR']] }],
  },
  {
    id: 'equipe', grupo: 'aproveite', icone: 'equipe', titulo: 'Equipe',
    frase: 'Cada pessoa entra com a própria conta e só vê o que você liberar.',
    acoes: [{ fato: 'EQUIPE', recurso: 'EQUIPE', rotulo: 'Convidar pessoa', destino: '/treinador/equipe?aba=membros', permissoes: [['USUARIO_ALTERAR']] }],
  },
  {
    id: 'modelos', grupo: 'aproveite', icone: 'modelos', titulo: 'Metodologia e modelos de treino',
    frase: 'Já vêm prontos. Ajuste ao seu jeito e monte cada plano em menos tempo.',
    acoes: [{ fato: 'METODOLOGIA', marca: 'METODOLOGIA', rotulo: 'Conferir modelos', destino: '/treinador/planejamento?aba=treino', permissoes: [['MODELO_ALTERAR']] }],
  },
  {
    id: 'alimentos', grupo: 'aproveite', icone: 'alimentos', titulo: 'Biblioteca de alimentos e substitutos',
    frase: 'A tabela TACO já vem pronta. Cadastre os seus e use na dieta, também como substitutos.',
    acoes: [{ fato: 'ALIMENTOS', marca: 'ALIMENTOS', rotulo: 'Abrir alimentos', destino: '/treinador/biblioteca?aba=alimentos', permissoes: [['BIBLIOTECA_ALTERAR']] }],
  },
  {
    id: 'comunidade', grupo: 'aproveite', icone: 'comunidade', titulo: 'Comunidade',
    frase: 'Avisos no mural e vídeos para todos os alunos de uma vez.',
    acoes: [{ fato: 'COMUNIDADE', rotulo: 'Publicar no mural', destino: '/treinador/comunidade?aba=mural', permissoes: [['COMUNIDADE_MODERAR']] }],
  },
  {
    id: 'link', grupo: 'aproveite', icone: 'link', titulo: 'Link de inscrição',
    frase: 'Quem se inscreve pelo link cai em Interessados, para você aceitar como aluno.',
    acoes: [{ fato: 'LINK', rotulo: 'Ligar o link', destino: '/treinador/interessados', permissoes: [['INSCRICAO_ALTERAR']] }],
  },
];

/* ============================== quem vê ============================== */

/** O que a sessão diz da pessoa e da consultoria (`contextoDosPassos` monta). */
export interface ContextoDosPassos {
  pode: (codigo: string) => boolean;
  administrador: boolean;
  soAlunosProprios: boolean;
  pagamentosHabilitados: boolean;
  contratosHabilitados: boolean;
  funcionalidades: readonly string[] | undefined;
}

/** O endereço com um aluno e um plano; `null` enquanto falta o que ele precisa. */
function resolver(destino: string, alunoId: string | null, plano: PrimeirosPassosDaApi['plano']): string | null {
  if (destino.includes('{aluno}')) return alunoId ? destino.replace('{aluno}', alunoId) : null;
  if (destino.includes('{plano}')) return plano ? destino.replace('{plano}', `${BASE_DO_PLANO[plano.tipo]}/${plano.id}`) : null;
  return destino;
}
const BASE_DO_PLANO = { treino: '/treinador/treinos', dieta: '/treinador/dietas', mobilidade: '/treinador/mobilidades' } as const;

function permitida(a: AcaoDoPasso, c: ContextoDosPassos): boolean {
  if (a.recurso === 'pagamentos' && !c.pagamentosHabilitados) return false;
  if (a.recurso === 'contratos' && !c.contratosHabilitados) return false;
  if (a.recurso === 'EQUIPE' && !temFuncionalidade(c.funcionalidades, 'EQUIPE')) return false;
  if (!a.permissoes.some((conjunto) => conjunto.every(c.pode))) return false;
  const exemplo = resolver(a.destino, 'x', { tipo: c.pode('TREINO_LER') ? 'treino' : 'dieta', id: 'x' })!;
  return podeAcessarTela(caminhoDoHref(exemplo), c.pode, c.pagamentosHabilitados, c.administrador, false, c.soAlunosProprios);
}

/** O perfil tem algum passo de "Para começar"? Sem nenhum, o bloco nunca aparece e a Ajuda não oferece trazê-lo de volta. */
export const temPrimeirosPassos = (c: ContextoDosPassos): boolean =>
  PASSOS.some((p) => p.grupo === 'comecar' && p.acoes.some((a) => permitida(a, c)));

/** Por que o passo ainda não tem para onde levar. */
function motivoDoBloqueio(destino: string, fatos: ReadonlySet<string>): string {
  if (destino.includes('{aluno}')) return fatos.has('ALUNO') ? 'Precisa de um aluno ativo.' : 'Cadastre um aluno primeiro.';
  return fatos.has('PLANO') ? 'Precisa de um plano publicado de um aluno ativo.' : 'Publique um plano primeiro.';
}

/* ============================== teste grátis ============================== */

/**
 * Os passos do cartão do teste (PR 2 de `docs/planos/teste-gratis-avisos-e-fim.md`). No teste eles são o guia do Início (o
 * bloco de cima não aparece junto) e não dá para dispensar. Ficam fora de `PASSOS`: não mudam a contagem do guia nem a Ajuda.
 */
export const PASSOS_DO_TESTE: readonly { titulo: string; acao: AcaoDoPasso }[] = [
  { titulo: 'Cadastrar o primeiro aluno', acao: { fato: 'ALUNO', rotulo: 'Cadastrar', destino: '/treinador/alunos/novo', permissoes: [['ALUNO_ALTERAR']] } },
  { titulo: 'Montar um treino', acao: { fato: 'TREINO', rotulo: 'Montar', destino: '/treinador/alunos/{aluno}?aba=planos', permissoes: [['TREINO_ALTERAR']] } },
  { titulo: 'Montar uma dieta', acao: { fato: 'DIETA', rotulo: 'Montar', destino: '/treinador/alunos/{aluno}?aba=planos', permissoes: [['DIETA_ALTERAR']] } },
  {
    titulo: 'Chamar o aluno para o app',
    acao: { fato: 'ACESSO', marca: 'ACESSO', rotulo: 'Chamar', destino: '/treinador/alunos/{aluno}?aba=ficha&secao=acesso', permissoes: [['ALUNO_CONVITE']] },
  },
];

export interface PassoDoTeste {
  titulo: string;
  feito: boolean;
  /** Nulo quando feito ou quando ainda não dá (`bloqueio` diz por quê). */
  destino: string | null;
  bloqueio: string | null;
  marca?: MarcaDosPrimeirosPassos;
}

/** Só os que o perfil pode fazer; cada um marca pelo que já existe. */
export function montarPassosDoTeste(c: ContextoDosPassos, api: PrimeirosPassosDaApi): PassoDoTeste[] {
  const fatos = new Set<string>(api.feitos);
  return PASSOS_DO_TESTE.filter((p) => permitida(p.acao, c)).map(({ titulo, acao }) => {
    const feito = fatos.has(acao.fato);
    const destino = feito ? null : resolver(acao.destino, api.alunoId, api.plano);
    return { titulo, feito, destino, bloqueio: feito || destino ? null : motivoDoBloqueio(acao.destino, fatos), marca: acao.marca };
  });
}

/* ============================== montagem ============================== */

export interface BotaoDoPasso { rotulo: string; destino: string; marca?: MarcaDosPrimeirosPassos }

export interface PassoMontado {
  id: IdDoPasso;
  /** A ordem do que falta em "Para começar" (1, 2, 3...); `null` nos feitos e nos opcionais. */
  numero: number | null;
  titulo: string;
  frase: string;
  icone: IconeDoPasso;
  feito: boolean;
  /** Por que ainda não dá para fazer ("Cadastre um aluno primeiro."); sem botão enquanto houver. */
  bloqueio: string | null;
  /** As ações do que falta agora: mais de uma quando há mais de um jeito de fazer a mesma coisa. */
  botoes: readonly BotaoDoPasso[];
}

export interface PrimeirosPassos {
  comecar: { faltam: readonly PassoMontado[]; feitos: readonly PassoMontado[] };
  aproveite: { faltam: readonly PassoMontado[]; feitos: readonly PassoMontado[] };
  /** O primeiro que falta e já dá para fazer: aberto e com o botão principal do Início. */
  proximo: IdDoPasso | null;
  feitos: number;
  total: number;
  /** "4 de 6": só "Para começar" conta. */
  progresso: string;
  concluido: boolean;
}

/** `conferidos`: o "Já conferi" de antes de 22/12, que ficava só no aparelho; continua valendo para quem já tinha conferido. */
export function montarPrimeirosPassos(c: ContextoDosPassos, api: PrimeirosPassosDaApi, conferidos: readonly string[] = []): PrimeirosPassos {
  const fatos = new Set<string>(api.feitos);
  if (conferidos.length) fatos.add('METODOLOGIA');
  const montar = (grupo: Passo['grupo']) => {
    const faltam: PassoMontado[] = [];
    const feitos: PassoMontado[] = [];
    for (const p of PASSOS) {
      const acoes = p.grupo === grupo ? p.acoes.filter((a) => permitida(a, c)) : [];
      if (!acoes.length) continue;
      const falta = acoes.find((a) => !fatos.has(a.fato));
      const base = { id: p.id, titulo: p.titulo, frase: p.frase, icone: p.icone };
      if (!falta) {
        feitos.push({ ...base, numero: null, feito: true, bloqueio: null, botoes: [] });
        continue;
      }
      const botoes = acoes.filter((a) => a.fato === falta.fato).flatMap((a) => {
        const destino = resolver(a.destino, api.alunoId, api.plano);
        return destino ? [{ rotulo: a.rotulo, destino, ...(a.marca ? { marca: a.marca } : {}) }] : [];
      });
      faltam.push({
        ...base, numero: grupo === 'comecar' ? faltam.length + 1 : null, feito: false,
        bloqueio: botoes.length ? null : motivoDoBloqueio(falta.destino, fatos), botoes,
      });
    }
    return { faltam, feitos };
  };
  const comecar = montar('comecar');
  const feitos = comecar.feitos.length;
  const total = feitos + comecar.faltam.length;
  return {
    comecar, aproveite: montar('aproveite'),
    proximo: comecar.faltam.find((p) => !p.bloqueio)?.id ?? null,
    feitos, total, progresso: `${feitos} de ${total}`, concluido: total > 0 && feitos === total,
  };
}

/** "1 feito", "4 feitos". */
export const resumoDosFeitos = (n: number): string => `${n} ${n === 1 ? 'feito' : 'feitos'}`;

/* ============================== guardado no aparelho ============================== */

/** Chave por usuário; sobrevive a sair da conta (`SOBREVIVEM_AO_SAIR`), como o `passeioVisto`. */
export const chavePrimeirosPassos = (usuarioId: string) => `treinos:${usuarioId}:primeirosPassos`;

export interface EstadoGuardado {
  /** "Já conferi" de antes de 22/12 (metodologia e modelos). Só leitura: hoje a marca vai para a API. */
  conferidos: readonly string[];
  /**
   * Fora do Início para esta pessoa: dispensou ou terminou. A API também guarda (vale nos outros aparelhos); o do aparelho cobre a
   * falha de rede e quem já tinha dispensado antes de a API guardar.
   */
  dispensado: boolean;
  /** Trazido de volta pela Ajuda: terminado, fica no Início até a pessoa tirar, em vez de sair na visita seguinte. */
  reaberto: boolean;
}

export const ESTADO_INICIAL: EstadoGuardado = { conferidos: [], dispensado: false, reaberto: false };

/**
 * Leitura tolerante: o que não é JSON, ou não é objeto, vira o estado inicial; campo de tipo errado volta ao padrão; booleano só
 * vale `true` de verdade. Nunca lança. `fechado` é o X do "Concluídos" antigo: quem fechou não vê o bloco voltar.
 */
export function lerEstado(bruto: string | null | undefined): EstadoGuardado {
  if (!bruto) return ESTADO_INICIAL;
  let valor: unknown;
  try {
    valor = JSON.parse(bruto);
  } catch {
    return ESTADO_INICIAL;
  }
  if (typeof valor !== 'object' || valor === null || Array.isArray(valor)) return ESTADO_INICIAL;
  const o = valor as Record<string, unknown>;
  return {
    conferidos: Array.isArray(o.conferidos) ? o.conferidos.filter((id) => id === 'metodologia' || id === 'modelos') : [],
    dispensado: o.dispensado === true || o.fechado === true,
    reaberto: o.reaberto === true,
  };
}

export const serializarEstado = ({ conferidos, dispensado, reaberto }: EstadoGuardado): string =>
  JSON.stringify({ conferidos, dispensado, reaberto });

/** Leitura do aparelho: ainda lendo, falhou, ou o texto guardado (nulo = nunca gravado). */
export type LeituraDoEstado = 'lendo' | 'falhou' | { valor: string | null };

/** `null` = ainda lendo: a tela não mostra nem o bloco nem o Próximo passo (sem piscar). Falha na leitura = estado inicial. */
export function estadoDaLeitura(leitura: LeituraDoEstado): EstadoGuardado | null {
  if (leitura === 'lendo') return null;
  if (leitura === 'falhou') return ESTADO_INICIAL;
  return lerEstado(leitura.valor);
}

export const dispensar = (e: EstadoGuardado): EstadoGuardado => ({ ...e, dispensado: true, reaberto: false });
/** Ajuda: "Mostrar no Início de novo". */
export const mostrarDeNovo = (e: EstadoGuardado): EstadoGuardado => ({ ...e, dispensado: false, reaberto: true });

/* ============================== textos ============================== */

export const TITULO_DO_BLOCO = 'Primeiros passos';
export const TITULO_CONCLUIDO = 'Tudo pronto para atender';
export const FRASE_CONCLUIDO = 'O essencial está feito. O que vem abaixo é opcional e continua na Ajuda, em Primeiros passos.';
export const FRASE_CONCLUIDO_SEM_OPCIONAIS = 'O essencial está feito. Dá para rever na Ajuda, em Primeiros passos.';

/** Texto do `PainelConfirmacao` do "Dispensar". Terminado, tirar do Início não pede confirmação. */
export const CONFIRMACAO_DE_DISPENSAR = {
  titulo: 'Dispensar os primeiros passos?',
  texto: 'Eles saem só do seu Início e o Próximo passo volta. Continuam na Ajuda, em Primeiros passos, e dá para trazer de volta de lá.',
  confirmar: 'Dispensar',
  cancelar: 'Continuar com eles',
} as const;

export const AVISO_DISPENSADO = 'Primeiros passos dispensados. Eles continuam na Ajuda.';
export const AVISO_DE_VOLTA = 'Os primeiros passos voltaram ao Início.';
