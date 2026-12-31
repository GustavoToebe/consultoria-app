import { CircleAlert, CircleCheck, CircleDashed, TriangleAlert, type LucideIcon } from 'lucide-react-native';

import type { Configuracao, ExercicioPlano } from '../../api/tipos';
import { esperandoEscolha, faltaEscolher, type BlocosNovos } from '../../dominio/cardio';
import { validarExercicio } from '../../dominio/validacaoDoTreino';
import type { TipoSelo } from '../../ui/Selo';
import { cargaPendente, FALTA_A_CARGA } from './cargaDaSerie';

export interface EstadoDoExercicio {
  tipo: TipoSelo;
  texto: string;
  Icone: LucideIcon;
}

/** Até aqui a frase do problema cabe no selo; maior que isso, o selo conta. */
const FRASE_NO_SELO = 40;

/**
 * Selo do exercício (faixa do cartão e item da lista): "Pronto" (verde), avisos ou "Falta a carga" (âmbar) ou problemas (vermelho), pela
 * validação da publicação. Exercício sem série diz isso em vez de contar o problema. Um problema só mostra a própria frase
 * ("Exercício sem nome", R1128-C16: "Qual é o problema pra corrigir?"), a mesma que aparece no campo. Se só falta a escolha
 * de um bloco de cardio recém-criado (`novos`), o selo é neutro e diz o que escolher; continua impedindo publicar.
 */
export function estadoDoExercicio(e: ExercicioPlano, config: Configuracao | null, novos: BlocosNovos = {}): EstadoDoExercicio {
  const r = validarExercicio(e, config);
  if (e.series.length === 0) return { tipo: 'perigo', texto: e.modalidade === 'CARDIO' ? 'Sem prescrição' : 'Sem séries', Icone: CircleAlert };
  const reais = r.erros.filter((p) => !esperandoEscolha(e, p.caminho, novos));
  if (reais.some((p) => !cargaPendente(e, p.caminho))) {
    const frase = r.erros.length === 1 ? r.erros[0].mensagem.replace(/\.$/, '') : '';
    const texto = frase && frase.length <= FRASE_NO_SELO ? frase : r.erros.length === 1 ? '1 problema a corrigir' : `${r.erros.length} problemas a corrigir`;
    return { tipo: 'perigo', texto, Icone: CircleAlert };
  }
  // Só falta preencher a carga: pendência em âmbar (guia premium págs. 4 e 9); continua impedindo publicar.
  if (reais.length) return { tipo: 'atencao', texto: FALTA_A_CARGA, Icone: TriangleAlert };
  if (r.erros.length) return { tipo: 'neutro', texto: e.series.map((s) => (s.cardio ? faltaEscolher(s.cardio) : null)).find(Boolean) ?? '', Icone: CircleDashed };
  if (r.avisos.length) return { tipo: 'atencao', texto: r.avisos.length === 1 ? '1 aviso' : `${r.avisos.length} avisos`, Icone: TriangleAlert };
  return { tipo: 'sucesso', texto: 'Pronto', Icone: CircleCheck };
}
