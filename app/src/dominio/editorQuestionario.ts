import type {
  CondicaoPergunta, ConteudoQuestionario, CriarQuestionarioRequest, DestinoNoPerfil, FinalidadeQuestionario, FonteDeItens, ItensDisponiveis, ModeloDeFabrica, MotivoDeItens,
  OpcaoPergunta, PerguntaAtualizacao, SecaoAtualizacao, TipoPergunta,
} from '../api/tipos';
import { mover, remover, substituir } from './editorTreino';
import { controlaCondicao, type DestinoOferecido, LIMITES_QUESTIONARIO as L, temEfeitoNoCadastro, temOpcoes, TIPO_DO_DESTINO, TIPOS_FORA_DA_INSCRICAO, type ProblemaDoQuestionario } from './questionario';
import { moverPara } from './reordenar';
import { novoUid } from './uid';

/**
 * Operações puras do editor de questionários. As regras de publicação ficam em `questionario.ts` (espelho do
 * `ValidadorQuestionario`); aqui só se monta o conteúdo e se impede, na tela, o que a publicação recusaria.
 */

export const ROTULO_DO_TIPO: Record<TipoPergunta, string> = {
  DATA_AUTOMATICA: 'Data da atualização',
  PESO: 'Peso',
  NOTA: 'Nota',
  NOTAS_POR_DIA: 'Notas por dia',
  TEXTO: 'Texto curto',
  TEXTO_LONGO: 'Texto longo',
  ESCOLHA_UNICA: 'Escolha única',
  MULTIPLA_ESCOLHA: 'Múltipla escolha',
  NUMERO: 'Número',
  SIM_NAO: 'Sim ou não',
  FOTOS: 'Fotos',
  DATA: 'Data',
  TELEFONE: 'Telefone',
  EMAIL: 'E-mail',
  GRADE: 'Grade (linhas e colunas)',
  ENDERECO: 'Endereço',
  ACEITE: 'Aceite de regras',
  INFORMATIVO: 'Texto ou imagem (sem resposta)',
  ITENS_DO_PLANO: 'Itens do plano do aluno',
  CUIDADOS_DE_SAUDE: 'Cuidados de saúde',
};

/** Tipos do menu "Adicionar pergunta". PESO e DATA_AUTOMATICA são únicos; FOTOS vai até `perguntasFotos` por questionário. */
export const TIPOS_PARA_ADICIONAR: readonly { tipo: TipoPergunta; descricao: string; soAtualizacao?: boolean; soAnamnese?: boolean }[] = [
  { tipo: 'NOTA', descricao: 'O aluno escolhe uma nota numa escala (de 0 ou 1 até 2 a 10), com texto opcional nas pontas.' },
  { tipo: 'SIM_NAO', descricao: 'Resposta Sim ou Não.' },
  { tipo: 'ESCOLHA_UNICA', descricao: 'Uma opção entre as que você definir.' },
  { tipo: 'MULTIPLA_ESCOLHA', descricao: 'Uma ou mais opções entre as que você definir.' },
  { tipo: 'NUMERO', descricao: 'Um número, com unidade, faixa e casas decimais opcionais.' },
  { tipo: 'TEXTO', descricao: 'Resposta curta em texto.' },
  { tipo: 'TEXTO_LONGO', descricao: 'Resposta longa em texto.' },
  { tipo: 'DATA', descricao: 'Uma data (nascimento, última pesagem...). Pode aceitar só hoje ou antes.' },
  { tipo: 'TELEFONE', descricao: 'Telefone com DDD.' },
  { tipo: 'EMAIL', descricao: 'Endereço de e-mail.' },
  { tipo: 'GRADE', descricao: 'Linhas e colunas que você define; o aluno marca uma coluna em cada linha (ex.: frequência de cada item).' },
  { tipo: 'CUIDADOS_DE_SAUDE', descricao: 'O aluno informa alergias, lesões, dores, condições, cirurgias e medicamentos. Cada item vira um cuidado para a equipe confirmar. Só uma por questionário.', soAnamnese: true },
  { tipo: 'ENDERECO', descricao: 'CEP, rua, número, complemento, bairro, cidade e UF, todos opcionais. Pode alimentar o endereço do cadastro.', soAnamnese: true },
  { tipo: 'ACEITE', descricao: 'Um texto (regras da consultoria) e a frase que o aluno marca para aceitar.' },
  { tipo: 'INFORMATIVO', descricao: 'Só texto e/ou imagem para o aluno ler, sem resposta (orientação, referência).' },
  { tipo: 'NOTAS_POR_DIA', descricao: 'Uma nota para cada dia da semana de treino.' },
  { tipo: 'PESO', descricao: 'O peso informado. Na atualização, vai para o registro de peso do aluno. Só uma por questionário.' },
  { tipo: 'DATA_AUTOMATICA', descricao: 'Mostra a data da atualização. Só uma por questionário.', soAtualizacao: true },
  { tipo: 'FOTOS', descricao: 'O aluno anexa de 1 a 6 fotos (você escolhe quantas). Só aparece para o aluno quando o envio de fotos está ligado no servidor.' },
  { tipo: 'ITENS_DO_PLANO', descricao: 'O aluno escolhe, numa lista do plano dele (alimentos da dieta, exercícios do treino ou dias treinados), com um motivo opcional ou obrigatório.', soAtualizacao: true },
];

