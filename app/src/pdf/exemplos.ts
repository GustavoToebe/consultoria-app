import type { AvaliacaoFisica, MedidasCorporais } from '../api/avaliacaoFisicaTipos';
import type { ConteudoDieta, ConteudoTreino, ExercicioPlano, Marca, RegistroPeso, Serie } from '../api/tipos';
import { medidasVazias } from '../dominio/avaliacaoFisica';
import { normalizarDieta } from '../dominio/dieta';
import { normalizarTreino } from '../dominio/editorTreino';
import type { LinhaDaLista } from '../dominio/listaDeCompras';
import { CONFIGURACAO_PADRAO } from '../dominio/metodologiaPadrao';
import type { LinhaCarga } from '../dominio/relatorio';
import type { DocumentoDoPdf } from '../dominio/secoesDoPdf';
import { valoresDoPdf, type Documento } from './html';
import { documentoAvaliacaoFisica } from './pdfAvaliacaoFisica';
import { documentoCargas } from './pdfCargas';
import { documentoDieta } from './pdfDieta';
import { documentoListaDeCompras } from './pdfListaDeCompras';
import { documentoMobilidade } from './pdfMobilidade';
import { documentoTreino } from './pdfTreino';
import type { ContatoDoPdf } from './secoes';

/**
 * Documentos de exemplo para a prévia dos temas (plano `docs/planos/documentos-pdf-motor.md`, D9): dados 100% fictícios,
 * montados aqui, sem consultar o banco e sem aluno real. Passam pelos geradores de verdade, os seis, então a prévia é o mesmo HTML e o mesmo CSS do PDF final. Os uids são fixos para o resultado ser
 * sempre o mesmo (a data de emissão e a marca vêm de quem chama).
 */

const NOME_DO_ALUNO = 'Aluno de Exemplo';
const VIDEO = 'https://youtu.be/exemplo';
const NOTA_DO_RODAPE = 'Documento de exemplo para visualizar o tema. Nenhum dado é real.';

const serie = (uid: string, extra: Partial<Serie> = {}): Serie => ({
  uid,
  tipo: 'WORKING',
  repsMin: 8,
  repsMax: 10,
  amrap: null,
  carga: { modo: 'CARGA_TRABALHO' },
  esforco: null,
  descansoSegundos: 90,
  tecnica: null,
  cardio: null,
  alvoExtra: null,
  ...extra,
});

const exercicio = (uid: string, nome: string, series: Serie[], extra: Partial<ExercicioPlano> = {}): ExercicioPlano => ({
  uid,
  exercicioId: null,
  nome,
  modalidade: null,
  videoUrl: VIDEO,
  observacao: null,
  progressao: true,
  unidade: 'kg',
  series,
  grupoUid: null,
  ...extra,
});

