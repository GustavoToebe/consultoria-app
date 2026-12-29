import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConfiguracaoDaGamificacao, ModoDaGamificacao } from '../../api/gamificacaoTipos';
import { EXEMPLO_DA_PATENTE, exemploDoRanking, EXEMPLO_DOS_EMBLEMAS, textoDosAlunos } from '../../dominio/explicacaoDaGamificacao';
import { LISTA_SEM_NASCIMENTO } from '../../dominio/filtrosDeAlunos';
import { nomeDaPatente, textoDoXp } from '../../dominio/gamificacao';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Cartao } from '../../ui/Cartao';
import { Divisor } from '../../ui/Divisor';
import { Emblema } from '../../ui/Emblema';
import { textoDoErro } from '../../ui/erros';
import { MensagemErro } from '../../ui/Estados';
import { LinkTexto } from '../../ui/LinkTexto';
import { Patente } from '../../ui/Patente';
import { Texto } from '../../ui/Texto';

/** Corpo do cartão em que os dois ficam lado a lado, no tamanho de texto padrão. */
const LADO_A_LADO = 640;
/** Largura de cada cartão em que as frases e o motivo cabem numa linha. */
const FRASE_NUMA_LINHA = 440;

const RANKING: Record<ModoDaGamificacao, string> = { PERMANENTE: 'Ranking da pré-temporada', TEMPORADA: 'Ranking da temporada' };

/**
 * As duas chaves da consultoria, gravadas ao marcar, cada uma no seu cartão com um exemplo fixo do que o aluno vê. Sem o `modo`
 * (regras carregando ou com falha), o exemplo sai sem XP: não se sabe qual das duas regras vale.
 */