/**
 * Os tipos que valem para a finalidade (a anamnese não tem data da atualização nem itens do plano; o endereço só existe
 * na anamnese; a inscrição fica sem os de `TIPOS_FORA_DA_INSCRICAO`, D5).
 */
export const tiposParaAdicionar = (finalidade: FinalidadeQuestionario) =>
  TIPOS_PARA_ADICIONAR.filter((t) => (finalidade === 'ATUALIZACAO' || !t.soAtualizacao) && (finalidade === 'ANAMNESE' || !t.soAnamnese)
    && (finalidade !== 'INSCRICAO' || !TIPOS_FORA_DA_INSCRICAO.includes(t.tipo)));

/** A página pública de inscrição não mostra imagem (D6); atualização e anamnese aceitam na pergunta e na opção. */
export const aceitaImagem = (finalidade: FinalidadeQuestionario) => finalidade !== 'INSCRICAO';

/** Exemplo de uma linha de cada tipo, na galeria "Adicionar pergunta" (a descrição longa fica para o leitor de tela). */
export const EXEMPLO_DO_TIPO: Record<TipoPergunta, string> = {
  TEXTO: 'Como prefere ser chamado?',
  TEXTO_LONGO: 'Conte como foi a semana.',
  SIM_NAO: 'Sentiu dores? Sim ou Não',
  ESCOLHA_UNICA: 'Manhã, tarde ou noite',
  MULTIPLA_ESCOLHA: 'Marque os dias de descanso',
  GRADE: 'Frequência de cada item',
  NOTA: 'Sono de 0 a 10',
  NOTAS_POR_DIA: 'Uma nota por dia de treino',
  NUMERO: 'Passos por dia',
  PESO: 'Peso em kg',
  DATA: 'Data de nascimento',
  DATA_AUTOMATICA: 'Mostra a data do envio',
  TELEFONE: '(45) 99999-8888',
  EMAIL: 'nome@exemplo.com',
  ENDERECO: 'CEP, rua, cidade e UF',
  FOTOS: 'Frente, lado e costas',
  ITENS_DO_PLANO: 'Quais alimentos quer trocar?',
  CUIDADOS_DE_SAUDE: 'Alergia, lesão, condição...',
  INFORMATIVO: 'Orientação sem resposta',
  ACEITE: 'Li e concordo com as regras',
};

/**
 * Grupos da galeria "Adicionar pergunta" (bloco G de `atualizacao-pasta-e-questionarios.md`). Todo tipo do menu está em
 * exatamente um grupo; tipo novo sem grupo cai no último (`gruposParaAdicionar`).
 */
const GRUPOS_DE_TIPOS: readonly { rotulo: string; tipos: readonly TipoPergunta[] }[] = [
  { rotulo: 'Escrever', tipos: ['TEXTO', 'TEXTO_LONGO'] },
  { rotulo: 'Escolher', tipos: ['SIM_NAO', 'ESCOLHA_UNICA', 'MULTIPLA_ESCOLHA', 'GRADE'] },
  { rotulo: 'Números e notas', tipos: ['NOTA', 'NOTAS_POR_DIA', 'NUMERO', 'PESO'] },
  { rotulo: 'Datas e contato', tipos: ['DATA', 'DATA_AUTOMATICA', 'TELEFONE', 'EMAIL', 'ENDERECO'] },
  { rotulo: 'Saúde', tipos: ['CUIDADOS_DE_SAUDE'] },
  { rotulo: 'Fotos', tipos: ['FOTOS'] },
  { rotulo: 'Do plano do aluno', tipos: ['ITENS_DO_PLANO'] },
  { rotulo: 'Texto e aceite', tipos: ['INFORMATIVO', 'ACEITE'] },
];

/** Tipos da finalidade em grupos, na ordem dos grupos; grupo vazio some. */
export function gruposParaAdicionar(finalidade: FinalidadeQuestionario): { rotulo: string; itens: { tipo: TipoPergunta; descricao: string }[] }[] {
  const disponiveis = tiposParaAdicionar(finalidade);
  const agrupados = new Set(GRUPOS_DE_TIPOS.flatMap((g) => g.tipos));
  const ultimo = GRUPOS_DE_TIPOS[GRUPOS_DE_TIPOS.length - 1].rotulo;
  return GRUPOS_DE_TIPOS.map((g) => ({
    rotulo: g.rotulo,
    itens: [...g.tipos.flatMap((t) => disponiveis.filter((d) => d.tipo === t)),
      ...(g.rotulo === ultimo ? disponiveis.filter((d) => !agrupados.has(d.tipo)) : [])].map(({ tipo, descricao }) => ({ tipo, descricao })),
  })).filter((g) => g.itens.length > 0);
}

// ---- ITENS_DO_PLANO no editor ----