/** Três sessões com dia fixo mais um descanso ativo; séries de aquecimento, trabalho e back off, técnicas, grupo, observações e vídeo. */
function conteudoDeTreino(): ConteudoTreino {
  return normalizarTreino({
    metodologia: {
      id: 'metodologia-exemplo',
      nome: 'Metodologia de exemplo',
      configuracao: {
        ...CONFIGURACAO_PADRAO,
        instrucoesTreino: 'Aquecimento: faça 5 minutos de esteira leve antes de começar.\nDescanso: respeite o tempo indicado em cada série.\nCarga: aumente só quando fechar todas as repetições com boa execução.',
        rodapePdf: NOTA_DO_RODAPE,
      },
    },
    objetivo: 'Objetivo de exemplo: ganho de força com boa técnica',
    orientacoes: 'Orientações de exemplo: beba água durante o treino e anote como se sentiu em cada sessão.',
    sessoes: [
      {
        uid: 'sessao-a',
        nome: 'Treino A - Peito e tríceps',
        diaSemana: 1,
        observacao: 'Observação da sessão: comece pelo exercício mais pesado.',
        exercicios: [
          exercicio(
            'supino',
            'Supino reto',
            [
              serie('supino-wu', { tipo: 'WARM_UP', repsMin: 12, repsMax: 15, carga: { modo: 'NENHUMA' }, descansoSegundos: null }),
              serie('supino-f1', { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: { modo: 'PERCENTUAL_WS', percentualMin: 50, percentualMax: null } }),
              serie('supino-f2', { tipo: 'FEEDER', repsMin: 3, repsMax: 3, carga: { modo: 'PERCENTUAL_WS', percentualMin: 70, percentualMax: null } }),
              serie('supino-w', { esforco: { rir: 1, rpe: null }, alvoExtra: 'Pausa de um segundo no peito' }),
              serie('supino-b1', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: { modo: 'PERCENTUAL_WS', percentualMin: 85, percentualMax: null } }),
              serie('supino-b2', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: { modo: 'PERCENTUAL_WS', percentualMin: 85, percentualMax: null } }),
            ],
            { observacao: 'Observação do exercício: escápulas firmes no banco.', cadencia: '3-1-1-0' },
          ),
          exercicio('crucifixo', 'Crucifixo inclinado', [serie('cruc-1', { esforco: { rir: 2, rpe: null } }), serie('cruc-2', { esforco: { rir: 2, rpe: null } })], {
            grupoUid: 'grupo-a',
          }),
          exercicio('triceps', 'Tríceps corda', [serie('tri-1', { repsMin: 12, repsMax: 15 }), serie('tri-2', { repsMin: 12, repsMax: 15 })], { grupoUid: 'grupo-a' }),
          exercicio('triceps-testa', 'Tríceps testa', [
            serie('tt-1', { repsMin: 10, repsMax: 12 }),
            serie('tt-2', { repsMin: 10, repsMax: 12, tecnica: { tipo: 'DROP_SET', quedas: 2, reducaoPercentual: 20 } }),
          ]),
        ],
        grupos: [{ uid: 'grupo-a', tecnica: 'SUPERSET', descansoAposSegundos: 90, voltas: null }],
      },
      {
        uid: 'sessao-b',
        nome: 'Treino B - Costas e bíceps',
        diaSemana: 3,
        exercicios: [
          exercicio('remada', 'Remada baixa', [
            serie('remada-1', { repsMin: 6, repsMax: 8, esforco: { rir: 1, rpe: null } }),
            serie('remada-2', { repsMin: 6, repsMax: 8, tecnica: { tipo: 'REST_PAUSE', pausas: 1, pausaSegundos: 20 } }),
          ]),
          exercicio('puxada', 'Puxada alta', [serie('puxada-1', { tecnica: { tipo: 'CLUSTER', blocos: [4, 2], pausaSegundos: 15 }, repsMin: 6, repsMax: 6 }), serie('puxada-2')], {
            observacao: 'Observação do exercício: puxe com os cotovelos.',
          }),
          exercicio('rosca', 'Rosca direta', [serie('rosca-1', { repsMin: 10, repsMax: 12 }), serie('rosca-2', { repsMin: 10, repsMax: 12 })]),
        ],
        grupos: [],
      },
      {
        uid: 'sessao-c',
        nome: 'Treino C - Pernas',
        diaSemana: 5,
        exercicios: [
          exercicio('agachamento', 'Agachamento livre', [
            serie('agacha-w', { esforco: { rir: 2, rpe: null }, repsMin: 6, repsMax: 8 }),
            serie('agacha-b', { tipo: 'BACK_OFF', repsMin: 8, repsMax: 10, carga: { modo: 'PERCENTUAL_WS', percentualMin: 85, percentualMax: null } }),
          ]),
          exercicio('leg', 'Leg press 45', [serie('leg-1', { repsMin: 10, repsMax: 12 }), serie('leg-2', { repsMin: 10, repsMax: 12 })]),
          exercicio('panturrilha', 'Panturrilha em pé', [serie('pant-1', { repsMin: 15, repsMax: 20 })], { observacao: 'Observação do exercício: suba até o topo.' }),
        ],
        grupos: [],
      },
      { uid: 'sessao-d', nome: 'Domingo - Descanso ativo', diaSemana: 7, tipo: 'DESCANSO_ATIVO', cardio: 'Caminhada leve de 30 minutos', exercicios: [], grupos: [] },
    ],
  });
}

/** Treino de exemplo pelo gerador real. `marca` traz a cor e o `temaPdf` a mostrar; sem logo, a faixa mostra só o nome. */
export function documentoDeExemploDeTreino(marca: Marca, emitidoEm: Date, logoDataUri: string | null = null, contato?: ContatoDoPdf): Documento {
  return documentoTreino({
    marca,
    logoDataUri,
    aluno: NOME_DO_ALUNO,
    titulo: 'Plano de Exemplo',
    inicio: '2026-01-05',
    fim: '2026-02-01',
    versao: 1,
    conteudo: conteudoDeTreino(),
    instrucoesTreino: null,
    rodapePdf: null,
    emitidoEm,
    contato,
  });
}

