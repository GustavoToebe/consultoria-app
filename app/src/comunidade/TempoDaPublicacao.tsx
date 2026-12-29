import { useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, type View } from 'react-native';

import { useHojeEmBrasilia } from '../aluno/useDiaDeHoje';
import { tempoDaPublicacao } from '../dominio/publicacoesDoMural';
import { DicaEscura, useDicaDePassar } from '../ui/Balao';
import { Texto } from '../ui/Texto';

/**
 * "há 4 dias", com a data e a hora completas na dica (mouse em cima ou foco, na web) e no nome lido pelo leitor de tela. No
 * celular não há dica de passar: o toque troca um pelo outro.
 */
export function TempoDaPublicacao({ criadoEm }: { criadoEm: string }) {
  const web = Platform.OS === 'web';
  const ancora = useRef<View>(null);
  const dica = useDicaDePassar(web);
  const [completo, setCompleto] = useState(false);
  // Só o dia conta no texto relativo: o meio-dia de hoje em Brasília redesenha na virada, e não a cada minuto.
  const tempo = tempoDaPublicacao(criadoEm, new Date(`${useHojeEmBrasilia()}T12:00:00-03:00`));
  if (!tempo.relativo) return null;
  return (
    <>
      <Pressable ref={ancora} focusable accessibilityRole="text" accessibilityLabel={`${tempo.relativo}, ${tempo.completo}`}
        onPress={web ? undefined : () => setCompleto((c) => !c)} onHoverIn={dica.entrar} onHoverOut={dica.sair} onFocus={dica.focar} onBlur={dica.desfocar}
        style={web ? estilos.semMao : undefined}>
        <Texto variante="pequeno">{completo ? tempo.completo : tempo.relativo}</Texto>
      </Pressable>
      {dica.aberta ? <DicaEscura ancora={ancora} texto={tempo.completo} aoEntrar={dica.ficar} aoSair={dica.sair} /> : null}
    </>
  );
}

const estilos = StyleSheet.create({
  // Não é botão na web: só mostra a dica.
  semMao: { cursor: 'auto', borderRadius: 4 },
});