/** De onde vêm os itens, com o que o aluno vê (o servidor monta a mesma lista; `dominio/itensDoPlano` no aparelho). */
export const FONTES_NO_EDITOR: readonly { valor: FonteDeItens; rotulo: string; ajuda: string }[] = [
  { valor: 'ALIMENTOS_DA_DIETA', rotulo: 'Alimentos da dieta', ajuda: 'Os alimentos da dieta liberada na pasta da atualização, um por nome.' },
  { valor: 'EXERCICIOS_DO_TREINO', rotulo: 'Exercícios do treino', ajuda: 'Os exercícios do treino liberado na pasta da atualização.' },
  { valor: 'DIAS_TREINADOS', rotulo: 'Dias treinados', ajuda: 'Os dias com treino registrado no período da pasta. Sem nenhum registro, o aluno vê os dias da semana.' },
];
export const MOTIVOS_NO_EDITOR: readonly { valor: MotivoDeItens; rotulo: string }[] = [
  { valor: 'NENHUM', rotulo: 'Sem motivo' }, { valor: 'OPCIONAL', rotulo: 'Opcional' }, { valor: 'OBRIGATORIO', rotulo: 'Obrigatório' },
];

/** "Itens do plano · Exercícios do treino" no cartão fechado. */
export const resumoDosItens = (p: Pick<PerguntaAtualizacao, 'fonte'>) =>
  `Itens do plano · ${FONTES_NO_EDITOR.find((f) => f.valor === p.fonte)?.rotulo ?? 'sem fonte'}`;

/** Trocar o motivo: "Sem motivo" apaga também a pergunta do motivo, para o rascunho não guardar o que não vale. */
export const mudancaDoMotivo = (motivo: MotivoDeItens): Partial<PerguntaAtualizacao> =>
  motivo === 'NENHUM' ? { motivo: undefined, rotuloMotivo: undefined } : { motivo };

/**
 * Lista fictícia da Prévia do editor: o treinador não tem o plano de um aluno ali, então cada fonte mostra itens de
 * exemplo (os ids são do formato que o servidor aceita: uid do item ou data ISO).
 */
export const ITENS_DA_PREVIA: ItensDisponiveis = {
  ALIMENTOS_DA_DIETA: [{ id: 'previa-a1', nome: 'Frango grelhado' }, { id: 'previa-a2', nome: 'Batata-doce' }, { id: 'previa-a3', nome: 'Arroz integral' }],
  EXERCICIOS_DO_TREINO: [{ id: 'previa-e1', nome: 'Supino reto' }, { id: 'previa-e2', nome: 'Agachamento livre' }, { id: 'previa-e3', nome: 'Remada curvada' }],
  DIAS_TREINADOS: [{ id: '2026-11-17', nome: 'Seg 17/11 · Treino A' }, { id: '2026-11-19', nome: 'Qua 19/11 · Treino B' }, { id: '2026-11-21', nome: 'Sex 21/11 · Treino A' }],
};

const COM_DESTAQUE: readonly TipoPergunta[] = ['NOTA', 'NUMERO', 'SIM_NAO', 'ESCOLHA_UNICA'];
const COM_AJUDA_AUTOMATICA: readonly TipoPergunta[] = ['TEXTO', 'NUMERO'];
const SEM_OBRIGATORIA: readonly TipoPergunta[] = ['DATA_AUTOMATICA', 'INFORMATIVO', 'CUIDADOS_DE_SAUDE'];
const UNICOS: readonly TipoPergunta[] = ['PESO', 'DATA_AUTOMATICA', 'CUIDADOS_DE_SAUDE'];

export const aceitaDestaque = (tipo: TipoPergunta) => COM_DESTAQUE.includes(tipo);
export const aceitaAjudaAutomatica = (tipo: TipoPergunta, finalidade: FinalidadeQuestionario = 'ATUALIZACAO') =>
  finalidade === 'ATUALIZACAO' && COM_AJUDA_AUTOMATICA.includes(tipo);
export const aceitaObrigatoria = (tipo: TipoPergunta) => !SEM_OBRIGATORIA.includes(tipo);

export const novaOpcao = (rotulo = ''): OpcaoPergunta => ({ id: novoUid(), rotulo });
export const novaSecao = (titulo = 'Nova seção'): SecaoAtualizacao => ({ uid: novoUid(), titulo, perguntas: [] });

export function novaPergunta(tipo: TipoPergunta): PerguntaAtualizacao {
  const base: PerguntaAtualizacao = { id: novoUid(), tipo, rotulo: '', obrigatoria: false };
  if (temOpcoes(tipo)) return { ...base, opcoes: [novaOpcao(), novaOpcao()] };
  if (tipo === 'NUMERO') return { ...base, casas: 0 };
  if (tipo === 'NOTAS_POR_DIA') return { ...base, dias: [1, 2, 3, 4, 5, 6, 7] };
  if (tipo === 'GRADE') return { ...base, linhas: [novaOpcao()], colunas: [novaOpcao(), novaOpcao()] };
  if (tipo === 'ACEITE') return { ...base, obrigatoria: true, texto: '', declaracao: 'Li e concordo com as regras acima.' };
  if (tipo === 'INFORMATIVO') return { ...base, texto: '' };
  if (tipo === 'ITENS_DO_PLANO') return { ...base, fonte: 'ALIMENTOS_DA_DIETA' };
  return base;
}