/** `fibra` nula = sem fibra informada (o ovo e o frango): o total do dia sai "(parcial)", como na tela. */
const item = (uid: string, nome: string, quantidade: number, unidade: 'g' | 'ml' | 'un', kcal: number, proteina: number, carboidrato: number, gordura: number, fibra: number | null = null, observacao: string | null = null) => ({
  uid, alimentoId: null, nome, quantidade, unidade, kcal, proteina, carboidrato, gordura, fibra, manual: true, observacao,
});

/** Quatro refeições (uma com opções A e B e outra com modo de preparo), orientações, suplementos com cupom e três pesos. */
function conteudoDeDieta(): ConteudoDieta {
  return normalizarDieta({
    objetivo: 'Objetivo de exemplo: manter a rotina alimentar',
    dataInicio: '2026-01-05',
    profissional: 'Profissional de Exemplo',
    aguaLitros: 3,
    refeicoes: [
      {
        uid: 'ref-cafe',
        nome: 'Café da manhã',
        horario: '07:30',
        observacao: 'Observação da refeição: escolha uma das opções.',
        opcoes: [
          { uid: 'cafe-a', rotulo: 'A', itens: [item('i1', 'Pão integral', 50, 'g', 125, 5, 22, 2, 3.4), item('i2', 'Ovo cozido', 2, 'un', 140, 12, 1, 10, null, 'Observação de exemplo: cozido no ponto firme.')] },
          { uid: 'cafe-b', rotulo: 'B', itens: [item('i3', 'Iogurte natural', 170, 'g', 105, 6, 8, 5, 0), item('i4', 'Aveia em flocos', 30, 'g', 115, 4, 20, 2, 2.9)] },
        ],
      },
      {
        uid: 'ref-almoco',
        nome: 'Almoço',
        horario: '12:30',
        modoDePreparo: 'Cozinhe o arroz em fogo baixo.\nGrelhe o frango com temperos naturais.',
        opcoes: [{ uid: 'almoco-a', rotulo: 'A', itens: [item('i5', 'Arroz cozido', 120, 'g', 155, 3, 34, 0, 1.9), item('i6', 'Frango grelhado', 150, 'g', 240, 45, 0, 5, null, 'Observação de exemplo: peso depois de grelhado.'), item('i7', 'Salada de folhas', 80, 'g', 15, 1, 3, 0, 1.6)] }],
      },
      {
        uid: 'ref-lanche',
        nome: 'Lanche da tarde',
        horario: '16:00',
        opcoes: [{ uid: 'lanche-a', rotulo: 'A', itens: [item('i8', 'Banana', 1, 'un', 90, 1, 23, 0, 2), item('i9', 'Castanhas', 20, 'g', 130, 3, 4, 12, 1.5)] }],
      },
      {
        uid: 'ref-jantar',
        nome: 'Jantar',
        horario: '20:00',
        opcoes: [{ uid: 'jantar-a', rotulo: 'A', itens: [item('i10', 'Omelete de legumes', 1, 'un', 220, 15, 6, 15), item('i11', 'Batata-doce cozida', 100, 'g', 90, 2, 21, 0, 2.2)] }],
      },
    ],
    orientacoes: [{ titulo: 'Hidratação', texto: 'Orientação de exemplo: distribua a água ao longo do dia.' }],
    observacoes: 'Observações de exemplo: combine qualquer troca de alimento com o seu treinador.',
    suplementacao: [
      { uid: 'sup-1', nome: 'Proteína em pó (exemplo)', dose: '30 g', horario: 'Depois do treino', observacao: 'Misturar com água', link: 'https://loja.example/proteina', cupom: 'EXEMPLO10' },
      { uid: 'sup-2', nome: 'Creatina (exemplo)', dose: '3 g', horario: 'Qualquer horário', observacao: 'Todos os dias', link: null },
    ],
    ergogenicos: [],
  });
}

const PESOS: RegistroPeso[] = [
  { id: 'peso-1', data: '2026-01-05', pesoKg: 80, variacao: null, observacao: null, metaDoPeso: 'REDUZIR' },
  { id: 'peso-2', data: '2026-01-19', pesoKg: 79.2, variacao: -0.8, observacao: null, metaDoPeso: 'REDUZIR' },
  { id: 'peso-3', data: '2026-02-02', pesoKg: 79.5, variacao: 0.3, observacao: null, metaDoPeso: 'REDUZIR' },
];

