import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { AVISO_PRIMEIRA_VEZ_EM_PLACAS, pesoDaPlacaNaoInformado, textoDoPesoDaPlaca } from '../dominio/cargaEmPlacas';
import type { MudancaDePlacas } from '../offline/placasDoAluno';
import type { ResultadoDasPlacas } from '../offline/AlunoProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Escolha } from '../ui/Escolha';
import { Alerta } from '../ui/Estados';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';
import { FolhaPesoDaPlaca } from './FolhaPesoDaPlaca';

type Modo = 'kg' | 'placas';

/**
 * kg ⇄ placas do exercício (D5 e D7 de `docs/planos/placas-no-aluno.md`), uma vez por exercício, acima das séries: o
 * segmento "kg | Placas" (lembrado por aluno e exercício, em todos os aparelhos; as duas opções da mesma largura, sempre no
 * mesmo lugar) e, abaixo dele em placas, "placa de 5 kg · Ajustar". Enquanto o peso nunca foi informado, no lugar dessa linha fica o aviso da primeira vez com "Informar peso da placa" (D8),
 * na tela e sem bloquear nada. Trocar de modo muda só as séries ainda não feitas; as feitas mostram o que foram.
 */
export function EscolhaDePlacas({ nome, emPlacas, pesoDaPlacaKg, definir }: {
  nome: string;
  emPlacas: boolean;
  pesoDaPlacaKg: number | null;
  definir: (mudanca: MudancaDePlacas) => Promise<ResultadoDasPlacas>;
}) {
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const [folhaAberta, setFolhaAberta] = useState(false);
  const semPeso = pesoDaPlacaNaoInformado(pesoDaPlacaKg);
  const mudarModo = (modo: Modo) => {
    definir({ emPlacas: modo === 'placas' }).then(
      (r) => { if (!r.ok) avisar(r.problema, 'perigo'); },
      () => avisar('Não foi possível trocar o modo. Tente de novo.', 'perigo'),
    );
  };

  return (
    <View style={estilos.bloco}>
      {/* O seletor fica sempre no mesmo lugar e na mesma largura (hotfix 02/12): o peso e o aviso vêm embaixo, nunca ao lado. */}
      <View style={estilos.seletor}>
        <Escolha<Modo>
          descricao={`Registrar a carga de ${nome} em`}
          opcoes={[{ valor: 'kg', rotulo: unidade }, { valor: 'placas', rotulo: 'Placas' }]}
          valor={emPlacas ? 'placas' : 'kg'}
          aoMudar={mudarModo}
          segmentosIguais
        />
      </View>
      {emPlacas && !semPeso ? (
        <View style={estilos.peso}>
          <Texto numerico variante="pequeno">{textoDoPesoDaPlaca(pesoDaPlacaKg as number, 'kg')}</Texto>
          <Botao rotulo="Ajustar" rotuloAcessivel={`Ajustar o peso da placa de ${nome}`} tipo="fantasma" tamanho="pequeno" aoTocar={() => setFolhaAberta(true)} />
        </View>
      ) : null}
      {emPlacas && semPeso ? (
        // Pendência do aluno (âmbar, P5 `Alerta`): some quando o peso é informado; nunca bloqueia o registro.
        <View accessibilityLiveRegion="polite">
          <Alerta tom="atencao" texto={AVISO_PRIMEIRA_VEZ_EM_PLACAS}>
            <View style={estilos.acao}>
              <Botao rotulo="Informar peso da placa" rotuloAcessivel={`Informar o peso da placa de ${nome}`} tipo="secundario" aoTocar={() => setFolhaAberta(true)} />
            </View>
          </Alerta>
        </View>
      ) : null}
      {folhaAberta ? <FolhaPesoDaPlaca nome={nome} salvo={pesoDaPlacaKg} definir={definir} aoFechar={() => setFolhaAberta(false)} /> : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  // Na largura do cartão das séries no celular; no PC não passa de 360 (duas opções de 180, sem esticar a tela toda).
  seletor: { alignSelf: 'stretch', maxWidth: 360 },
  peso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  acao: { alignSelf: 'flex-start', marginTop: espaco(0.5) },
});