/** Cópia com identificador novo na pergunta e em cada opção, para não colidir com a original. Sem destino no cadastro (é um por campo). */
export function duplicarPergunta(p: PerguntaAtualizacao): PerguntaAtualizacao {
  return {
    ...p, id: novoUid(), destino: undefined, destinoData: undefined, opcoes: p.opcoes?.map((o) => ({ ...o, id: novoUid() })), dias: p.dias ? [...p.dias] : undefined,
    linhas: p.linhas?.map((o) => ({ ...o, id: novoUid() })), colunas: p.colunas?.map((o) => ({ ...o, id: novoUid() })),
  };
}

/** Completa o que o rascunho incompleto pode trazer: formato 2, listas, uid de seção e `obrigatoria` booleano. */
export function normalizarQuestionario(c: Partial<ConteudoQuestionario> | null | undefined): ConteudoQuestionario {
  return {
    formato: 2,
    instrucoes: [...(c?.instrucoes ?? [])],
    secoes: (c?.secoes ?? []).map((s) => ({
      uid: s.uid ?? novoUid(),
      titulo: s.titulo ?? '',
      ...(s.descricao != null ? { descricao: s.descricao } : {}),
      perguntas: (s.perguntas ?? []).map((p) => ({ ...p, obrigatoria: p.obrigatoria === true })),
      ...(s.mostrarSe ? { mostrarSe: s.mostrarSe } : {}),
    })),
  };
}

/**
 * O que vai no PUT: tira o que não pertence ao tipo (opções fora de escolha, dias fora de NOTAS_POR_DIA…) e
 * textos opcionais vazios, para o JSON gravado nunca carregar lixo. Não mexe em ids.
 */
export function paraApi(c: ConteudoQuestionario, finalidade: FinalidadeQuestionario = 'ATUALIZACAO'): ConteudoQuestionario {
  const texto = (v: string | undefined) => (v != null && v.trim() !== '' ? v : undefined);
  const imagemPermitida = aceitaImagem(finalidade);
  const opcao = (o: OpcaoPergunta, comImagem: boolean, comSexo: boolean): OpcaoPergunta => ({
    id: o.id, rotulo: o.rotulo, imagemId: comImagem && imagemPermitida ? texto(o.imagemId) : undefined,
    valorNoCadastro: comSexo && (o.valorNoCadastro === 'MASCULINO' || o.valorNoCadastro === 'FEMININO' || o.valorNoCadastro === 'OUTRO') ? o.valorNoCadastro : undefined,
  });
  return {
    formato: 2,
    instrucoes: c.instrucoes,
    secoes: c.secoes.map((s) => ({
      uid: s.uid,
      titulo: s.titulo,
      descricao: texto(s.descricao),
      mostrarSe: s.mostrarSe,
      perguntas: s.perguntas.map((p): PerguntaAtualizacao => {
        const destacada = aceitaDestaque(p.tipo) && p.destaque === true;
        const numerico = p.tipo === 'NUMERO';
        const nota = p.tipo === 'NOTA';
        const itens = p.tipo === 'ITENS_DO_PLANO';
        const pedeMotivo = itens && (p.motivo === 'OPCIONAL' || p.motivo === 'OBRIGATORIO');
        const lugares = p.tipo === 'FOTOS' && p.lugares && p.lugares.length > 0 ? p.lugares : undefined;
        const destino = p.destino != null && temEfeitoNoCadastro(p.destino) && destinosPossiveis(p.tipo, finalidade).includes(p.destino) ? p.destino : undefined;
        return {
          id: p.id,
          tipo: p.tipo,
          rotulo: p.rotulo,
          obrigatoria: aceitaObrigatoria(p.tipo) && p.obrigatoria === true,
          ajuda: texto(p.ajuda),
          destaque: destacada ? true : undefined,
          rotuloCurto: destacada ? texto(p.rotuloCurto) : undefined,
          ajudaAutomatica: aceitaAjudaAutomatica(p.tipo, finalidade) ? p.ajudaAutomatica : undefined,
          dias: p.tipo === 'NOTAS_POR_DIA' ? p.dias : undefined,
          opcoes: temOpcoes(p.tipo) ? p.opcoes?.map((o) => opcao(o, true, destino === 'SEXO')) : undefined,
          unidade: numerico ? texto(p.unidade) : undefined,
          min: numerico || nota ? p.min : undefined,
          // Com lugares, o `max` acompanha: é um por lugar (a API só confere que os lugares cabem nele).
          max: p.tipo === 'FOTOS' ? (lugares?.length ?? p.max) : numerico || nota || itens ? p.max : undefined,
          fonte: itens ? p.fonte : undefined,
          // NENHUM é o mesmo que ausente: só o motivo pedido vai no JSON, com a pergunta dele (vazia = "Motivo" no app).
          motivo: pedeMotivo ? p.motivo : undefined,
          rotuloMotivo: pedeMotivo ? texto(p.rotuloMotivo) : undefined,
          casas: numerico ? p.casas : undefined,
          rotuloMin: nota ? texto(p.rotuloMin) : undefined,
          rotuloMax: nota ? texto(p.rotuloMax) : undefined,
          lugares,
          imagemId: imagemPermitida ? texto(p.imagemId) : undefined,
          somentePassado: p.tipo === 'DATA' && p.somentePassado === true ? true : undefined,
          linhas: p.tipo === 'GRADE' ? p.linhas?.map((o) => opcao(o, false, false)) : undefined,
          colunas: p.tipo === 'GRADE' ? p.colunas?.map((o) => opcao(o, false, false)) : undefined,
          texto: p.tipo === 'ACEITE' ? (p.texto ?? '') : p.tipo === 'INFORMATIVO' ? texto(p.texto) : undefined,
          declaracao: p.tipo === 'ACEITE' ? (p.declaracao ?? '') : undefined,
          mostrarSe: p.mostrarSe,
          destino,
          destinoData: p.tipo === 'PESO' && p.destino === 'PESO' && finalidade === 'ANAMNESE' ? texto(p.destinoData) : undefined,
        };
      }),
    })),
  };
}

