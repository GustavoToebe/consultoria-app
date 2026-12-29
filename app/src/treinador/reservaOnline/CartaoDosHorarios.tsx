import { Check, ChevronDown, ChevronRight, Copy, Globe, Plus } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Switch } from '../../components/ui/switch';
import { textoDaDuracao } from '../../dominio/agendaPresencial';
import {
  DIAS_DA_SEMANA, FUSOS_DO_BRASIL, horarioDoFuso, ligarDia, MAXIMO_DE_TRECHOS, minutosDaSemana, minutosDoDia, somarTrecho, textoDoDia,
} from '../../dominio/reservaOnline';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { MensagemDeErro } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { IconeBotao } from '../../ui/IconeBotao';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TrechoDoDia } from './TrechoDoDia';
import type { ReservaOnline } from './useReservaOnline';

export interface AcoesDosHorarios { aoSalvar: () => void; aoCopiar: (dia: number) => void; aoAbrirDia: (dia: number) => void }

/**
 * A semana, um dia por linha. Com espaço (`emLinha`), os horários se editam na própria linha; sem ele, a linha abre a tela
 * do dia (`FolhaDoDia`). Sem `AGENDA_ALTERAR` só se lê.
 */
export function CartaoDosHorarios({ reserva, podeAlterar, emLinha, celular, aoSalvar, aoCopiar, aoAbrirDia }: AcoesDosHorarios & {
  reserva: ReservaOnline;
  podeAlterar: boolean;
  emLinha: boolean;
  /** No celular a aba já diz o nome, o fuso fica acima do cartão e o Salvar, preso no pé da página. */
  celular: boolean;
}) {
  const { horarios, erroAoSalvar, conflito } = reserva;
  if (!horarios) return null;
  const fusoHorario = <Fuso reserva={reserva} podeAlterar={podeAlterar} />;
  const cartao = (
    <Cartao style={estilos.cartao} titulo={celular ? undefined : 'Horários de atendimento'} acoes={celular ? undefined : fusoHorario}
      rodape={celular && podeAlterar ? null : <RodapeDeAcoes empilhar={false} status={<Resumo reserva={reserva} />}><AcoesDeSalvar reserva={reserva} aoSalvar={aoSalvar} /></RodapeDeAcoes>}>
      {conflito ? (
        <Alerta tom="atencao" titulo="A reserva online mudou em outro lugar"
          texto="O que você digitou continua aqui. “Salvar horários” grava os seus; “Descartar” mostra os que estão salvos." />
      ) : null}
      {erroAoSalvar ? <MensagemErro texto={erroAoSalvar} /> : null}
      <View>
        {DIAS_DA_SEMANA.map((nome, i) => (
          <Dia key={nome} dia={i} reserva={reserva} podeAlterar={podeAlterar} emLinha={emLinha} aoCopiar={() => aoCopiar(i)} aoAbrir={() => aoAbrirDia(i)} />
        ))}
      </View>
    </Cartao>
  );
  return celular ? <View style={estilos.comFuso}><View style={estilos.fusoFora}>{fusoHorario}</View>{cartao}</View> : cartao;
}

/** "39 h por semana" e se há algo por salvar (região viva, desde o começo na tela). */
export function Resumo({ reserva: { horarios, mudou } }: { reserva: ReservaOnline }) {
  return (
    <View role="status" aria-live="polite">
      <Texto numerico style={estilos.forte}>{`${horarios && minutosDaSemana(horarios) ? textoDaDuracao(minutosDaSemana(horarios)) : '0 h'} por semana`}</Texto>
      {mudou ? <Texto variante="pequeno">Alterações não salvas</Texto> : null}
    </View>
  );
}

/** `cheio`: no pé da página do celular, o Salvar ocupa a linha de baixo. */
export function AcoesDeSalvar({ reserva: { mudou, gravando, descartar }, aoSalvar, cheio }: { reserva: ReservaOnline; aoSalvar: () => void; cheio?: boolean }) {
  if (!mudou) return null;
  return <>
    <Botao rotulo="Descartar" tipo="fantasma" desabilitado={gravando === 'horarios'} aoTocar={descartar} />
    <Botao rotulo="Salvar horários" Icone={Check} cheio={cheio} style={cheio ? estilos.linhaInteira : undefined} carregando={gravando === 'horarios'} aoTocar={aoSalvar} />
  </>;
}

function Fuso({ reserva: { horarios, editar }, podeAlterar }: { reserva: ReservaOnline; podeAlterar: boolean }) {
  const { cores } = useTema();
  if (!horarios) return null;
  const { fuso } = horarios;
  const texto = <><Globe size={16} color={cores.textoSuave} aria-hidden /><Texto variante="suave">{horarioDoFuso(fuso)}</Texto></>;
  if (!podeAlterar) return <View style={estilos.fuso}>{texto}</View>;
  return (
    <EscolhaSuspensa rotulo="Fuso horário" semBusca valor={fuso} aoMudar={(v) => editar({ ...horarios, fuso: v })} opcoes={FUSOS_DO_BRASIL}
      gatilho={({ abrir, aberta }) => (
        <Pressable accessibilityRole="button" accessibilityLabel={`${horarioDoFuso(fuso)}. Trocar o fuso horário.`} aria-expanded={aberta} onPress={abrir}
          style={(e) => [estilos.fuso, { backgroundColor: sobre(e) || aberta ? cores.sobre : 'transparent' }]}>
          {texto}<ChevronDown size={16} color={cores.textoSuave} aria-hidden />
        </Pressable>
      )} />
  );
}

