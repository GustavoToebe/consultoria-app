import { View } from 'react-native';

import { ConteudoDaMobilidade } from '../../aluno/mobilidade/ConteudoDaMobilidade';
import { SeletorPlano } from '../../aluno/SeletorPlano';
import { TelaDoAluno } from '../../aluno/TelaDoAluno';
import { TEXTO_PACOTE_RECUSADO } from '../../dominio/inicioDoAluno';
import { mobilidadeParaExibir } from '../../dominio/mobilidade';
import { useAluno } from '../../offline/AlunoProvider';
import { Cabecalho } from '../../ui/Cabecalho';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';

/**
 * Mobilidade publicada: a lista do dia e o passo a passo (`aluno/mobilidade/ConteudoDaMobilidade`). A marca grava no aparelho
 * na hora e vai para o treinador pela mesma fila das séries, então funciona sem internet. A mobilidade vem do aparelho, que
 * guarda a última vista online. Plano de outra pasta é só consulta.
 */
export default function MobilidadeAluno() {
  const { mobilidade, escolhida, pacote, pacoteRecusado, carregando, erroPacote, tentarDeNovo } = useAluno();
  const versao = mobilidadeParaExibir(mobilidade, escolhida ? { mobilidade: escolhida.planos.mobilidade } : null);
  return (
    <TelaDoAluno bordas={['top']}>
      {() => (<>
      <Cabecalho titulo="Mobilidade" voltar="/aluno/treino" />
      <SeletorPlano rotulo={null} />
      {!pacote && pacoteRecusado ? <View testID="pacote-recusado"><Alerta tom="atencao" texto={TEXTO_PACOTE_RECUSADO} /></View> : null}
      {!pacote && !pacoteRecusado && carregando ? <Esqueleto texto="Carregando a mobilidade" cartoes={2} /> : null}
      {!pacote && !pacoteRecusado && !carregando && erroPacote ? (
        <MensagemErro texto={`${textoDoErro(erroPacote)} Conecte-se uma vez para baixar a mobilidade; depois ela funciona sem internet.`} erro={erroPacote} tentarDeNovo={() => void tentarDeNovo()} />
      ) : null}
      {versao ? <ConteudoDaMobilidade versao={versao} /> : pacote ? <Vazio titulo="Sem mobilidade" texto={escolhida ? 'Este plano não tem mobilidade publicada.' : 'Seu treinador ainda não publicou a mobilidade.'} /> : null}
      </>)}
    </TelaDoAluno>
  );
}