export const totalDePerguntas = (c: ConteudoQuestionario) => c.secoes.reduce((n, s) => n + s.perguntas.length, 0);

/**
 * Editor vazio (nenhuma pergunta e no máximo a seção com que o questionário nasce): no lugar do formulário da seção, o
 * convite "Adicione a primeira pergunta" com a galeria. Com duas seções ou mais, quem montou a estrutura vê as seções.
 */
export const editorVazio = (c: ConteudoQuestionario) => totalDePerguntas(c) === 0 && c.secoes.length <= 1;

/** A primeira pergunta entra na seção que existe; sem nenhuma, cria a seção junto. */
export const adicionarPrimeiraPergunta = (c: ConteudoQuestionario, p: PerguntaAtualizacao): ConteudoQuestionario =>
  adicionarPergunta(c.secoes.length ? c : { ...c, secoes: [novaSecao('Perguntas')] }, 0, p);
const todas = (c: ConteudoQuestionario) => c.secoes.flatMap((s) => s.perguntas);

export interface Permissao { pode: boolean; motivo?: string }

/** O que a publicação recusaria, avisado antes: tipos únicos, teto das FOTOS e limites de quantidade. */
export function podeAdicionar(c: ConteudoQuestionario, secao: number, tipo: TipoPergunta): Permissao {
  if (UNICOS.includes(tipo) && todas(c).some((p) => p.tipo === tipo)) {
    return { pode: false, motivo: tipo === 'PESO' ? 'Já existe uma pergunta de peso.' : 'Já existe uma pergunta deste tipo.' };
  }
  if (tipo === 'FOTOS' && todas(c).filter((p) => p.tipo === 'FOTOS').length >= L.perguntasFotos) {
    return { pode: false, motivo: `O questionário já tem ${L.perguntasFotos} perguntas de fotos.` };
  }
  if ((c.secoes[secao]?.perguntas.length ?? 0) >= L.perguntasPorSecao) return { pode: false, motivo: `A seção já tem ${L.perguntasPorSecao} perguntas.` };
  if (totalDePerguntas(c) >= L.perguntasTotal) return { pode: false, motivo: `O questionário já tem ${L.perguntasTotal} perguntas.` };
  return { pode: true };
}

/** Duplicar cria uma cópia do mesmo tipo: tipo único (e FOTOS no teto) não duplica. */
export function podeDuplicar(c: ConteudoQuestionario, secao: number, indice: number): Permissao {
  const p = c.secoes[secao]?.perguntas[indice];
  if (!p) return { pode: false };
  return podeAdicionar(c, secao, p.tipo);
}

export function podeAdicionarSecao(c: ConteudoQuestionario): Permissao {
  return c.secoes.length >= L.secoes ? { pode: false, motivo: `O questionário já tem ${L.secoes} seções.` } : { pode: true };
}

export function podeDestacar(c: ConteudoQuestionario, id: string): Permissao {
  const p = todas(c).find((x) => x.id === id);
  if (!p || !aceitaDestaque(p.tipo)) return { pode: false, motivo: 'Este tipo não vai para o resumo.' };
  if (p.destaque === true) return { pode: true };
  const usados = todas(c).filter((x) => x.destaque === true && aceitaDestaque(x.tipo)).length;
  return usados >= L.destaquesMaximo ? { pode: false, motivo: `O resumo aceita até ${L.destaquesMaximo} perguntas.` } : { pode: true };
}

function comPerguntas(c: ConteudoQuestionario, secao: number, fn: (perguntas: PerguntaAtualizacao[]) => PerguntaAtualizacao[]): ConteudoQuestionario {
  return { ...c, secoes: c.secoes.map((s, i) => (i === secao ? { ...s, perguntas: fn(s.perguntas) } : s)) };
}

export const adicionarPergunta = (c: ConteudoQuestionario, secao: number, p: PerguntaAtualizacao) => comPerguntas(c, secao, (ps) => [...ps, p]);
export const alterarPergunta = (c: ConteudoQuestionario, secao: number, indice: number, parcial: Partial<PerguntaAtualizacao>) =>
  comPerguntas(c, secao, (ps) => substituir(ps, indice, { ...ps[indice], ...parcial }));
