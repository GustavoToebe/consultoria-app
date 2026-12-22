import { SlidersHorizontal, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { arquivarAparelho, lembrarMontagem, textoDaMontagem, totalDaMontagem, type MontagemDoAparelho } from '../dominio/aparelho';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { FolhaDoAparelho } from './FolhaDoAparelho';

/**
 * Na série aberta, o aparelho e as anilhas (`dominio/aparelho`). Sem nada, é só o botão "Aparelho": o registro simples não
 * ganha toque nenhum. Com uma montagem conhecida (série anterior ou última vez), ela aparece e "Usar" a repete num toque.
 * Usar na série é a confirmação: guarda a montagem como a última deste exercício neste aparelho do aluno.
 */
export function AparelhoDaSerie({ numero, exercicioId, exercicio, data, montagem, anterior, semAnilhas, aoMudar }: {
  numero: number;
  exercicioId: string;
  exercicio: string;
  /** Data do treino: a confirmação de uma data anterior não substitui a mais recente. */
  data: string;
  /** A da série (registro ou rascunho). */
  montagem: MontagemDoAparelho | null;
  anterior: MontagemDoAparelho | null;
  /** Série em placas: só aparelho e ajustes. */
  semAnilhas: boolean;
  /** `totalKg` nulo = a carga da série não muda (pino, ou um lado só). */
  aoMudar: (m: MontagemDoAparelho | null, totalKg: number | null) => void;
}) {
  const { preferencias, escolherPreferencia } = useTema();
  const unidade = useUnidadeDeCarga();
  const [aberta, setAberta] = useState(false);
  // O apelido é o de agora: repetir uma série antiga não desfaz o renomear.
  const comApelido = (m: MontagemDoAparelho) => ({ ...m, apelido: preferencias.aparelhos.find((a) => a.id === m.aparelhoId)?.apelido ?? m.apelido });
  const sugerida = anterior ? comApelido(semAnilhas ? { ...anterior, esquerdo: [], direito: [] } : anterior) : null;
  const usar = (m: MontagemDoAparelho) => {
    escolherPreferencia({ aparelhos: lembrarMontagem(preferencias.aparelhos, exercicioId, m, data, new Date().toISOString()) });
    aoMudar(m, totalDaMontagem(m));
    setAberta(false);
  };
  const mostrada = montagem ?? sugerida;
  const naFolha = montagem ? comApelido(montagem) : sugerida;

  return (
    <View testID={`aparelho-${numero}`} style={estilos.bloco}>
      {mostrada ? <Texto numerico variante="pequeno">{montagem ? 'Aparelho' : 'Da última vez'}: {textoDaMontagem(mostrada, unidade)}</Texto> : null}
      <View style={estilos.acoes}>
        {!montagem && sugerida ? (
          <Botao rotulo="Usar" rotuloAcessivel={`Usar ${textoDaMontagem(sugerida, unidade)} na série ${numero}`} tipo="secundario" tamanho="pequeno" aoTocar={() => usar(sugerida)} />
        ) : null}
        <Botao rotulo={mostrada ? 'Alterar aparelho' : 'Aparelho'} rotuloAcessivel={`${mostrada ? 'Alterar aparelho' : 'Aparelho'} da série ${numero}`}
          tipo="fantasma" tamanho="pequeno" Icone={SlidersHorizontal} aoTocar={() => setAberta(true)} />
        {montagem ? (
          <Botao rotulo="Tirar aparelho" rotuloAcessivel={`Tirar o aparelho da série ${numero}`} tipo="fantasma" tamanho="pequeno" Icone={X} aoTocar={() => aoMudar(null, null)} />
        ) : null}
      </View>
      {aberta ? (
        <FolhaDoAparelho numero={numero} exercicioId={exercicioId} exercicio={exercicio} atual={naFolha} semAnilhas={semAnilhas} aoUsar={usar}
          aoArquivar={(id) => escolherPreferencia({ aparelhos: arquivarAparelho(preferencias.aparelhos, id) })} aoFechar={() => setAberta(false)} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(0.5) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
});
