import { ChevronRight, Copy, Plus, X } from 'lucide-react-native';
import { Pressable, StyleSheet, View } from 'react-native';

import { Switch } from '../../components/ui/switch';
import { mascaraDaHora } from '../../dominio/agendaHorario';
import { horaDigitada } from '../../dominio/agendaPresencial';
import { escalar } from '../../dominio/preferencias';
import {
  DIAS_DA_SEMANA, errosDosTrechos, minutosDoDia, textoDoDia, textoDosMinutos, type DiaDeAtendimento, type TrechoDoDia,
} from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

export interface AcoesDoDia {
  alternar: () => void;
  mudar: (trecho: number, mudanca: Partial<TrechoDoDia>) => void;
  adicionar: () => void;
  remover: (trecho: number) => void;
  copiar: () => void;
}

/** O erro só aparece com os dois horários completos ou depois de tentar salvar: quem ainda digita não é interrompido. */
const completo = (t: TrechoDoDia) => t.inicio.length === 5 && t.fim.length === 5;

/** Os trechos de um dia ligado: início e fim digitáveis ("0830" vira "08:30"), tirar e acrescentar. */
export function TrechosDoDia({ nome, dia, tentou, acoes }: { nome: string; dia: DiaDeAtendimento; tentou: boolean; acoes: AcoesDoDia }) {
  const { fatorTexto } = useTema();
  const erros = errosDosTrechos(dia.trechos);
  const visiveis = dia.trechos.map((t, k) => (tentou || completo(t) ? erros[k] : null));
  const largura = escalar(76, fatorTexto);
  const campo = (t: TrechoDoDia, k: number, qual: 'inicio' | 'fim') => (
    <View style={{ width: largura }}>
      <Campo rotulo={qual === 'inicio' ? 'Início' : 'Fim'} rotuloOculto rotuloAcessivel={`${nome}, ${qual === 'inicio' ? 'início' : 'fim'} do horário ${k + 1}`}
        valor={t[qual]} aoMudar={(v) => acoes.mudar(k, { [qual]: mascaraDaHora(v) })} onBlur={() => { const hora = horaDigitada(t[qual]); if (hora && hora !== t[qual]) acoes.mudar(k, { [qual]: hora }); }}
        erro={visiveis[k]?.campo === qual ? visiveis[k].texto : null} erroSemTexto placeholder="HH:MM" keyboardType="number-pad" inputMode="numeric"
        maxLength={5} numerico centralizado autoCorrect={false} />
    </View>
  );
  const textos = [...new Set(visiveis.flatMap((e) => (e ? [e.texto] : [])))];
  return (
    <View style={estilos.trechos}>
      <View style={estilos.fila}>
        {dia.trechos.map((t, k) => (
          <View key={k} role="group" aria-label={`${nome}, horário ${k + 1}`} style={estilos.trecho}>
            {campo(t, k, 'inicio')}
            <Texto variante="suave" aria-hidden>às</Texto>
            {campo(t, k, 'fim')}
            <IconeBotao Icone={X} compacto rotulo={`Tirar ${nome}, horário ${k + 1}`} aoTocar={() => acoes.remover(k)} />
            {/* Junto do último, para nunca cair sozinho numa linha. */}
            {k === dia.trechos.length - 1 ? <IconeBotao Icone={Plus} compacto moldura rotulo={`Outro horário em ${nome}`} dica="Outro horário" aoTocar={acoes.adicionar} /> : null}
          </View>
        ))}
      </View>
      {textos.map((texto) => <MensagemDeErro key={texto} erro={texto} />)}
    </View>
  );
}

