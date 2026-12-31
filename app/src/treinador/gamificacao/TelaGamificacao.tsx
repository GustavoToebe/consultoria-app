import { useState } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { alterarConfiguracaoDaGamificacao, obterConfiguracaoDaGamificacao, obterRegrasDaGamificacao } from '../../api/gamificacao';
import type { ConfiguracaoDaGamificacao } from '../../api/gamificacaoTipos';
import { CartaoDasPatentes } from '../../gamificacao/explicacao/CartaoDasPatentes';
import { CartaoDaSequencia, CartaoDaTemporada, CartaoDoRanking, CartaoDoXp } from '../../gamificacao/explicacao/CartoesDasRegras';
import { espaco, LARGURA_LISTA, LARGURA_MENU_LATERAL } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Cabecalho } from '../../ui/Cabecalho';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { Tela } from '../../ui/Tela';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { CartaoDosEmblemas } from './CartaoDosEmblemas';
import { EstilosDoElo } from './EstilosDoElo';
import { OQueOAlunoVe } from './OQueOAlunoVe';

/** Área útil em que a explicação abre em duas colunas (os oito elos ainda cabem em linha na metade). */
const DUAS_COLUNAS = 1240;
const VAO = espaco(3);

/**
 * Configurações › Gamificação: as chaves da consultoria (gravadas ao marcar), com a prévia do aluno e os estilos do elo, e a explicação das
 * regras, que continua com a gamificação desligada. Exige `COMUNIDADE_MODERAR`. Todo número vem da API, e o `modo` dela
 * escolhe a regra inteira (permanente ou da temporada).
 */
export function TelaGamificacao() {
  return (
    <Tela largura={LARGURA_LISTA} bordas={['top']}>
      <Cabecalho titulo="Gamificação" descricao="Elos, emblemas e o ranking que os seus alunos veem no app." />
      <Conteudo />
    </Tela>
  );
}

/** Dentro da `Tela`, que é quem mede a área: o arranjo sai dela já no primeiro desenho, sem saltar de coluna. */
function Conteudo() {
  const chaves = useCarregar('gamificacao-da-consultoria', () => obterConfiguracaoDaGamificacao());
  const regras = useCarregar('regras-da-gamificacao', () => obterRegrasDaGamificacao());
  const { avisar } = useAviso();
  const [salvando, setSalvando] = useState(false);
  /** O erro aparece no cartão da chave que o causou. */
  const [falha, setFalha] = useState<{ cartao: 'chaves' | 'estilos'; erro: unknown } | null>(null);
  const area = useAreaDaTela().largura;
  // O recuo e o contorno do `Cartao`.
  const recuo = 2 * espaco(useWindowDimensions().width >= LARGURA_MENU_LATERAL ? 2.5 : 2) + 2;

  const salvar = async (cartao: 'chaves' | 'estilos', nova: ConfiguracaoDaGamificacao) => {
    setSalvando(true);
    setFalha(null);
    try {
      // Ausente no pedido, a API deixa os estilos como estão: ligar uma chave não desfaz a escolha feita noutra tela.
      chaves.definir(await alterarConfiguracaoDaGamificacao(cartao === 'chaves' ? { ...nova, estilosDoElo: undefined } : nova));
      avisar('Gamificação salva', 'sucesso');
    } catch (erro) {
      setFalha({ cartao, erro });
    } finally {
      setSalvando(false);
    }
  };

  const topo = () => {
    if (chaves.dados && area) {
      return (
        <>
          <OQueOAlunoVe dados={chaves.dados} modo={regras.dados?.modo} semNascimento={regras.dados?.semDataDeNascimento} salvando={salvando} falha={falha?.cartao === 'chaves' ? falha.erro : null} aoSalvar={(v) => void salvar('chaves', v)} largura={area - recuo} />
          {chaves.dados.estilosDoElo ? <EstilosDoElo dados={chaves.dados} salvando={salvando} falha={falha?.cartao === 'estilos' ? falha.erro : null} aoSalvar={(v) => void salvar('estilos', v)} largura={area - recuo} /> : null}
        </>
      );
    }
    return chaves.erro
      ? <MensagemErro texto={textoDoErro(chaves.erro)} erro={chaves.erro} tentarDeNovo={chaves.recarregar} />
      : <Esqueleto texto="Carregando a gamificação" cartoes={1} />;
  };

  const explicacao = () => {
    const r = regras.dados;
    if (!r || !area) {
      return regras.erro
        ? <MensagemErro texto={textoDoErro(regras.erro)} erro={regras.erro} tentarDeNovo={regras.recarregar} />
        : <Esqueleto texto="Carregando as regras" cartoes={3} />;
    }
    const duas = area >= DUAS_COLUNAS;
    const largura = (duas ? (area - VAO) / 2 : area) - recuo;
    const semRanking = !!chaves.dados && !(chaves.dados.gamificacaoAtiva && chaves.dados.rankingAtivo);
    const temporada = <CartaoDaTemporada regras={r} leitor="equipe" largura={largura} />;
    const patentes = <CartaoDasPatentes regras={r} largura={largura} comLinkDaLista={!!chaves.dados?.gamificacaoAtiva} />;
    const xp = <CartaoDoXp regras={r} />;
    const sequencia = <CartaoDaSequencia regras={r} leitor="equipe" largura={largura} />;
    const emblemas = <CartaoDosEmblemas emblemas={r.emblemas} modo={r.modo} />;
    const ranking = <CartaoDoRanking regras={r} leitor="equipe" largura={largura} desligado={semRanking} />;
    if (!duas) return <View style={estilos.coluna}>{temporada}{patentes}{xp}{sequencia}{emblemas}{ranking}</View>;
    // Coluna fixa por cartão: abrir um elo ou uma família nunca troca ninguém de lado.
    return (
      <View style={estilos.colunas} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
        <View testID="gamificacao-coluna-1" style={[estilos.coluna, estilos.metade]}>{patentes}{emblemas}</View>
        <View testID="gamificacao-coluna-2" style={[estilos.coluna, estilos.metade]}>{temporada}{xp}{sequencia}{ranking}</View>
      </View>
    );
  };

  return <>{topo()}{explicacao()}</>;
}

const estilos = StyleSheet.create({
  colunas: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO },
  coluna: { gap: VAO },
  metade: { flex: 1, minWidth: 0 },
});
