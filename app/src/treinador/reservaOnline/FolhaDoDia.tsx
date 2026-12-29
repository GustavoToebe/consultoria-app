import { Check, ChevronRight, Copy, Plus } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { textoDaDuracao } from '../../dominio/agendaPresencial';
import { DIAS_DA_SEMANA, ligarDia, MAXIMO_DE_TRECHOS, minutosDoDia, somarTrecho } from '../../dominio/reservaOnline';
import { Switch } from '../../components/ui/switch';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TrechoDoDia } from './TrechoDoDia';
import type { ReservaOnline } from './useReservaOnline';

/** O dia aberto, no celular em tela cheia. Mexe no mesmo rascunho da semana: "Pronto" volta, e quem grava é o "Salvar horários". */
export function FolhaDoDia({ dia, reserva, aoCopiar, aoFechar }: { dia: number; reserva: ReservaOnline; aoCopiar: () => void; aoFechar: () => void }) {
  const { cores } = useTema();
  const { horarios, erros, errosNaTela, editar, conferir } = reserva;
  if (!horarios) return null;
  const { ligado, trechos } = horarios.semana[dia];
  const nome = DIAS_DA_SEMANA[dia];
  const comErro = ligado ? trechos.filter((t) => erros[t.id]).map((t) => t.id) : [];
  const pronto = () => { if (comErro.length) conferir(comErro); else aoFechar(); };
  return (
    <Folha visivel titulo={nome} aoFechar={aoFechar} telaCheiaNoCelular
      acaoNoTopo={<Switch checked={ligado} onCheckedChange={(v) => editar(ligarDia(horarios, dia, v))} accessibilityLabel={`Atender ${nome.toLowerCase()}`} />}
      statusDoRodape={<View role="status" style={estilos.total}><Texto variante="suave">Total do dia</Texto><Texto numerico style={estilos.forte}>{textoDaDuracao(minutosDoDia(horarios.semana[dia]))}</Texto></View>}
      rodape={<Botao rotulo="Pronto" Icone={Check} aoTocar={pronto} />}>
      {!ligado ? <Texto variante="suave">{`Não atende ${dia < 5 ? 'na' : 'no'} ${nome.toLowerCase()}. Ligue o dia no topo para escolher os horários.`}</Texto> : (
        <>
          {trechos.map((t, i) => <TrechoDoDia key={t.id} dia={dia} ordem={i} trecho={t} erro={errosNaTela[t.id]} horarios={horarios} editar={editar} conferir={conferir} />)}
          {trechos.length < MAXIMO_DE_TRECHOS ? (
            <Pressable accessibilityRole="button" accessibilityLabel="Outro horário" onPress={() => editar(somarTrecho(horarios, dia))}
              style={(e) => [estilos.outro, { borderColor: cores.bordaCampo, backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
              <Plus size={18} color={cores.acao} aria-hidden /><Texto style={estilos.forte}>Outro horário</Texto>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="button" accessibilityLabel="Copiar para outros dias" onPress={() => (comErro.length ? conferir(comErro) : aoCopiar())}
            style={(e) => [estilos.copiar, { borderColor: cores.borda, backgroundColor: sobre(e) ? cores.sobre : cores.superficie2 }]}>
            <Copy size={18} color={cores.textoSuave} aria-hidden />
            <View style={estilos.textos}><Texto style={estilos.forte}>Copiar para outros dias</Texto><Texto variante="pequeno">Seg a sex, ou escolha os dias</Texto></View>
            <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
          </Pressable>
        </>
      )}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  total: { flexDirection: 'row', alignItems: 'baseline', gap: espaco(1), justifyContent: 'space-between' },
  forte: { fontFamily: fontes.semi },
  outro: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE },
  copiar: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textos: { flex: 1 },
});