/** Dieta de exemplo pelo gerador real. A lista de compras vai junto quando a forma padrão da consultoria é a detalhada. */
export function documentoDeExemploDeDieta(marca: Marca, emitidoEm: Date, logoDataUri: string | null = null, contato?: ContatoDoPdf): Documento {
  return documentoDieta({
    marca,
    logoDataUri,
    aluno: NOME_DO_ALUNO,
    titulo: 'Plano de Exemplo',
    versao: 1,
    inicio: '2026-01-05',
    conteudo: conteudoDeDieta(),
    pesos: PESOS,
    rodapePdf: NOTA_DO_RODAPE,
    emitidoEm,
    contato,
    lista: valoresDoPdf(marca).dieta.formaPadrao === 'DETALHADO' ? { periodo: 'semana', opcoes: ['Café da manhã: opção A'], linhas: LISTA, mostrarFatores: false } : undefined,
  });
}

const itemMob = (uid: string, nome: string, prescricao: string, videoUrl = '', observacao = '') => ({ uid, nome, prescricao, videoUrl, observacao });

/** Mobilidade de exemplo pelo gerador real: três seções curtas, com um link de vídeo. Sem orientações longas nem dado real. */
export function documentoDeExemploDeMobilidade(marca: Marca, emitidoEm: Date, logoDataUri: string | null = null, contato?: ContatoDoPdf): Documento {
  return documentoMobilidade({
    marca,
    logoDataUri,
    aluno: NOME_DO_ALUNO,
    titulo: 'Plano de Exemplo',
    versao: 1,
    conteudo: {
      orientacoes: 'Faça sem dor, no seu ritmo, antes ou depois do treino.',
      secoes: [
        {
          uid: 'mob-a',
          titulo: 'Aquecimento',
          itens: [
            itemMob('mob-a1', 'Gato-camelo', '2 séries de 30 segundos', VIDEO),
            itemMob('mob-a2', 'Rotação de tronco', '2 séries de 10 repetições por lado', '', 'Observação de exemplo: gire devagar, sem forçar.'),
            itemMob('mob-a3', 'Agachamento profundo com apoio', '2 séries de 30 segundos', ''),
          ],
        },
        {
          uid: 'mob-b',
          titulo: 'Quadril e pernas',
          itens: [
            itemMob('mob-b1', 'Alongamento do flexor do quadril', '2 séries de 40 segundos por lado', ''),
            itemMob('mob-b2', 'Ponte de glúteo', '2 séries de 12 repetições', ''),
            itemMob('mob-b3', 'Alongamento posterior da coxa', '2 séries de 30 segundos por lado', ''),
            itemMob('mob-b4', 'Mobilidade de tornozelo na parede', '2 séries de 10 repetições por lado', ''),
          ],
        },
        {
          uid: 'mob-c',
          titulo: 'Ombros e coluna',
          itens: [
            itemMob('mob-c1', 'Passagem de bastão', '2 séries de 10 repetições', ''),
            itemMob('mob-c2', 'Alongamento de peitoral na porta', '2 séries de 30 segundos', ''),
            itemMob('mob-c3', 'Postura da criança', '1 série de 60 segundos', ''),
          ],
        },
      ],
    },
    rodapePdf: NOTA_DO_RODAPE,
    emitidoEm,
    contato,
  });
}

const linhaDaLista = (nome: string, grupo: string, naDieta: number, unidade: 'g' | 'un' = 'g', fatorCoccao: number | null = null): LinhaDaLista => {
  const quantidade = fatorCoccao ? naDieta / fatorCoccao : naDieta;
  return { chave: nome, nome, unidade, quantidade, cru: fatorCoccao !== null, bruto: false, semFator: unidade === 'un', naDieta, quantidadeCru: fatorCoccao ? quantidade : null, fatorCorrecao: null, fatorCoccao, grupo };
};

/** A lista da dieta de exemplo para uma semana. */
const LISTA: LinhaDaLista[] = [
  linhaDaLista('Arroz', 'Cereais e derivados', 840, 'g', 2.5),
  linhaDaLista('Aveia em flocos', 'Cereais e derivados', 210),
  linhaDaLista('Pão integral', 'Cereais e derivados', 350),
  linhaDaLista('Frango', 'Carnes e derivados', 1050, 'g', 0.7),
  linhaDaLista('Ovo', 'Ovos e derivados', 14, 'un'),
  linhaDaLista('Banana', 'Frutas e derivados', 7, 'un'),
  linhaDaLista('Folhas para salada', 'Verduras, hortaliças e derivados', 560),
];

/** Lista de compras de exemplo pelo gerador real. */
function documentoDeExemploDaLista(marca: Marca, emitidoEm: Date, logoDataUri: string | null, contato?: ContatoDoPdf): Documento {
  return documentoListaDeCompras({
    marca, logoDataUri, aluno: NOME_DO_ALUNO, titulo: 'Plano de Exemplo', versao: 1, periodo: 'semana', opcoes: ['Café da manhã: opção A'], linhas: LISTA, emitidoEm, contato,
  });
}

