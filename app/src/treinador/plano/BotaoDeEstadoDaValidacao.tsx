import { CircleCheck, TriangleAlert } from 'lucide-react-native';
import { useRef } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, type View } from 'react-native';

import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, misturar, RAIO_CONTROLE } from '../../tema/tokens';
import { DicaEscura, useDicaDePassar } from '../../ui/Balao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

export type FormaDaValidacao = 'inteira' | 'curta' | 'icone';

interface Props {
  /** O estado em poucas palavras: "Pronto para publicar", "Sem pendências", "2 problemas para publicar", "1 ponto para revisar". */
  texto: string;
  /** Sem pendência: verde com o ✓. Com pendência: âmbar com o alerta (o vermelho fica no campo). */
  pronto: boolean;
  /** Nome acessível: o estado e o que o toque faz ("… · Validar · Ir à primeira pendência"). */
  rotuloAcessivel: string;
  /** Validando no servidor: o spinner no lugar do ícone e o toque não repete. */
  validando?: boolean;
  /** O toque (quem monta decide: validar e, com pendência, ir à primeira). */
  aoTocar: () => void;
  /** Na barra do editor (21/12): `curta` diz só "Validar" no tom do estado e `icone`, nem isso; o texto vai na dica (mouse e foco) e no nome. */
  forma?: FormaDaValidacao;
}

/**
 * Botão de estado da validação dos editores (09/12, generalizado em 10/12): fica ao lado do "Salvar" e do "Publicar", com
 * a altura, o raio, o recuo e a borda do `Botao`, no tom do estado (`sucessoSuave`/`sucesso` ou `atencaoSuave`/`atencao`,
 * contorno a 70% e cheio ao passar). Só o desenho: o texto e o toque vêm de quem monta (no treino,
 * `ContadoresDoTreino.BotaoDaValidacao`, com `resumoDasPendencias` e o "ir à primeira pendência").
 */
export function BotaoDeEstadoDaValidacao({ texto, pronto, rotuloAcessivel, validando = false, aoTocar, forma = 'inteira' }: Props) {
  const { cores } = useTema();
  const cor = pronto ? cores.sucesso : cores.atencao;
  const fundo = pronto ? cores.sucessoSuave : cores.atencaoSuave;
  const alvo = useRef<View>(null);
  const dica = useDicaDePassar(forma !== 'inteira');
  const Icone = pronto ? CircleCheck : TriangleAlert;
  return (
    <>
    <Pressable ref={alvo} accessibilityRole="button" accessibilityLabel={rotuloAcessivel} accessibilityState={{ busy: validando }} testID="botao-da-validacao"
      onPress={() => { if (!validando) aoTocar(); }}
      {...(forma !== 'inteira' ? { onHoverIn: dica.entrar, onHoverOut: dica.sair, onFocus: dica.focar, onBlur: dica.desfocar, dataSet: { dica: 'passar' } } as object : null)}
      style={(e) => [estilos.botao, forma === 'icone' ? estilos.icone : null, { backgroundColor: fundo, borderColor: sobre(e) ? cor : misturar(fundo, cor, 0.7) }]}>
      {validando ? <ActivityIndicator size="small" color={cor} /> : <Icone size={18} color={cor} strokeWidth={2} aria-hidden />}
      {forma === 'icone' ? null : <Texto numberOfLines={2} style={[estilos.rotulo, { color: cor }]}>{forma === 'curta' ? 'Validar' : texto}</Texto>}
    </Pressable>
    {forma !== 'inteira' && dica.aberta ? <DicaEscura ancora={alvo} texto={texto} alinhar="centro" aoEntrar={dica.ficar} aoSair={dica.sair} /> : null}
    </>
  );
}

const estilos = StyleSheet.create({
  botao: {
    maxWidth: '100%', minHeight: ALVO_TOQUE, flexDirection: 'row', alignItems: 'center', gap: espaco(1),
    paddingHorizontal: espaco(2), paddingVertical: espaco(0.75), borderRadius: RAIO_CONTROLE, borderWidth: 1,
  },
  icone: { width: ALVO_TOQUE, paddingHorizontal: 0, justifyContent: 'center' },
  rotulo: { fontFamily: fontes.semi, fontSize: 15, flexShrink: 1 },
});
