import { SlidersHorizontal, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  arquivarAparelho, comCadastro, lembrarMontagem, mudancaDePosicao, temAnilhas, textoDaMontagem, totalDaMontagem, type MontagemDoAparelho, type PerfilDeResistencia,
} from '../dominio/aparelho';
import { cargaDigitada, cargaParaRepetir, leituraDaCarga, semAdicional, textoDaComposicao, type MudancaDaCarga } from '../dominio/cargaDigitada';
import { unidadeColada, type CargaExtra } from '../dominio/unidadeDeCarga';
import { useAparelhosDoAluno } from '../offline/AlunoProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { FolhaDoAparelho } from './FolhaDoAparelho';

/** Memória de aparelhos de um exercício da biblioteca. */
export interface AparelhoDoExercicio {
  exercicioId: string;
  /** Data do treino: a confirmação de uma data anterior não substitui a mais recente. */
  data: string;
  anterior: MontagemDoAparelho | null;
  /** A desta série da última vez: é contra ela que a mudança de posição do seletor é sinalizada. */
  daUltimaVez: MontagemDoAparelho | null;
}

/** A carga da série que a montagem lê e pode trocar. */
export interface CargaDaMontagem {
  /** O exercício aceita carga extra (`podeTerCargaExtra`). */
  podeExtra: boolean;
  /** Em kg ou, com `pesoDaPlacaKg`, em placas; pode ser a sugestão (`digitada` falso). */
  valor: number | null;
  digitada: boolean;
  /** Série em placas: o peso da placa que vale nela (sem anilhas por lado); nulo = kg. */
  pesoDaPlacaKg: number | null;
  extra: CargaExtra | null;
  extraAnterior: CargaExtra | null;
}

/**
 * "Montagem" da série: a única entrada do aparelho, das anilhas e da carga extra (plano dos vídeos, 1B). Sem nada, é só o
 * botão: o registro simples não ganha toque nenhum. Com uma montagem conhecida (série anterior ou última vez), ela aparece e
 * "Usar" a repete num toque. Usar é a confirmação: guarda o aparelho como o último deste exercício.
 */
export function AparelhoDaSerie({ numero, exercicio, aparelho, montagem, carga, aoMudar }: {
  numero: number;
  exercicio: string;
  /** Nulo = exercício fora da biblioteca ou prévia: só a carga extra. */
  aparelho: AparelhoDoExercicio | null;
  /** A da série (registro ou rascunho). */
  montagem: MontagemDoAparelho | null;
  carga: CargaDaMontagem;
  /** `carga` ausente = a da série não muda. */
  aoMudar: (m: { montagem: MontagemDoAparelho | null; carga?: MudancaDaCarga }) => void;
}) {
  const { aparelhos, alterar } = useAparelhosDoAluno();
  const unidade = useUnidadeDeCarga();
  const [aberta, setAberta] = useState(false);
  const { pesoDaPlacaKg, extra, extraAnterior } = carga;
  // Os nomes (apelido e posição) são os de agora: repetir uma série antiga não desfaz o renomear.
  const deAgora = (m: MontagemDoAparelho) => comCadastro(m, aparelhos);
  const doAnterior = aparelho?.anterior;
  const sugerida = doAnterior ? deAgora(pesoDaPlacaKg != null ? { ...doAnterior, esquerdo: [], direito: [] } : doAnterior) : null;
  // A carga extra só entra na sugestão sem carga digitada (não passa por cima dela) e sem anilhas por lado.
  const extraSugerido = extraAnterior && carga.podeExtra && !carga.digitada && !(sugerida && temAnilhas(sugerida)) && textoDaComposicao(extraAnterior, pesoDaPlacaKg) ? extraAnterior : null;
  const gravada = montagem != null || extra != null;
  const mostrada = gravada ? montagem : sugerida;
  const extraMostrado = gravada ? extra : extraSugerido;
  const texto = unidadeColada([mostrada && textoDaMontagem(mostrada, unidade), extraMostrado && textoDaComposicao(extraMostrado, pesoDaPlacaKg)].filter(Boolean).join(' · '));
  const mudou = mudancaDePosicao(mostrada, aparelho?.daUltimaVez ?? null);

  /** Com os dois lados informados a carga é o total deles; senão a que veio da folha (nula = não muda). */
  const usar = (m: MontagemDoAparelho | null, daFolha: MudancaDaCarga | null, perfis?: PerfilDeResistencia[]) => {
    const instante = new Date().toISOString();
    if (m && aparelho) void alterar((atuais) => lembrarMontagem(atuais, aparelho.exercicioId, m, aparelho.data, instante, perfis));
    const total = m && totalDaMontagem(m);
    const nova = total != null ? { carga: total, cargaExtra: null, placas: null } : daFolha;
    aoMudar({ montagem: m, ...(nova && { carga: nova }) });
    setAberta(false);
  };
  const tirar = () => {
    const semExtra = extra ? leituraDaCarga(semAdicional(cargaDigitada(carga.valor, extra, unidade, pesoDaPlacaKg)), pesoDaPlacaKg).mudanca : null;
    aoMudar({ montagem: null, ...(semExtra && { carga: semExtra }) });
  };

  return (
    <View testID={`montagem-${numero}`} style={estilos.bloco}>
      {aparelho && aparelhos.some((a) => a.conflito) ? <Texto variante="pequeno">Um aparelho tem duas versões: abra para escolher qual fica.</Texto> : null}
      {texto ? <Texto numerico variante="pequeno">{gravada ? 'Montagem' : 'Da última vez'}: {texto}</Texto> : null}
      {mudou ? <Texto numerico variante="pequeno">{mudou}</Texto> : null}
      <View style={estilos.acoes}>
        {!gravada && texto ? (
          <Botao rotulo="Usar" rotuloAcessivel={`Usar ${texto} na série ${numero}`} tipo="secundario" tamanho="pequeno"
            aoTocar={() => usar(sugerida, extraSugerido && leituraDaCarga(cargaParaRepetir(extraSugerido, pesoDaPlacaKg), pesoDaPlacaKg).mudanca)} />
        ) : null}
        <Botao rotulo={texto ? 'Alterar montagem' : 'Montagem'} rotuloAcessivel={`${texto ? 'Alterar montagem' : 'Montagem'} da série ${numero}`}
          tipo="fantasma" tamanho="pequeno" Icone={SlidersHorizontal} aoTocar={() => setAberta(true)} />
        {gravada ? (
          <Botao rotulo="Tirar montagem" rotuloAcessivel={`Tirar montagem da série ${numero}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={tirar} />
        ) : null}
      </View>
      {aberta ? (
        <FolhaDoAparelho numero={numero} exercicioId={aparelho?.exercicioId ?? null} exercicio={exercicio} atual={montagem ? deAgora(montagem) : gravada ? null : sugerida} carga={carga} aoUsar={usar}
          aoArquivar={(id) => void alterar((atuais) => arquivarAparelho(atuais, id))} aoFechar={() => setAberta(false)} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
});
