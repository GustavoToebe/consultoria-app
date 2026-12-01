import { useRef, type Ref } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { COMENTARIO_MAXIMO } from '../../dominio/conclusaoDoTreino';
import { inteiroComMilhar } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { EscalaDeNota } from '../../ui/EscalaDeNota';
import { ContadorDeCaracteres } from '../../treinador/dieta/ContadorDeCaracteres';

const ID_DO_CONTADOR = 'salvar-treino-contador';

interface Props {
  comentario: string;
  esforco: number | null;
  erros: { comentario?: string; esforco?: string };
  refComentario?: Ref<TextInput>;
  aoMudarComentario: (texto: string) => void;
  aoMudarEsforco: (valor: number | null) => void;
}

/**
 * "Como foi o seu treino?": o comentário que o treinador lê (até 1.000, com contador; dado do aluno, nunca em log ou aviso)
 * e o esforço da sessão de 0 a 10 no deslizante (rodada 2 do APK, 01/12), opcional: sem tocar fica sem nota, e "Limpar"
 * volta a ficar sem nota (como a pergunta opcional do questionário).
 */
export function ComentarioEEsforco({ comentario, esforco, erros, refComentario, aoMudarComentario, aoMudarEsforco }: Props) {
  const faixa = useRef<View>(null);
  // O "Limpar" some com a nota: o foco volta à faixa em vez de cair no começo da página.
  const limpar = () => {
    aoMudarEsforco(null);
    faixa.current?.focus?.();
  };
  return (
    <View style={estilos.bloco}>
      <View style={estilos.campo}>
        <Campo ref={refComentario} rotulo="Comentário (opcional)" valor={comentario} aoMudar={aoMudarComentario} linhas={4}
          maxLength={COMENTARIO_MAXIMO} erro={erros.comentario}
          ajudaForaDoCampo={{ id: ID_DO_CONTADOR, texto: `Até ${inteiroComMilhar(COMENTARIO_MAXIMO)} caracteres.` }} />
        <ContadorDeCaracteres usados={comentario.length} maximo={COMENTARIO_MAXIMO} nativeID={ID_DO_CONTADOR} />
      </View>
      <View style={estilos.campo}>
        <EscalaDeNota ref={faixa} rotulo="Esforço da sessão (opcional)" valor={esforco} aoMudar={aoMudarEsforco} minimo={0} maximo={10}
          rotuloMinimo="muito leve" rotuloMaximo="máximo" />
        {esforco !== null ? (
          <View style={estilos.limpar}>
            <Botao tipo="fantasma" rotulo="Limpar" rotuloAcessivel="Limpar esforço da sessão" aoTocar={limpar} />
          </View>
        ) : null}
        {erros.esforco ? <MensagemDeErro erro={erros.esforco} /> : null}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(3) },
  campo: { gap: espaco(0.5) },
  limpar: { alignItems: 'flex-start' },
});
