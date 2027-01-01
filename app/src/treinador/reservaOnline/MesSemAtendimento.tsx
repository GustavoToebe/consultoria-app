import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ExcecaoDeAtendimento } from '../../api/reserva';
import { semanasDoMes } from '../../dominio/agendaCalendario';
import { dataParaTela, diaDaSemanaIso, somarDias } from '../../dominio/formatos';
import { outroMes, tituloDoMes } from '../../dominio/mapaDeTreinos';
import { excecaoNoDia } from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { DiaDaGrade, MesEmGrade } from '../../ui/MesEmGrade';

/** Até onde o calendário anda. */
const ANOS_A_FRENTE = 3;

/**
 * O mês com os dias sem atendimento numa faixa contínua (a situação também vai no nome de cada dia). Com `aoEscolher`, é o
 * da folha "Dias sem atendimento": o dia de hoje em diante pode ser tocado. `diasQueAtende` (1 a 7) apaga os outros.
 */
export function MesSemAtendimento({ mes, aoMudarMes, hoje, marcados, escolhido, diasQueAtende, aoEscolher }: {
  /** `AAAA-MM`. */
  mes: string;
  aoMudarMes: (mes: string) => void;
  hoje: string;
  marcados: readonly ExcecaoDeAtendimento[];
  escolhido?: ExcecaoDeAtendimento | null;
  diasQueAtende?: ReadonlySet<number>;
  aoEscolher?: (dia: string) => void;
}) {
  const { cores } = useTema();
  /** Onde as setas do teclado pararam. */
  const [cursor, setCursor] = useState<string | null>(null);
  const limites = { primeiro: hoje.slice(0, 7), ultimo: `${Number(hoje.slice(0, 4)) + ANOS_A_FRENTE}-12` };
  const anterior = outroMes(mes, -1, limites);
  const proximo = outroMes(mes, 1, limites);
  const titulo = tituloDoMes(mes);
  const irPara = (m: string) => { aoMudarMes(m); setCursor(null); };
  const andar = (salto: number) => {
    const alvo = cursor ? somarDias(cursor, salto) : mes === limites.primeiro ? hoje : `${mes}-01`;
    if (alvo < hoje || alvo.slice(0, 7) > limites.ultimo) return;
    aoMudarMes(alvo.slice(0, 7));
    setCursor(alvo);
  };
  const semanas = semanasDoMes(`${mes}-01`, hoje).map((s) => s.map((d) => (d.doMes ? d : null))).filter((s) => s.some(Boolean));
  return (
    <MesEmGrade titulo={titulo} rotulo={`Dias sem atendimento: ${titulo}${cursor ? `. ${dataParaTela(cursor)}` : ''}`} semanas={semanas}
      aoAnterior={anterior ? () => irPara(anterior) : undefined} aoProximo={proximo ? () => irPara(proximo) : undefined}
      motivoAnterior="Os dias que já passaram não aparecem." motivoProximo={`O calendário vai até ${tituloDoMes(limites.ultimo).toLowerCase()}.`}
      aoAndar={andar} aoEscolher={aoEscolher ? () => { if (cursor) aoEscolher(cursor); } : undefined}
      desenharDia={({ data, dia, hoje: ehHoje }) => {
        const passou = data < hoje;
        const novo = !!escolhido && excecaoNoDia([escolhido], data);
        const marcado = !passou && excecaoNoDia(marcados, data);
        const naFaixa = (d: string) => d.slice(0, 7) === mes && d >= hoje && (novo ? excecaoNoDia([escolhido], d) : excecaoNoDia(marcados, d));
        const semana = diaDaSemanaIso(data);
        const nome = [dataParaTela(data), ehHoje ? 'hoje' : null, novo ? 'escolhido' : null, marcado ? 'sem atendimento' : null].filter(Boolean).join(', ');
        return (
          <View style={estilos.casa}>
            {novo || marcado ? (
              <View aria-hidden style={[estilos.faixa, { backgroundColor: novo ? cores.sobre : cores.atencaoSuave, borderColor: novo ? cores.bordaCampo : cores.atencaoSuave },
                semana > 1 && naFaixa(somarDias(data, -1)) ? estilos.seguidoAntes : null, semana < 7 && naFaixa(somarDias(data, 1)) ? estilos.seguidoDepois : null]} />
            ) : null}
            <DiaDaGrade dia={dia} rotulo={nome} hoje={ehHoje} selecionado={false} contorno={cursor === data ? cores.anelFoco : undefined} sinal={<></>}
              corDoNumero={novo ? cores.texto : marcado ? cores.atencao : passou || (diasQueAtende && !diasQueAtende.has(semana)) ? cores.textoSuave : cores.texto}
              aoTocar={aoEscolher && !passou ? () => { setCursor(null); aoEscolher(data); } : undefined} />
          </View>
        );
      }} />
  );
}

const RAIO_DA_FAIXA = 18;
const estilos = StyleSheet.create({
  casa: { flex: 1, minWidth: 0, flexDirection: 'row' },
  faixa: { position: 'absolute', left: 0, right: 0, top: espaco(0.5), bottom: espaco(0.5), borderWidth: 1, borderRadius: RAIO_DA_FAIXA },
  seguidoAntes: { borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeftWidth: 0 },
  seguidoDepois: { borderTopRightRadius: 0, borderBottomRightRadius: 0, borderRightWidth: 0 },
});
