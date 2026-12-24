import { StyleSheet, View } from 'react-native';

import type { ConfiguracaoDaGamificacao, ModoDaGamificacao, RegrasDaGamificacao } from '../../api/gamificacaoTipos';
import { resumoDeExemplo } from '../../dominio/explicacaoDaGamificacao';
import { PainelDaPatente } from '../../gamificacao/PainelDaPatente';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { Texto } from '../../ui/Texto';

/** Corpo do cartão em que a prévia fica ao lado das chaves, e aquele em que as duas chaves também ficam lado a lado. */
const PREVIA_AO_LADO = 640;
const CHAVES_LADO_A_LADO = 1100;

const RANKING: Record<ModoDaGamificacao, string> = { PERMANENTE: 'Ranking do mês', TEMPORADA: 'Ranking da temporada' };

/** As duas chaves da consultoria, gravadas ao marcar, e ao lado o Início do aluno com ou sem o cartão "Sua patente". */
export function OQueOAlunoVe({ dados, regras, salvando, falha, aoSalvar, largura }: {
  dados: ConfiguracaoDaGamificacao; regras?: RegrasDaGamificacao; salvando: boolean; falha: unknown;
  aoSalvar: (nova: ConfiguracaoDaGamificacao) => void; largura: number;
}) {
  const previaAoLado = largura >= PREVIA_AO_LADO;
  const chavesLadoALado = largura >= CHAVES_LADO_A_LADO;
  return (
    <Cartao titulo="O que o aluno vê">
      <View style={previaAoLado ? estilos.linha : estilos.pilha} {...({ dataSet: { colunasLivres: 'sim' } } as object)}>
        <View style={[estilos.pilha, previaAoLado ? estilos.chaves : null]}>
          <View style={chavesLadoALado ? estilos.linha : estilos.pilha}>
            <View style={chavesLadoALado ? estilos.metade : null}>
              <CaixaSelecao rotulo="Patentes e emblemas"
                ajuda={'Desligado, o app do aluno não mostra patente, emblema nem aviso.\nDesligou e religou? O que os alunos fizeram no período conta.'}
                marcado={dados.gamificacaoAtiva} desabilitado={salvando} aoMudar={(v) => aoSalvar({ ...dados, gamificacaoAtiva: v })} />
            </View>
            <View style={chavesLadoALado ? estilos.metade : null}>
              <CaixaSelecao rotulo={regras ? RANKING[regras.modo] : 'Ranking'}
                ajuda={dados.gamificacaoAtiva ? 'Só entre os alunos que escolherem participar.' : 'Ligue "Patentes e emblemas" para usar o ranking.'}
                marcado={dados.gamificacaoAtiva && dados.rankingAtivo} desabilitado={salvando || !dados.gamificacaoAtiva}
                aoMudar={(v) => aoSalvar({ ...dados, rankingAtivo: v })} />
            </View>
          </View>
          {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
        </View>
        {regras ? (
          <View style={previaAoLado ? estilos.metade : null}><PreviaDoInicio regras={regras} ativa={dados.gamificacaoAtiva} /></View>
        ) : null}
      </View>
    </Cartao>
  );
}

function PreviaDoInicio({ regras, ativa }: { regras: RegrasDaGamificacao; ativa: boolean }) {
  const { cores } = useTema();
  const exemplo = resumoDeExemplo(regras);
  return (
    <View testID="previa-do-inicio" role="group" aria-label="Prévia do Início do aluno" style={estilos.previa}>
      <Texto variante="pequeno">{ativa ? 'Início do aluno, com dados de exemplo' : 'Início do aluno, sem o cartão da patente'}</Texto>
      <View style={[estilos.moldura, { backgroundColor: cores.painel, borderColor: cores.divisor }]}>
        <BlocoDoInicio titulo="Treino de hoje" />
        {ativa && exemplo ? <Cartao titulo="Sua patente" nivel={3}><PainelDaPatente resumo={exemplo} /></Cartao> : null}
        <BlocoDoInicio titulo="Água de hoje" />
      </View>
    </View>
  );
}

/** Os vizinhos do cartão no Início, só com o nome: dão o lugar dele sem inventar dado. */
function BlocoDoInicio({ titulo }: { titulo: string }) {
  const { cores } = useTema();
  return (
    <View style={[estilos.vizinho, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
      <Texto variante="suave">{titulo}</Texto>
    </View>
  );
}

const estilos = StyleSheet.create({
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  pilha: { gap: espaco(2) },
  chaves: { flex: 1.3, minWidth: 0 },
  metade: { flex: 1, minWidth: 0 },
  previa: { gap: espaco(1) },
  moldura: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1.5) },
  vizinho: { borderWidth: 1, borderRadius: RAIO_CONTROLE, paddingHorizontal: espaco(2), paddingVertical: espaco(1) },
});
