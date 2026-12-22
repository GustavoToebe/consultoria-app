import { Check, Clock } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { mascaraDaHora } from '../../dominio/agendaHorario';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { TABULAR } from './NumeroDoDia';

export interface OpcaoDeHora {
  /** O que vai para o formulário ao escolher (a hora do início ou a duração do fim). */
  valor: string;
  /** HH:MM. */
  hora: string;
  /** "1 h", "30 min, dia seguinte". */
  detalhe?: string;
}

interface Props {
  rotulo: string;
  /** O que a lista diz no título ("Início (Brasília)"). */
  titulo: string;
  /** O texto do campo (HH:MM, ou o que está sendo digitado). */
  texto: string;
  aoDigitar: (texto: string) => void;
  /** Saiu do campo (o fim confere aqui o que ficou digitado). */
  aoSair?: () => void;
  /** A lista de apoio (de 15 em 15 min). */
  opcoes: readonly OpcaoDeHora[];
  /** O `valor` da opção que é a atual (destacada e rolada para a vista). */
  atual?: string;
  aoEscolher: (valor: string) => void;
  erro?: string | null;
  /** Enter no campo (o editor salva). */
  aoEnviar?: () => void;
}

/**
 * Hora digitável (editor da Agenda, 30/11): campo com máscara HH:MM de 24 h ("0930" vira "09:30"), teclado numérico, e o
 * relógio à direita abre a lista de 15 em 15 min como apoio (nunca o único caminho). Peça local porque o `EscolhaEmFolha`
 * não deixa digitar no próprio botão e o `Campo` não tem lista; a regra do que vale é de `dominio/agendaHorario`.
 */
export function CampoDeHora({ rotulo, titulo, texto, aoDigitar, aoSair, opcoes, atual, aoEscolher, erro, aoEnviar }: Props) {
  const { cores, fatorTexto } = useTema();
  const [lista, setLista] = useState(false);
  return (
    <View style={{ width: escalar(132, fatorTexto), maxWidth: '100%' }}>
      <Campo rotulo={rotulo} valor={texto} aoMudar={(t) => aoDigitar(mascaraDaHora(t))} erro={erro} erroSemTexto placeholder="HH:MM"
        keyboardType="number-pad" inputMode="numeric" maxLength={5} numerico autoCorrect={false} onBlur={aoSair}
        onSubmitEditing={aoEnviar} returnKeyType="done"
        acao={<IconeBotao Icone={Clock} rotulo={`Escolher ${rotulo.toLowerCase()} na lista`} aoTocar={() => setLista(true)} />} />
      {lista ? (
        <Folha visivel titulo={titulo} aoFechar={() => setLista(false)}>
          <View accessibilityRole="radiogroup" accessibilityLabel={rotulo} style={estilos.lista}>
            {opcoes.length ? opcoes.map((o) => {
              const ativa = o.valor === atual;
              return (
                <Pressable key={o.valor} accessibilityRole="radio" accessibilityState={{ checked: ativa }} aria-checked={ativa}
                  accessibilityLabel={o.detalhe ? `${o.hora}, ${o.detalhe}` : o.hora}
                  onPress={() => { aoEscolher(o.valor); setLista(false); }}
                  ref={ativa ? (no) => (no as unknown as HTMLElement | null)?.scrollIntoView?.({ block: 'center' }) : undefined}
                  style={(e) => [estilos.opcao, { backgroundColor: ativa ? cores.sobre : sobre(e) ? cores.superficie2 : 'transparent', borderColor: ativa ? cores.bordaCampo : 'transparent' }]}>
                  <Texto style={[estilos.hora, TABULAR]}>{o.hora}</Texto>
                  {o.detalhe ? <Texto variante="suave" style={estilos.detalhe}>{o.detalhe}</Texto> : <View style={estilos.detalhe} />}
                  {ativa ? <Check size={18} color={cores.texto} strokeWidth={2.5} /> : null}
                </Pressable>
              );
            }) : <Texto variante="suave">Informe o início primeiro.</Texto>}
          </View>
        </Folha>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  lista: { gap: 2 },
  opcao: {
    flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
  },
  hora: { fontFamily: fontes.semi, minWidth: 52 },
  detalhe: { flex: 1 },
});
