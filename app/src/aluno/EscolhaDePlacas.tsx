import { useState, type ReactNode } from 'react';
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
 * kg ⇄ placas do exercício (D5 e D7 de `docs/planos/placas-no-aluno.md`), uma vez por exercício, nas duas peças que a tela
 * do exercício põe em lugares diferentes: `seletor`, o segmento compacto "kg | Placas" (lembrado por aluno e exercício, em
 * todos os aparelhos; sempre no mesmo lugar) que vai na faixa do título das séries, junto do Histórico; e `linha`, que
 * aparece logo abaixo dessa faixa só em placas: "placa de 5 kg · Ajustar" ou, enquanto o peso nunca foi informado, o aviso da
 * primeira vez com "Informar peso da placa" (D8), na tela e sem bloquear nada. Trocar de modo muda só as séries ainda não
 * feitas; as feitas mostram o que foram. Com `pedePorPonto`, a `linha` traz também o pedido do treinador e o "Lançar em kg".
 * Sem `dados` (exercício fora das placas, prévia), as duas peças são nulas.
 */
export function useEscolhaDePlacas(dados: {
  nome: string;
  emPlacas: boolean;
  pesoDaPlacaKg: number | null;
  definir: (mudanca: MudancaDePlacas) => Promise<ResultadoDasPlacas>;
  /** O aviso do peso nunca informado mora no cartão da carga de trabalho (hotfix de 18/12): aqui só a folha. */
  avisoNoCartao?: boolean;
  /** O treinador dividiu o peso por ponto em alguma série por fazer, e em placas não há onde lançar: o aviso com a volta para kg. */
  pedePorPonto?: boolean;
} | null): { seletor: ReactNode; linha: ReactNode; abrirPeso: () => void } {
  const { avisar } = useAviso();
  const unidade = useUnidadeDeCarga();
  const [folhaAberta, setFolhaAberta] = useState(false);
  if (!dados) return { seletor: null, linha: null, abrirPeso: () => undefined };
  const { nome, emPlacas, pesoDaPlacaKg, definir } = dados;
  const semPeso = pesoDaPlacaNaoInformado(pesoDaPlacaKg);
  const mudarModo = (modo: Modo) => {
    definir({ emPlacas: modo === 'placas' }).then(
      (r) => { if (!r.ok) avisar(r.problema, 'perigo'); },
      () => avisar('Não foi possível trocar o modo. Tente de novo.', 'perigo'),
    );
  };
  const seletor = (
    <Escolha<Modo>
      compacta
      descricao={`Registrar a carga de ${nome} em`}
      opcoes={[{ valor: 'kg', rotulo: unidade }, { valor: 'placas', rotulo: 'Placas' }]}
      valor={emPlacas ? 'placas' : 'kg'}
      aoMudar={mudarModo}
    />
  );
  const linha = emPlacas || folhaAberta ? (
    <View style={estilos.bloco}>
      {emPlacas && !semPeso ? (
        <View style={estilos.peso}>
          <Texto numerico variante="pequeno">{textoDoPesoDaPlaca(pesoDaPlacaKg as number, 'kg')}</Texto>
          <Botao rotulo="Ajustar" rotuloAcessivel={`Ajustar o peso da placa de ${nome}`} tipo="fantasma" tamanho="pequeno" aoTocar={() => setFolhaAberta(true)} />
        </View>
      ) : null}
      {emPlacas && semPeso && !dados.avisoNoCartao ? (
        // Pendência do aluno (âmbar, P5 `Alerta`): some quando o peso é informado; nunca bloqueia o registro.
        <View accessibilityLiveRegion="polite">
          <Alerta tom="atencao" texto={AVISO_PRIMEIRA_VEZ_EM_PLACAS}>
            <View style={estilos.acao}>
              <Botao rotulo="Informar peso da placa" rotuloAcessivel={`Informar o peso da placa de ${nome}`} tipo="secundario" aoTocar={() => setFolhaAberta(true)} />
            </View>
          </Alerta>
        </View>
      ) : null}
      {emPlacas && dados.pedePorPonto ? (
        <Alerta tom="atencao" texto="Seu treinador pediu o peso por ponto">
          <View style={estilos.acao}>
            <Botao rotulo={`Lançar em ${unidade}`} rotuloAcessivel={`Lançar em ${unidade}: ${nome}`} tipo="secundario" aoTocar={() => mudarModo('kg')} />
          </View>
        </Alerta>
      ) : null}
      {folhaAberta ? <FolhaPesoDaPlaca nome={nome} salvo={pesoDaPlacaKg} definir={definir} aoFechar={() => setFolhaAberta(false)} /> : null}
    </View>
  ) : null;
  return { seletor, linha, abrirPeso: () => setFolhaAberta(true) };
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  peso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  acao: { alignSelf: 'flex-start', marginTop: espaco(0.5) },
});