const dia = (data: string, carga: number, repeticoes: number, series: number, extra: Partial<LinhaCarga> = {}): LinhaCarga => ({
  data, carga, repeticoes, etapas: null, cargaVariavel: false, volume: { valor: carga * repeticoes * series, completo: true }, series, semCarga: false, feitoSemCarga: false, observacoes: [], ...extra,
});

/** Relatório de cargas de exemplo pelo gerador real: duas divisões, com uma série por etapas e uma observação. */
function documentoDeExemploDeCargas(marca: Marca, emitidoEm: Date, logoDataUri: string | null, contato?: ContatoDoPdf): Documento {
  return documentoCargas({
    marca, logoDataUri, aluno: NOME_DO_ALUNO, de: '2026-01-05', ate: '2026-02-01', rodapePdf: NOTA_DO_RODAPE, emitidoEm, contato,
    divisoes: [
      {
        chave: 'a',
        nome: 'Treino A - Peito e tríceps',
        exercicios: [
          { chave: 'supino', nome: 'Supino reto', linhas: [dia('2026-01-05', 60, 8, 3), dia('2026-01-12', 62.5, 8, 3), dia('2026-01-19', 62.5, 10, 3, { observacoes: ['Observação de exemplo: senti firme.'] })] },
          { chave: 'triceps', nome: 'Tríceps corda', linhas: [dia('2026-01-05', 20, 12, 2), dia('2026-01-12', 22.5, 12, 2)] },
        ],
      },
      {
        chave: 'b',
        nome: 'Treino B - Costas e bíceps',
        exercicios: [{ chave: 'puxada', nome: 'Puxada alta', linhas: [dia('2026-01-07', 45, 6, 2, { etapas: '4+2 = 6' }), dia('2026-01-14', 47.5, 6, 2, { etapas: '4+2 = 6' })] }],
      },
    ],
  });
}

const avaliacao = (id: string, data: string, pesoKg: number | null, medidas: Partial<MedidasCorporais>, observacao: string | null = null): AvaliacaoFisica => ({
  id, data, medidas: { ...medidasVazias(), ...medidas }, observacao, pesoKg, versao: 0, criadoEm: '', alteradoEm: '',
});

const AVALIACOES: AvaliacaoFisica[] = [
  avaliacao('av-1', '2026-01-05', 80, { peitoral: 98, cintura: 86, abdomen: 90, quadril: 99, bracoDireito: 33, bracoEsquerdo: 32.5, coxaDireita: 55, coxaEsquerda: 54.5 }),
  avaliacao('av-2', '2026-02-02', 79.5, { peitoral: 98.5, cintura: 85, abdomen: 88.5, quadril: 98.5, bracoDireito: 33.5, bracoEsquerdo: 33, coxaDireita: 55.5, coxaEsquerda: 55 }),
  avaliacao('av-3', '2026-03-02', 79, { peitoral: 99, cintura: 84, abdomen: 87, quadril: 98, bracoDireito: 34, bracoEsquerdo: 33.5, coxaDireita: 56, coxaEsquerda: 55.5 }, 'Observação de exemplo: medidas feitas pela manhã.'),
];

/** Avaliação física de exemplo pelo gerador real: três datas, o peso do dia, o gráfico da cintura e uma observação. */
function documentoDeExemploDeAvaliacao(marca: Marca, emitidoEm: Date, logoDataUri: string | null, contato?: ContatoDoPdf): Documento {
  return documentoAvaliacaoFisica({
    marca, logoDataUri, aluno: NOME_DO_ALUNO, avaliacoes: AVALIACOES, escolhidas: AVALIACOES.map((a) => a.id), emitidoEm, contato,
    grafico: { rotulo: 'Cintura', unidade: 'cm', pontos: AVALIACOES.map((a) => ({ data: a.data, valor: a.medidas.cintura ?? 0 })) },
  });
}

/** O exemplo de cada documento, para a prévia do editor. */
export const EXEMPLO_DO_DOCUMENTO: Record<DocumentoDoPdf, (marca: Marca, emitidoEm: Date, logoDataUri: string | null, contato?: ContatoDoPdf) => Documento> = {
  treino: documentoDeExemploDeTreino,
  dieta: documentoDeExemploDeDieta,
  mobilidade: documentoDeExemploDeMobilidade,
  listaDeCompras: documentoDeExemploDaLista,
  cargas: documentoDeExemploDeCargas,
  avaliacaoFisica: documentoDeExemploDeAvaliacao,
};