export function OQueOAlunoVe({ dados, modo, semNascimento, salvando, falha, aoSalvar, largura }: {
  dados: ConfiguracaoDaGamificacao; modo?: ModoDaGamificacao; salvando: boolean; falha: unknown;
  /** Alunos ativos sem data de nascimento, que por isso ficam fora do ranking; zero ou nulo, a linha não existe. */
  semNascimento?: number | null;
  aoSalvar: (nova: ConfiguracaoDaGamificacao) => void; largura: number;
}) {
  const { fatorTexto } = useTema();
  const emLinha = largura >= LADO_A_LADO * fatorTexto;
  const linhas = (emLinha ? largura / 2 : largura) >= FRASE_NUMA_LINHA * fatorTexto ? 1 : 2;
  const ranking = dados.gamificacaoAtiva && dados.rankingAtivo;
  return (
    <Cartao titulo="O que o aluno vê">
      <View style={[estilos.cartoes, emLinha ? estilos.ladoALado : null]}>
        <CartaoDaChave testID="chave-patentes" emLinha={emLinha} ligado={dados.gamificacaoAtiva} chave={(
          <CaixaSelecao emCartao={linhas} rotulo="Elos e emblemas" ajuda="Elo no Início, emblemas e aviso a cada conquista."
            marcado={dados.gamificacaoAtiva} desabilitado={salvando} aoMudar={(v) => aoSalvar({ ...dados, gamificacaoAtiva: v })} />
        )}>
          <ExemploDaPatente modo={modo} />
        </CartaoDaChave>
        <CartaoDaChave testID="chave-ranking" emLinha={emLinha} ligado={ranking} chave={(
          <CaixaSelecao emCartao={linhas} rotulo={modo ? RANKING[modo] : 'Ranking'}
            ajuda={dados.gamificacaoAtiva ? 'A entrada é automática e o aluno pode sair.' : 'Ligue "Elos e emblemas" para usar o ranking.'}
            marcado={ranking} desabilitado={salvando || !dados.gamificacaoAtiva} aoMudar={(v) => aoSalvar({ ...dados, rankingAtivo: v })} />
        )}>
          <ExemploDoRanking modo={modo} />
        </CartaoDaChave>
      </View>
      {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
      {semNascimento ? (
        <View style={estilos.semNascimento}>
          <LinkTexto href={LISTA_SEM_NASCIMENTO} texto={`${textoDosAlunos(semNascimento)} sem data de nascimento`} />
          <Texto variante="suave">Sem a data, o aluno não entra no ranking.</Texto>
        </View>
      ) : null}
      <Texto variante="pequeno">Desligou e religou? O que os alunos fizeram no período conta.</Texto>
    </Cartao>
  );
}

/** Desligado, o exemplo só se apaga (e sai do leitor de tela): o cartão não muda de tamanho. */
function CartaoDaChave({ testID, chave, emLinha, ligado, children }: { testID: string; chave: ReactNode; emLinha: boolean; ligado: boolean; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View testID={testID} style={[estilos.cartao, emLinha ? estilos.cresce : null, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      {chave}
      <View testID={`${testID}-exemplo`} role="group" aria-label="Exemplo" aria-hidden={!ligado} style={[estilos.exemplo, ligado ? null : estilos.apagado]}>
        <View style={estilos.tituloDoExemplo}>
          <Texto variante="pequeno">Exemplo</Texto>
          <Divisor style={estilos.cresce} />
        </View>
        {children}
      </View>
    </View>
  );
}

function ExemploDaPatente({ modo }: { modo?: ModoDaGamificacao }) {
  const { cores } = useTema();
  const { xp, patente } = EXEMPLO_DA_PATENTE[modo ?? 'PERMANENTE'];
  return (
    <View style={estilos.conteudo}>
      <View style={estilos.linha}>
        <Patente patente={patente} tamanho={32} />
        <Texto style={[estilos.semi, estilos.cresce]}>{nomeDaPatente(patente)}</Texto>
        {modo ? <Texto numerico>{textoDoXp(xp)}</Texto> : null}
      </View>
      <View aria-hidden>
        <BarraProgresso feitas={xp - patente.inicio} total={patente.proximo - patente.inicio} cor={cores.conquista} trilho={cores.faixaForte} />
      </View>
      <View style={estilos.linha}>
        {EXEMPLO_DOS_EMBLEMAS.map((face) => (
          <View key={face.familia} style={[estilos.emblema, estilos.cresce]}>
            <Emblema face={face} tamanho={28} />
            <Texto variante="pequeno">Emblema</Texto>
          </View>
        ))}
      </View>
    </View>
  );
}

function ExemploDoRanking({ modo }: { modo?: ModoDaGamificacao }) {
  return (
    <View style={estilos.conteudo}>
      {exemploDoRanking(modo ?? 'PERMANENTE').map((p) => (
        <View key={p.posicao} style={estilos.linha}>
          <Texto numerico style={estilos.posicao}>{`${p.posicao}º`}</Texto>
          {p.patente ? <Patente patente={p.patente} tamanho={24} /> : null}
          <Texto style={[estilos.cresce, p.ehVoce ? estilos.semi : null]}>{p.ehVoce ? `${p.nome} (você)` : p.nome}</Texto>
          {modo ? <Texto numerico>{textoDoXp(p.xp)}</Texto> : null}
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  cartoes: { gap: espaco(2) },
  ladoALado: { flexDirection: 'row', alignItems: 'stretch' },
  cartao: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1.5) },
  exemplo: { flexGrow: 1, gap: espaco(1.5) },
  apagado: { opacity: 0.4 },
  tituloDoExemplo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // A sobra de altura do cartão mais baixo se divide entre as linhas do exemplo.
  conteudo: { flexGrow: 1, justifyContent: 'space-between', gap: espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: 28 },
  semNascimento: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(1.5) },
  emblema: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  posicao: { minWidth: 28, fontFamily: fontes.semi },
  semi: { fontFamily: fontes.semi },
  cresce: { flex: 1, minWidth: 0 },
});
