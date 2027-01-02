import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { definirFeedbackEmPost, feedbackEmPost } from '../api/rotas';
import { espaco } from '../tema/tokens';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { Cartao } from '../ui/Cartao';
import { erroDeConexao, textoDoErro } from '../ui/erros';
import { MensagemErro } from '../ui/Estados';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Texto } from '../ui/Texto';
import { useCarregar } from '../ui/useCarregar';
import { TITULO_DO_USO_DO_FEEDBACK } from './CartaoUsoDeImagem';

/**
 * Acesso pausado, encerrado ou com o contrato vencido: o aluno não abre a Conta, mas retira o uso do que escreveu (item 45) num
 * toque, como desligaria lá. Autorizar, não. Sem autorização dada, não aparece; sem conseguir ler, retirar continua à mão.
 */
export function RetiradaDoFeedback({ usuarioId }: { usuarioId: string | undefined }) {
  const carga = useCarregar(usuarioId ? `retirada-do-feedback:${usuarioId}` : null, feedbackEmPost);
  const { avisar } = useAviso();
  const [retirando, setRetirando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);
  if (erroDeConexao(carga.erro) || !(carga.erro || carga.dados?.autorizadoEm)) return null;
  const retirar = () => {
    setRetirando(true);
    setFalha(null);
    definirFeedbackEmPost(false).then((d) => { carga.definir(d); avisar('Autorização retirada.', 'sucesso'); }, setFalha).finally(() => setRetirando(false));
  };
  return (
    <Cartao titulo={TITULO_DO_USO_DO_FEEDBACK}>
      <View style={estilos.partes}>
        <Texto variante="suave">
          {carga.dados ? 'A consultoria pode usar em posts o que você escreveu nas atualizações. Você pode retirar quando quiser.'
            : 'Se você autorizou a consultoria a usar em posts o que escreveu, pode retirar por aqui mesmo assim.'}
        </Texto>
        {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
        <LinhaDeAcoes><Botao rotulo="Retirar autorização" rotuloAcessivel="Retirar autorização do que você escreve" tipo="secundario" carregando={retirando} aoTocar={retirar} /></LinhaDeAcoes>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({ partes: { gap: espaco(1.5) } });