/** Uma linha por dia no computador: liga, ajusta os horários, vê o total e copia. */
export function LinhaDoDia({ indice, dia, tentou, primeira, acoes }: { indice: number; dia: DiaDeAtendimento; tentou: boolean; primeira: boolean; acoes: AcoesDoDia }) {
  const { cores } = useTema();
  const nome = DIAS_DA_SEMANA[indice];
  return (
    <View testID={`dia-${indice + 1}`} style={[estilos.linha, primeira ? null : { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
      <View style={estilos.quem}>
        <Switch checked={dia.ligado} onCheckedChange={acoes.alternar} accessibilityLabel={`Atende: ${nome}`} />
        <Texto style={{ fontFamily: fontes.semi }} cor={dia.ligado ? cores.texto : 'suave'}>{nome}</Texto>
      </View>
      {dia.ligado ? <TrechosDoDia nome={nome} dia={dia} tentou={tentou} acoes={acoes} />
        : <View style={estilos.trechos}><Texto variante="suave" style={estilos.naoAtende}>Não atende</Texto></View>}
      {dia.ligado ? (
        <View style={estilos.fim}>
          <Texto variante="suave" numerico accessibilityLabel={`Total de ${nome}: ${textoDosMinutos(minutosDoDia(dia))}`}>{textoDosMinutos(minutosDoDia(dia))}</Texto>
          <IconeBotao Icone={Copy} compacto rotulo={`Copiar ${nome} para outros dias`} dica="Copiar para outros dias" aoTocar={acoes.copiar} />
        </View>
      ) : null}
    </View>
  );
}

/** No celular: o dia e os horários em texto; tocar abre a folha do dia. */
export function LinhaResumidaDoDia({ indice, dia, primeira, comProblema, aoAlternar, aoAbrir }: {
  indice: number; dia: DiaDeAtendimento; primeira: boolean; comProblema: boolean; aoAlternar: () => void; aoAbrir: () => void;
}) {
  const { cores } = useTema();
  const nome = DIAS_DA_SEMANA[indice];
  const textos = (
    <View style={estilos.resumo}>
      <Texto style={{ fontFamily: fontes.semi }} cor={dia.ligado ? cores.texto : 'suave'}>{nome}</Texto>
      <Texto variante="suave" numerico cor={comProblema ? cores.perigo : undefined}>{comProblema ? 'Confira os horários' : textoDoDia(dia)}</Texto>
    </View>
  );
  return (
    <View testID={`dia-${indice + 1}`} style={[estilos.linhaDoCelular, primeira ? null : { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
      <Switch checked={dia.ligado} onCheckedChange={aoAlternar} accessibilityLabel={`Atende: ${nome}`} />
      {dia.ligado ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Ajustar ${nome}: ${textoDoDia(dia)}`} onPress={aoAbrir}
          style={(estado) => [estilos.abrir, sobre(estado) ? { backgroundColor: cores.sobre } : null]}>
          {textos}
          <ChevronRight size={18} color={cores.textoSuave} />
        </Pressable>
      ) : <View style={estilos.abrir}>{textos}</View>}
    </View>
  );
}

/** O miolo da folha do dia no celular. */
export function EditorDoDia({ indice, dia, tentou, acoes }: { indice: number; dia: DiaDeAtendimento; tentou: boolean; acoes: AcoesDoDia }) {
  return (
    <View style={estilos.editor}>
      <TrechosDoDia nome={DIAS_DA_SEMANA[indice]} dia={dia} tentou={tentou} acoes={acoes} />
      <Botao rotulo="Copiar para outros dias" tipo="secundario" Icone={Copy} aoTocar={acoes.copiar} />
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(2), rowGap: espaco(0.5), paddingVertical: espaco(1.25) },
  quem: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), width: 140, minHeight: ALVO_TOQUE },
  trechos: { flexGrow: 1, flexShrink: 1, flexBasis: 270, minWidth: 0, gap: espaco(0.5) },
  fila: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1), rowGap: espaco(1) },
  trecho: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  naoAtende: { minHeight: ALVO_TOQUE, lineHeight: ALVO_TOQUE },
  fim: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5), minHeight: ALVO_TOQUE, marginLeft: 'auto' },
  linhaDoCelular: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(0.5) },
  abrir: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 56, paddingHorizontal: espaco(0.5), borderRadius: RAIO_CONTROLE },
  resumo: { flex: 1, minWidth: 0, gap: 2 },
  editor: { gap: espaco(3), alignItems: 'flex-start' },
});
