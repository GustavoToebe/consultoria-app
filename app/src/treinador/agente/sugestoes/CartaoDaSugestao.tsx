import { BookOpen, Check, ClipboardList, PencilLine, Undo2, type LucideIcon } from 'lucide-react-native';
import { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import type { SugestaoDoAgente } from '../../../api/tipos';
import { TITULOS_DAS_SECOES } from '../../../dominio/comoEuTrabalho';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../../tema/tokens';
import { elementoDaWeb } from '../../../ui/Balao';
import { Botao } from '../../../ui/Botao';
import { MensagemDeErro } from '../../../ui/Campo';
import { LinhaDeAcoes } from '../../../ui/LinhaDeAcoes';
import { Texto } from '../../../ui/Texto';
import { QUEBRA } from '../fontes/CartaoDaFonte';

const ICONE_DA_ORIGEM: Readonly<Record<SugestaoDoAgente['origem'], LucideIcon>> = { PLANOS: ClipboardList, AJUSTE: PencilLine, RECUSA: Undo2, FONTE: BookOpen };

interface Acoes { aoAceitar: () => void; aoEditar: () => void; aoRecusar: () => void }

/** Uma sugestão: o texto, de onde veio e, para quem grava, o que fazer com ela. */
export function CartaoDaSugestao({ sugestao: s, ocupada = null, travada = false, erro, acoes, desenho }: {
  sugestao: SugestaoDoAgente;
  /** O que está sendo enviado nesta. */
  ocupada?: 'aceitar' | 'recusar' | null;
  /** Outra está sendo enviada: uma decisão por vez. */
  travada?: boolean; erro?: string | null;
  /** Só para quem grava. */
  acoes?: Acoes;
  /** O exemplo da explicação: `botoes` só desenhados, fora do toque, do Tab e do leitor de tela. */
  desenho?: 'botoes' | 'semBotoes';
}) {
  const { cores } = useTema();
  const Icone = ICONE_DA_ORIGEM[s.origem];
  return (
    <View role={desenho ? undefined : 'listitem'} testID={desenho ? 'sugestao-de-exemplo' : undefined} style={[estilos.sugestao, desenho ? null : estilos.naGrade, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="pequeno">{TITULOS_DAS_SECOES[s.secao]}</Texto>
      <Texto style={[estilos.texto, QUEBRA]}>{s.texto}</Texto>
      <View style={estilos.motivo}>
        <View style={estilos.icone}><Icone size={16} color={cores.textoSuave} aria-hidden /></View>
        <Texto variante="suave" style={[estilos.cresce, QUEBRA]}>{s.motivo}</Texto>
      </View>
      {erro ? <MensagemDeErro erro={erro} /> : null}
      {acoes ? (
        <LinhaDeAcoes style={estilos.acoes}>
          <Botao rotulo="Aceitar" rotuloAcessivel={`Aceitar: ${s.texto}`} tipo="secundario" tamanho="pequeno" Icone={Check} carregando={ocupada === 'aceitar'} desabilitado={travada || ocupada === 'recusar'} aoTocar={acoes.aoAceitar} />
          <Botao rotulo="Editar" rotuloAcessivel={`Editar: ${s.texto}`} tipo="fantasma" tamanho="pequeno" desabilitado={travada || !!ocupada} aoTocar={acoes.aoEditar} />
          <Botao rotulo="Recusar" rotuloAcessivel={`Recusar: ${s.texto}`} tipo="fantasma" tamanho="pequeno" carregando={ocupada === 'recusar'} desabilitado={travada || ocupada === 'aceitar'} aoTocar={acoes.aoRecusar} />
        </LinhaDeAcoes>
      ) : desenho === 'botoes' ? <BotoesDesenhados /> : null}
    </View>
  );
}

const NADA = () => undefined;
function BotoesDesenhados() {
  const caixa = useRef<View>(null);
  useEffect(() => { elementoDaWeb(caixa.current)?.setAttribute('inert', ''); }, []);
  return (
    <View ref={caixa} pointerEvents="none" aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <LinhaDeAcoes>
        <Botao rotulo="Aceitar" tipo="secundario" tamanho="pequeno" Icone={Check} aoTocar={NADA} />
        <Botao rotulo="Editar" tipo="fantasma" tamanho="pequeno" aoTocar={NADA} />
        <Botao rotulo="Recusar" tipo="fantasma" tamanho="pequeno" aoTocar={NADA} />
      </LinhaDeAcoes>
    </View>
  );
}

const estilos = StyleSheet.create({
  sugestao: { gap: espaco(1), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  naGrade: { flexGrow: 1 },
  texto: { fontFamily: fontes.semi },
  motivo: { flexDirection: 'row', gap: espaco(1) },
  icone: { paddingTop: 2 },
  cresce: { flex: 1, minWidth: 0 },
  acoes: { marginTop: 'auto' },
});
