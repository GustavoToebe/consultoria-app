import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import { hojeEmBrasilia } from '../../dominio/financeiro';
import { dataParaTela } from '../../dominio/formatos';
import { OPCOES_DE_PERIODO, PERIODO_PADRAO, periodoDaEscolha, periodoDigitado, type EscolhaDePeriodo, type Periodo } from '../../dominio/periodoDaEvolucao';
import { CampoData } from '../../ui/Campos';
import { ParDeDatas } from '../../ui/CamposEmLinha';
import { Escolha } from '../../ui/Escolha';

/** O período da aba Evolução: a opção marcada e as datas em vigor (as últimas válidas enquanto se digita). */
export type PeriodoDaAba = PeriodoEscolhido<EscolhaDePeriodo>;

export interface PeriodoEscolhido<E extends string> {
  escolha: E | 'ESCOLHER';
  periodo: Periodo;
}

export const periodoInicial = (escolha: Exclude<EscolhaDePeriodo, 'ESCOLHER'> = PERIODO_PADRAO as '365'): PeriodoDaAba =>
  ({ escolha, periodo: periodoDaEscolha(escolha, hojeEmBrasilia()) });

/**
 * O período único da aba (22/12): vale para todos os cartões dela. "Escolher período" abre as duas datas já com o período que
 * estava valendo; enquanto o que se digita não é um período, os cartões ficam com o último válido.
 */
export function SeletorDePeriodo({ valor, aoMudar }: { valor: PeriodoDaAba; aoMudar: (p: PeriodoDaAba) => void }) {
  return <EscolhaComDatas descricao="Período da Evolução" opcoes={OPCOES_DE_PERIODO} periodoDe={periodoDaEscolha} valor={valor} aoMudar={aoMudar} testID="periodo-da-evolucao" />;
}

/** Períodos prontos mais "Escolher", que abre as duas datas (Evolução e relatório da ficha). */
export function EscolhaComDatas<E extends string>({ valor, aoMudar, opcoes, periodoDe, descricao, testID }: {
  valor: PeriodoEscolhido<E>;
  aoMudar: (p: PeriodoEscolhido<E>) => void;
  opcoes: { valor: E | 'ESCOLHER'; rotulo: string }[];
  periodoDe: (escolha: Exclude<E, 'ESCOLHER'>, hoje: string) => Periodo;
  descricao: string;
  testID?: string;
}) {
  const hoje = useHojeEmBrasilia();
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
  const escolher = (escolha: E | 'ESCOLHER') => {
    setDigitado(null);
    aoMudar(escolha === 'ESCOLHER' ? { ...valor, escolha } : { escolha, periodo: periodoDe(escolha as Exclude<E, 'ESCOLHER'>, hoje) });
  };
  return (
    <View style={estilos.raiz} testID={testID}>
      <Escolha descricao={descricao} opcoes={opcoes} valor={valor.escolha} aoMudar={escolher} />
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
