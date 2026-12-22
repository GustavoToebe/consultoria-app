import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { hojeEmBrasilia } from '../../dominio/financeiro';
import { dataParaTela } from '../../dominio/formatos';
import { OPCOES_DE_PERIODO, PERIODO_PADRAO, periodoDaEscolha, periodoDigitado, type EscolhaDePeriodo, type Periodo } from '../../dominio/periodoDaEvolucao';
import { CampoData } from '../../ui/Campos';
import { ParDeDatas } from '../../ui/CamposEmLinha';
import { Escolha } from '../../ui/Escolha';

/** O período da aba Evolução: a opção marcada e as datas em vigor (as últimas válidas enquanto se digita). */
export interface PeriodoDaAba {
  escolha: EscolhaDePeriodo;
  periodo: Periodo;
}

export const periodoInicial = (escolha: Exclude<EscolhaDePeriodo, 'ESCOLHER'> = PERIODO_PADRAO as '365'): PeriodoDaAba =>
  ({ escolha, periodo: periodoDaEscolha(escolha, hojeEmBrasilia()) });

/**
 * O período único da aba (22/12): vale para todos os cartões dela. "Escolher período" abre as duas datas já com o período que
 * estava valendo; enquanto o que se digita não é um período, os cartões ficam com o último válido.
 */
export function SeletorDePeriodo({ valor, aoMudar }: { valor: PeriodoDaAba; aoMudar: (p: PeriodoDaAba) => void }) {
  const hoje = hojeEmBrasilia();
  // `null` = nada digitado: os campos mostram o período em vigor.
  const [digitado, setDigitado] = useState<{ de: string; ate: string } | null>(null);
  const textos = digitado ?? { de: valor.periodo.de ? dataParaTela(valor.periodo.de) : '', ate: dataParaTela(valor.periodo.ate) };
  const { erroDe, erroAte } = periodoDigitado(textos.de, textos.ate, hoje);
  const digitar = (parte: Partial<typeof textos>) => {
    const novo = { ...textos, ...parte };
    setDigitado(novo);
    const { periodo } = periodoDigitado(novo.de, novo.ate, hoje);
    if (periodo) aoMudar({ escolha: 'ESCOLHER', periodo });
  };
  const escolher = (escolha: EscolhaDePeriodo) => {
    setDigitado(null);
    aoMudar(escolha === 'ESCOLHER' ? { ...valor, escolha } : { escolha, periodo: periodoDaEscolha(escolha, hoje) });
  };
  return (
    <View style={estilos.raiz} testID="periodo-da-evolucao">
      <Escolha descricao="Período da Evolução" opcoes={OPCOES_DE_PERIODO} valor={valor.escolha} aoMudar={escolher} />
      {valor.escolha === 'ESCOLHER' ? (
        <View style={estilos.datas}>
          <ParDeDatas variante="filtro">
            <CampoData rotulo="De" nome="Início do período" regra="REGISTRO" valor={textos.de} aoMudar={(de) => digitar({ de })} erro={digitado ? erroDe : null} />
            <CampoData rotulo="Até" nome="Fim do período" regra="REGISTRO" valor={textos.ate} aoMudar={(ate) => digitar({ ate })} erro={digitado ? erroAte : null} />
          </ParDeDatas>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: 12 },
  datas: { maxWidth: 420 },
});