export const removerPergunta = (c: ConteudoQuestionario, secao: number, indice: number) => comPerguntas(c, secao, (ps) => remover(ps, indice));
export const moverPergunta = (c: ConteudoQuestionario, secao: number, indice: number, delta: -1 | 1) => comPerguntas(c, secao, (ps) => mover(ps, indice, delta));
export const duplicarPerguntaNaSecao = (c: ConteudoQuestionario, secao: number, indice: number) =>
  comPerguntas(c, secao, (ps) => [...ps.slice(0, indice + 1), duplicarPergunta(ps[indice]), ...ps.slice(indice + 1)]);

/** Leva a pergunta para o fim de outra seção. Seção de destino cheia ou igual à de origem não muda nada. */
export function moverParaSecao(c: ConteudoQuestionario, de: { secao: number; pergunta: number }, para: number): ConteudoQuestionario {
  const p = c.secoes[de.secao]?.perguntas[de.pergunta];
  if (!p || para === de.secao || !c.secoes[para] || c.secoes[para].perguntas.length >= L.perguntasPorSecao) return c;
  return { ...c, secoes: c.secoes.map((s, i) => i === de.secao ? { ...s, perguntas: remover(s.perguntas, de.pergunta) }
    : i === para ? { ...s, perguntas: [...s.perguntas, p] } : s) };
}

export const adicionarSecao = (c: ConteudoQuestionario) => ({ ...c, secoes: [...c.secoes, novaSecao()] });
export const alterarSecao = (c: ConteudoQuestionario, secao: number, titulo: string) =>
  ({ ...c, secoes: c.secoes.map((s, i) => (i === secao ? { ...s, titulo } : s)) });
/** Descrição da seção (texto embaixo do título); vazia sai no `paraApi`. */
export const alterarDescricaoDaSecao = (c: ConteudoQuestionario, secao: number, descricao: string) =>
  ({ ...c, secoes: c.secoes.map((s, i) => (i === secao ? { ...s, descricao } : s)) });
export const removerSecao = (c: ConteudoQuestionario, secao: number) => ({ ...c, secoes: remover(c.secoes, secao) });
export const moverSecao = (c: ConteudoQuestionario, secao: number, delta: -1 | 1) => ({ ...c, secoes: mover(c.secoes, secao, delta) });
/** O soltar do arraste: o mesmo que tocar na seta até chegar lá. */
export const levarSecao = (c: ConteudoQuestionario, de: number, para: number): ConteudoQuestionario => ({ ...c, secoes: moverPara(c.secoes, de, para) });
export const levarPergunta = (c: ConteudoQuestionario, secao: number, de: number, para: number) => comPerguntas(c, secao, (ps) => moverPara(ps, de, para));

/** Instruções do topo do formulário. */
export const alterarInstrucoes = (c: ConteudoQuestionario, instrucoes: string[]): ConteudoQuestionario => ({ ...c, instrucoes });

/** Lê `secoes[i].perguntas[j]…` do caminho de um problema; sem número, `undefined`. */
export function localDoProblema(caminho: string): { secao?: number; pergunta?: number } {
  const s = /^secoes\[(\d+)\]/.exec(caminho);
  const p = /\.perguntas\[(\d+)\]/.exec(caminho);
  return { secao: s ? Number(s[1]) : undefined, pergunta: p ? Number(p[1]) : undefined };
}

/** "Seção 2 › Como foi o sono?" para a lista de problemas; vazio quando o caminho não aponta para uma seção. */
export function descricaoDoLocal(c: ConteudoQuestionario, caminho: string): string {
  const { secao, pergunta } = localDoProblema(caminho);
  if (secao == null) return caminho.startsWith('instrucoes') ? 'Instruções' : '';
  const s = c.secoes[secao];
  if (!s) return '';
  const nomeDaSecao = `Seção ${secao + 1}${s.titulo.trim() ? ` “${s.titulo.trim()}”` : ''}`;
  if (pergunta == null) return nomeDaSecao;
  const p = s.perguntas[pergunta];
  return p ? `${nomeDaSecao} › ${p.rotulo.trim() || `Pergunta ${pergunta + 1}`}` : nomeDaSecao;
}

export interface ProblemasAgrupados {
  /** Por id da pergunta. */
  porPergunta: Map<string, string[]>;
  /** Por posição da seção (problemas da seção em si). */
  porSecao: Map<number, string[]>;
  /** Instruções e totais: sem seção nem pergunta. */
  gerais: ProblemaDoQuestionario[];
}

export function agruparProblemas(c: ConteudoQuestionario, problemas: readonly ProblemaDoQuestionario[]): ProblemasAgrupados {
  const r: ProblemasAgrupados = { porPergunta: new Map(), porSecao: new Map(), gerais: [] };
  const somar = <K,>(m: Map<K, string[]>, k: K, msg: string) => m.set(k, [...(m.get(k) ?? []), msg]);
  for (const pr of problemas) {
    const { secao, pergunta } = localDoProblema(pr.caminho);
    const alvo = secao != null && pergunta != null ? c.secoes[secao]?.perguntas[pergunta] : undefined;
    if (alvo) somar(r.porPergunta, alvo.id, pr.mensagem);
    else if (secao != null && c.secoes[secao]) somar(r.porSecao, secao, pr.mensagem);
    else r.gerais.push(pr);
  }
  return r;
}