function Dia({ dia, reserva, podeAlterar, emLinha, aoCopiar, aoAbrir }: {
  dia: number; reserva: ReservaOnline; podeAlterar: boolean; emLinha: boolean; aoCopiar: () => void; aoAbrir: () => void;
}) {
  const { cores } = useTema();
  const { horarios, erros, errosNaTela, editar, conferir } = reserva;
  if (!horarios) return null;
  const { ligado, trechos } = horarios.semana[dia];
  const nome = DIAS_DA_SEMANA[dia];
  const linha = [estilos.dia, dia > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null];
  const horas = <Texto numerico cor={ligado ? undefined : 'suave'}>{textoDoDia(horarios.semana[dia])}</Texto>;
  const total = ligado ? <Texto numerico variante="suave" style={estilos.total} accessibilityLabel={`Total: ${textoDaDuracao(minutosDoDia(horarios.semana[dia]))}`}>{textoDaDuracao(minutosDoDia(horarios.semana[dia]))}</Texto> : null;
  const chave = <Switch checked={ligado} onCheckedChange={(v) => editar(ligarDia(horarios, dia, v))} accessibilityLabel={`Atender ${nome.toLowerCase()}`} />;
  const comErro = ligado ? trechos.filter((t) => erros[t.id]).map((t) => t.id) : [];

  if (!podeAlterar) {
    return <View style={linha}><Texto style={estilos.nome}>{nome}</Texto><View style={estilos.meio}>{horas}</View>{total}</View>;
  }
  if (!emLinha) {
    const alerta: ReactNode = comErro.some((id) => errosNaTela[id]) ? <MensagemDeErro erro="Confira os horários deste dia." /> : null;
    return (
      <View style={linha}>
        {chave}
        <Pressable accessibilityRole="button" accessibilityLabel={`${nome}: ${textoDoDia(horarios.semana[dia])}. Abrir.`} onPress={aoAbrir}
          style={(e) => [estilos.abrir, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
          <View style={estilos.meio}><Texto style={estilos.forte}>{nome}</Texto>{horas}{alerta}</View>
          <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
        </Pressable>
      </View>
    );
  }
  return (
    <View role="group" aria-label={nome} style={linha}>
      {chave}
      <Texto style={[estilos.nome, estilos.forte]} cor={ligado ? undefined : 'suave'}>{nome}</Texto>
      <View style={[estilos.meio, estilos.trechos]}>
        {!ligado ? horas : (
          <View style={estilos.pilulas}>
            {trechos.map((t, i) => <TrechoDoDia key={t.id} naPilula dia={dia} ordem={i} trecho={t} erro={errosNaTela[t.id]} horarios={horarios} editar={editar} conferir={conferir} />)}
            {trechos.length < MAXIMO_DE_TRECHOS ? (
              <Pressable accessibilityRole="button" accessibilityLabel={`Adicionar horário, ${nome}`} onPress={() => editar(somarTrecho(horarios, dia))}
                style={(e) => [estilos.mais, { borderColor: cores.bordaCampo, backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
                <Plus size={18} color={cores.acao} aria-hidden />
              </Pressable>
            ) : null}
          </View>
        )}
        {ligado ? trechos.map((t) => (errosNaTela[t.id] ? <MensagemDeErro key={t.id} erro={errosNaTela[t.id].mensagem} /> : null)) : null}
      </View>
      {total}
      {ligado ? (
        <View style={estilos.copiar}>
          <IconeBotao Icone={Copy} compacto rotulo={`Copiar ${nome.toLowerCase()} para outros dias`}
            aoTocar={() => (comErro.length ? conferir(comErro) : aoCopiar())} />
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  cartao: { flexGrow: 1 },
  // Numa linha que quebra, `cheio` só estica a altura; a base de 100% leva o botão para a linha de baixo, inteira.
  linhaInteira: { flexBasis: '100%' },
  comFuso: { gap: espaco(0.5) },
  fusoFora: { alignSelf: 'flex-start', paddingLeft: espaco(1) },
  forte: { fontFamily: fontes.semi },
  fuso: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), marginHorizontal: -espaco(1), borderRadius: RAIO_CONTROLE },
  dia: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingVertical: espaco(1), minHeight: ALVO_TOQUE + espaco(2) },
  nome: { width: 68 },
  meio: { flex: 1, minWidth: 0 },
  trechos: { gap: espaco(0.5) },
  pilulas: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  // Alinha o desenho do ícone (32), não o alvo (44), à borda do cartão.
  copiar: { marginHorizontal: -6 },
  mais: { width: ALVO_TOQUE, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderStyle: 'dashed', borderRadius: RAIO_CONTROLE },
  total: { textAlign: 'right', flexShrink: 0 },
  abrir: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(0.5), borderRadius: RAIO_CONTROLE },
});
