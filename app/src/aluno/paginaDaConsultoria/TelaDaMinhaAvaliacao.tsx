import { PowerOff, WifiOff } from 'lucide-react-native';

import { minhaAvaliacao } from '../../api/paginaDaConsultoria';
import { recursoDesligado, TEXTO_DO_DESLIGADO } from '../../dominio/paginaDaConsultoria';
import { useAluno } from '../../offline/AlunoProvider';
import { useSessao } from '../../sessao/SessaoProvider';
import { LARGURA_LEITURA_DO_ALUNO } from '../../tema/tokens';
import { Cabecalho } from '../../ui/Cabecalho';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { codigoApi, textoDoErro } from '../../ui/erros';
import { useCarregar } from '../../ui/useCarregar';
import { BlocoDaAvaliacao } from './BlocoDaAvaliacao';
import { BlocoDasFotos } from './BlocoDasFotos';
import { RetirarSemLer } from './RetirarDaPagina';

/**
 * `/aluno/avaliacao`: o que o aluno deixa aparecer na página pública da consultoria. Só online, nada no aparelho. A avaliação e as
 * fotos têm envio próprio, e retirar funciona mesmo quando a leitura falha.
 */
export function TelaDaMinhaAvaliacao() {
  const { online } = useAluno();
  const { usuario } = useSessao();
  const carga = useCarregar(online && usuario ? `minha-avaliacao:${usuario.id}` : null, minhaAvaliacao);
  const { dados } = carga;
  return (
    <Tela largura={LARGURA_LEITURA_DO_ALUNO} bordas={['top']}>
      <Cabecalho titulo="Página da consultoria" voltar="/aluno/conta" />
      {dados ? (
        <>
          <Texto variante="suave">
            {dados.paginaPublicada ? 'Você decide o que aparece sobre você na página pública da sua consultoria. Dá para mudar ou retirar quando quiser.'
              : 'A sua consultoria ainda não tem página pública. O que você salvar aqui só aparece quando ela publicar.'}
          </Texto>
          <BlocoDaAvaliacao dados={dados} aoMudar={carga.definir} />
          <BlocoDasFotos dados={dados} aoMudar={carga.definir} />
        </>
      ) : !online ? (
        <Vazio Icone={WifiOff} titulo="Sem internet" texto="Conecte-se para avaliar a consultoria ou mudar a autorização das fotos." />
      ) : carga.erro ? (
        <>
          {recursoDesligado(codigoApi(carga.erro)) ? <Vazio Icone={PowerOff} {...TEXTO_DO_DESLIGADO} />
            : <MensagemErro texto={textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} />}
          <RetirarSemLer aoRetirar={carga.recarregar} />
        </>
      ) : <Esqueleto texto="Carregando a sua avaliação" />}
    </Tela>
  );
}