// ---- Condição simples (mostrarSe) ----

/** Pergunta que pode controlar a condição, com as respostas que a condição pode citar. */
export interface ControleDeCondicao { id: string; rotulo: string; valores: { valor: string; rotulo: string }[] }

const valoresDeControle = (p: PerguntaAtualizacao) => p.tipo === 'SIM_NAO'
  ? [{ valor: 'sim', rotulo: 'Sim' }, { valor: 'nao', rotulo: 'Não' }]
  : (p.opcoes ?? []).map((o) => ({ valor: o.id, rotulo: o.rotulo.trim() || 'Opção sem texto' }));

/**
 * Perguntas de escolha (única, múltipla, sim ou não) que vêm antes, na ordem do formulário: só elas podem esconder a
 * pergunta `{secao, pergunta}`. Para a condição de uma seção, `pergunta` = -1 (só as das seções anteriores).
 */
export function controlesAnteriores(c: ConteudoQuestionario, secao: number, pergunta: number): ControleDeCondicao[] {
  const r: ControleDeCondicao[] = [];
  c.secoes.forEach((s, si) => s.perguntas.forEach((p, pi) => {
    const antes = si < secao || (si === secao && pi < pergunta);
    if (antes && controlaCondicao(p.tipo)) r.push({ id: p.id, rotulo: p.rotulo.trim() || `Pergunta ${pi + 1} da seção ${si + 1}`, valores: valoresDeControle(p) });
  }));
  return r;
}

/** Onde está a pergunta (para achar as anteriores). */
export function posicaoDaPergunta(c: ConteudoQuestionario, id: string): { secao: number; pergunta: number } | null {
  for (let si = 0; si < c.secoes.length; si++) {
    const pi = c.secoes[si].perguntas.findIndex((p) => p.id === id);
    if (pi >= 0) return { secao: si, pergunta: pi };
  }
  return null;
}

/** Troca a pergunta de controle: os valores marcados não valem mais (outra pergunta, outras opções). */
export const condicaoPara = (perguntaId: string): CondicaoPergunta => ({ perguntaId, valores: [] });

/** "Aparece se “Pratica atividade?” for Sim" para o resumo do cartão; sem condição, vazio. */
export function textoDaCondicao(c: ConteudoQuestionario, condicao: CondicaoPergunta | undefined): string {
  if (!condicao) return '';
  const alvo = c.secoes.flatMap((s) => s.perguntas).find((p) => p.id === condicao.perguntaId);
  if (!alvo) return 'Condição sem pergunta';
  const nomes = valoresDeControle(alvo).filter((v) => condicao.valores.includes(v.valor)).map((v) => v.rotulo);
  return `Aparece se “${alvo.rotulo.trim() || 'pergunta sem texto'}” for ${nomes.length ? nomes.join(' ou ') : '…'}`;
}

/** Condição da seção. */
export const alterarCondicaoDaSecao = (c: ConteudoQuestionario, secao: number, mostrarSe: CondicaoPergunta | undefined) =>
  ({ ...c, secoes: c.secoes.map((s, i) => (i === secao ? { ...s, mostrarSe } : s)) });

/**
 * Campos do cadastro que este tipo pode alimentar (só na anamnese): PESO → registro de peso, TEXTO → objetivo ou CPF,
 * TELEFONE → telefone, ENDERECO → endereço, ESCOLHA_UNICA → sexo, DATA → data de nascimento. Só os que o sistema grava
 * (`temEfeitoNoCadastro`: nome, e-mail, altura e observações a API recusa). A ordem é a do menu.
 */
export function destinosPossiveis(tipo: TipoPergunta, finalidade: FinalidadeQuestionario): DestinoOferecido[] {
  if (finalidade !== 'ANAMNESE' && finalidade !== 'INSCRICAO') return [];
  return (Object.keys(TIPO_DO_DESTINO) as DestinoNoPerfil[]).filter((x): x is DestinoOferecido =>
    temEfeitoNoCadastro(x) && TIPO_DO_DESTINO[x] === tipo && (finalidade === 'ANAMNESE' || x === 'PROFISSAO'));
}

/** Ligar este destino nesta pergunta: só um por campo no questionário. */
export function podeUsarDestino(c: ConteudoQuestionario, id: string, destino: DestinoNoPerfil, finalidade: FinalidadeQuestionario): Permissao {
  const p = todas(c).find((x) => x.id === id);
  if (!p || !temEfeitoNoCadastro(destino) || !destinosPossiveis(p.tipo, finalidade).includes(destino)) return { pode: false, motivo: 'Este tipo não alimenta o cadastro.' };
  if (p.destino === destino) return { pode: true };
  return todas(c).some((x) => x.id !== id && x.destino === destino)
    ? { pode: false, motivo: 'Outra pergunta já alimenta este campo do cadastro.' } : { pode: true };
}

