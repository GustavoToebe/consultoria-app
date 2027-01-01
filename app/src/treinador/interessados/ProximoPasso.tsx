import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

import { useHojeEmBrasilia } from '../../aluno/useDiaDeHoje';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import type { RetornoInscricao } from '../../api/inscricoesTipos';
import { ATALHOS_DO_PROXIMO, proximoRetorno } from '../../dominio/inscricoes';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { FormularioDoRetorno, type CorpoDoRetorno } from './FormularioDoRetorno';

const PERGUNTA = 'Retorno concluído. Marcar próximo?';

/**
 * Logo depois de concluir um retorno (D4), no lugar dele: marcar o próximo num toque, com o mesmo texto e o mesmo
 * responsável, abrir o formulário em "Outra data" ou dispensar. Fica até a pessoa escolher. É ela que diz que concluiu: um
 * aviso embaixo cobriria os botões no celular.
 */
export function ProximoPasso({ anterior, responsaveis, ocupado, aoMarcar, aoDispensar }: {
  anterior: RetornoInscricao;
  responsaveis: readonly ResponsavelEquipe[];
  ocupado: boolean;
  aoMarcar: (corpo: CorpoDoRetorno) => void;
  aoDispensar: () => void;
}) {
  const hoje = useHojeEmBrasilia();
  const [outraData, setOutraData] = useState(false);
  const [escolhido, setEscolhido] = useState<number | null>(null);
  // O "Concluir" que tinha o foco sumiu: na web o foco vem para cá, senão o teclado voltaria ao começo da página.
  const barra = useRef<View>(null);
  useEffect(() => {
    if (Platform.OS === 'web') barra.current?.focus();
    else AccessibilityInfo.announceForAccessibility(PERGUNTA);
  }, []);
  const proximo = (dias: number) => proximoRetorno(anterior, hoje, dias, responsaveis);
  return (
    <View ref={barra} tabIndex={-1} role="group" aria-label={PERGUNTA} style={estilos.barra}>
      <Texto variante="rotulo">{PERGUNTA}</Texto>
      {outraData ? (
        <FormularioDoRetorno inicial={{ ...proximo(0), data: null }} rotuloSalvar="Marcar" responsaveis={responsaveis} ocupado={ocupado}
          aoCancelar={() => setOutraData(false)} aoSalvar={aoMarcar} />
      ) : (
        <LinhaDeAcoes>
          {ATALHOS_DO_PROXIMO.map((a) => (
            <Botao key={a.dias} rotulo={a.rotulo} tipo="secundario" desabilitado={ocupado} carregando={ocupado && escolhido === a.dias}
              aoTocar={() => { setEscolhido(a.dias); aoMarcar(proximo(a.dias)); }} />
          ))}
          <Botao rotulo="Outra data" tipo="secundario" desabilitado={ocupado} aoTocar={() => setOutraData(true)} />
          <Botao rotulo="Dispensar" tipo="fantasma" desabilitado={ocupado} aoTocar={aoDispensar} />
        </LinhaDeAcoes>
      )}
    </View>
  );
}

const estilos = StyleSheet.create({
  barra: { gap: espaco(1), paddingTop: espaco(1) },
});
