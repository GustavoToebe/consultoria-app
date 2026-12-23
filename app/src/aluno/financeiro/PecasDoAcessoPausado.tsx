import type { ReactNode } from 'react';
import { StyleSheet, View, type TextStyle } from 'react-native';

import type { CobrancaDoAluno } from '../../api/financeiroTipos';
import { referenciaDaCobranca } from '../../dominio/financeiro';
import { centavosParaTela, dataParaTela } from '../../dominio/formatos';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../../tema/tokens';
import { ICONE_DO_SELO } from '../../treinador/iconesDosSelos';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';

/** Algarismos tabulares na fonte do app (não mono, pedido de 21/12): os valores alinham e não dançam ao recarregar. */
export const TABULAR: TextStyle = { fontFamily: fontes.semi, fontVariant: ['tabular-nums'] };

/**
 * Topo do cartão "Para liberar o acesso": o total das vencidas que seguram a pausa, grande, e a quantidade. Lido como um só
 * texto pelo leitor de tela.
 */
export function TotalParaLiberar({ totalCentavos, quantidade }: { totalCentavos: number; quantidade: string }) {
  const valor = centavosParaTela(totalCentavos);
  return (
    <View accessible accessibilityLabel={`Para liberar o acesso: ${valor}, ${quantidade}`} style={estilos.total}>
      <Texto variante="rotulo" cor="suave">Para liberar o acesso</Texto>
      <Texto variante="titulo" style={[TABULAR, estilos.valorGrande]}>{valor}</Texto>
      <Texto variante="suave">{quantidade}</Texto>
    </View>
  );
}

/**
 * Uma cobrança da tela de acesso pausado: o mês (na avulsa, a descrição), o valor tabular e o selo com o tempo relativo; a
 * data fica escrita embaixo ("Venceu em 05/10/2026"), também para quem não passa o mouse. `bloqueia` = selo vermelho; a
 * próxima é neutra (quem espera é o aluno), mesmo a da Kiwify já vencida. As ações da cobrança, quando há, vêm em `children`.
 */
export function LinhaDoAcessoPausado({ cobranca, selo, bloqueia, children }: {
  cobranca: CobrancaDoAluno;
  selo: string;
  bloqueia: boolean;
  children?: ReactNode;
}) {
  const { cores } = useTema();
  const mes = referenciaDaCobranca(cobranca);
  const valor = centavosParaTela(cobranca.valorCentavos);
  const data = `${cobranca.vencida ? 'Venceu' : 'Vence'} em ${dataParaTela(cobranca.vencimento)}`;
  return (
    <View style={[estilos.linha, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
      <View accessible accessibilityLabel={`${mes}, ${valor}, ${selo}. ${data}`} style={estilos.textos}>
        <View style={estilos.topo}>
          <Texto variante="bloco" style={estilos.mes}>{mes}</Texto>
          <Texto variante="bloco" style={TABULAR}>{valor}</Texto>
        </View>
        <View style={estilos.topo}>
          {bloqueia ? <Selo texto={selo} tipo="perigo" Icone={ICONE_DO_SELO.perigo} /> : <Selo texto={selo} pilula Icone={ICONE_DO_SELO.neutro} />}
          <Texto variante="pequeno" cor="suave">{data}</Texto>
        </View>
      </View>
      {children}
    </View>
  );
}

const estilos = StyleSheet.create({
  total: { gap: espaco(0.5) },
  valorGrande: { fontSize: 36, lineHeight: 44, letterSpacing: -0.5 },
  linha: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  textos: { gap: espaco(0.75) },
  topo: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1) },
  mes: { flexShrink: 1 },
});