/** Perguntas que podem dar a data da pesagem: DATA "só hoje ou antes" (peso no futuro não existe no registro). */
export function datasDaPesagem(c: ConteudoQuestionario): { id: string; rotulo: string }[] {
  return todas(c).filter((x) => x.tipo === 'DATA' && x.somentePassado === true).map((x) => ({ id: x.id, rotulo: x.rotulo.trim() || 'Data sem texto' }));
}

// ---- Modelos prontos e adição rápida (04/12, D11) ----

/**
 * Modelos prontos do servidor (`ModelosDeQuestionarioFabrica`), por finalidade, para o "Novo" das três abas. O servidor monta o
 * rascunho; aqui só o nome, a descrição curta e o código `modeloFabrica`. A atualização tem um só (o padrão da fábrica).
 */
export interface ModeloPronto { codigo: ModeloDeFabrica; finalidade: FinalidadeQuestionario; nome: string; descricao: string }

export const MODELOS_PRONTOS: readonly ModeloPronto[] = [
  { codigo: 'PADRAO', finalidade: 'ATUALIZACAO', nome: 'Atualização padrão', descricao: 'O questionário de atualização que já vem pronto no sistema.' },
  { codigo: 'ANAMNESE_COMPLETA', finalidade: 'ANAMNESE', nome: 'Anamnese completa', descricao: 'Dados e rotina, histórico de treino, saúde e lesões, hábitos alimentares e fotos iniciais. Já alimenta o cadastro do aluno.' },
  { codigo: 'ANAMNESE_ESSENCIAL', finalidade: 'ANAMNESE', nome: 'Anamnese essencial', descricao: 'Curta, só com as perguntas essenciais e os destinos básicos no cadastro.' },
  { codigo: 'INSCRICAO_CAPTACAO', finalidade: 'INSCRICAO', nome: 'Captação completa', descricao: 'Perguntas de qualificação para a página "Quero ser aluno".' },
  { codigo: 'INSCRICAO_FICHA_RAPIDA', finalidade: 'INSCRICAO', nome: 'Ficha rápida', descricao: 'Só contato e o plano combinado, para preencher logo depois da conversa no WhatsApp.' },
];

export const modelosProntos = (finalidade: FinalidadeQuestionario): readonly ModeloPronto[] => MODELOS_PRONTOS.filter((m) => m.finalidade === finalidade);

/**
 * Corpo do `POST /questionarios`: `modelo` nulo = em branco (`VAZIO`); com modelo, `FABRICA` e o código. Cópia de outro
 * questionário não passa por aqui (é `duplicarQuestionario`). Nome e descrição ficam como a pessoa digitou (sem espaços nas pontas).
 */
export function corpoDoNovoQuestionario(
  dados: { nome: string; descricao: string | null; finalidade: FinalidadeQuestionario }, modelo: ModeloDeFabrica | null,
): CriarQuestionarioRequest {
  const base = { nome: dados.nome.trim(), descricao: dados.descricao?.trim() || null, finalidade: dados.finalidade };
  return modelo ? { ...base, origem: 'FABRICA', modeloFabrica: modelo } : { ...base, origem: 'VAZIO' };
}

/** Faixa de adição em 1 clique no rodapé da seção (os demais tipos ficam em "Mais tipos…", a galeria de sempre). */
export const ACOES_RAPIDAS: readonly { tipo: TipoPergunta; rotulo: string }[] = [
  { tipo: 'TEXTO', rotulo: '+ Texto' },
  { tipo: 'ESCOLHA_UNICA', rotulo: '+ Escolha única' },
  { tipo: 'MULTIPLA_ESCOLHA', rotulo: '+ Múltipla' },
  { tipo: 'SIM_NAO', rotulo: '+ Sim/Não' },
  { tipo: 'FOTOS', rotulo: '+ Fotos' },
];
export const ROTULO_MAIS_TIPOS = 'Mais tipos…';

/** Botões da faixa para a finalidade (fora o que ela não aceita, como Fotos na inscrição), com o motivo de cada um desabilitado. */
export function acoesRapidas(finalidade: FinalidadeQuestionario, c: ConteudoQuestionario, secao: number): { tipo: TipoPergunta; rotulo: string; pode: boolean; motivo?: string }[] {
  const aceitos = tiposParaAdicionar(finalidade).map((t) => t.tipo);
  return ACOES_RAPIDAS.filter((a) => aceitos.includes(a.tipo)).map((a) => ({ ...a, ...podeAdicionar(c, secao, a.tipo) }));
}

/** Adiciona a pergunta nova no fim da seção; `indice` é onde ela ficou (para a tela levar o foco). `null` = não pode (`podeAdicionar` diz o porquê). */
export function adicionarRapido(c: ConteudoQuestionario, secao: number, tipo: TipoPergunta): { conteudo: ConteudoQuestionario; indice: number } | null {
  if (!c.secoes[secao] || !podeAdicionar(c, secao, tipo).pode) return null;
  return { conteudo: adicionarPergunta(c, secao, novaPergunta(tipo)), indice: c.secoes[secao].perguntas.length };
}
