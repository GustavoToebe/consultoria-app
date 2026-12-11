import { ShieldAlert } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  alternarCaixa, alternarSecao, COLUNAS, LARGURA_DO_RECURSO, LARGURAS_DAS_COLUNAS, VAO_DA_LINHA, estadoDaCaixa, estadoDaSecao, nivelDoRecurso, type CaixaDaMatriz, type LinhaDaMatriz, type SecaoDaMatriz,
} from '../../dominio/matrizDePermissoes';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { CabecalhoDeGrupo } from '../../ui/CabecalhoDeGrupo';
import { Cartao } from '../../ui/Cartao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { CaixaDePermissao } from './CaixaDePermissao';

interface Props {
  secao: SecaoDaMatriz;
  marcadas: ReadonlySet<string>;
  marcavel: (codigo: string) => boolean;
  rotulos: ReadonlyMap<string, string>;
  aberta: boolean;
  aoAlternar: () => void;
  /** `matriz` (tabela recurso × ação, as mesmas colunas fixas em todas as seções) ou `blocos` (um cartão por recurso, ações
   *  em lista): decidido uma vez para a página inteira por `arranjoDaPagina`, pela largura medida. */
  forma: 'matriz' | 'blocos';
  aoMudar: (f: (atuais: readonly string[]) => string[]) => void;
}

const FIXAS = ['ver', 'editar', 'publicar'] as const;

/** Célula sem a ação no recurso (11/12): "—" apagado no lugar da caixa, para não confundir com "não marcado". */
function NaoSeAplica() {
  const { cores } = useTema();
  return <View style={estilos.naoSeAplica}><Texto cor={cores.textoSuave} aria-label="Não se aplica" accessibilityLabel="Não se aplica">—</Texto></View>;
}

/**
 * Seção do editor de perfil: faixa recolhível com "N de M" e "Marcar toda a seção" (caixa com estado parcial) e, aberta,
 * a matriz da seção. A caixa da faixa vale também com a seção fechada.
 */
export function SecaoDePermissoes({ secao, marcadas, marcavel, rotulos, aberta, aoAlternar, forma, aoMudar }: Props) {
  const largo = forma === 'matriz';
  const { cores } = useTema();
  const estado = estadoDaSecao(secao.codigos, marcadas, marcavel);
  // Código da caixa com o balão aberto: a linha e a célula dela sobem de camada (ver `CaixaDePermissao.aoMudarDica`).
  const [comDica, setComDica] = useState<string | null>(null);
  const contem = (cs: readonly (CaixaDaMatriz | null)[]) => cs.some((c) => c?.codigo === comDica);
  const caixa = (c: CaixaDaMatriz, comNome: boolean, dicaAbaixo = false) => {
    const e = estadoDaCaixa(c.codigo, marcadas, marcavel(c.codigo), rotulos);
    // No PC o selo está na linha do recurso e a dica abre no mouse ou no foco; no celular a dica fica escrita embaixo.
    const descricao = [c.dicaAcrescenta ? c.dica : null, largo && c.sensivel ? 'Dado sensível.' : null, e.motivo].filter(Boolean).join(' ');
    return (
      <CaixaDePermissao key={c.codigo} rotuloAcessivel={c.rotuloAcessivel} nome={comNome ? c.nome : undefined} valor={e.marcada} travada={e.travada}
        descricao={descricao || undefined} descricaoVisivel={!largo} dicaAbaixo={dicaAbaixo}
        aoMudarDica={(aberta) => setComDica((atual) => (aberta ? c.codigo : atual === c.codigo ? null : atual))} aoMudar={(v) => aoMudar((atuais) => alternarCaixa(atuais, c.codigo, v))} />
    );
  };
  // Nome, o nível em palavras embaixo ("Só vê", "Vê e edita", "Sem acesso", vivo a cada caixa; R1128-C42) e, no recurso
  // sensível, o selo embaixo do nível: a mesma posição em todos os recursos e nas duas formas.
  const recurso = (l: LinhaDaMatriz) => (
    <View style={estilos.recurso}>
      <Texto style={estilos.nomeDoRecurso}>{l.recurso}</Texto>
      <Texto variante="pequeno" cor={cores.textoSuave} testID={`nivel-${l.recurso}`}>{nivelDoRecurso(l, marcadas)}</Texto>
      {l.sensivel ? <View style={estilos.selo}><Selo texto="Dado sensível" tipo="atencao" Icone={ShieldAlert} /></View> : null}
    </View>
  );
  return (
    <Cartao cabecalho={(
      <CabecalhoDeGrupo titulo={secao.secao} aberto={aberta} aoAlternar={aoAlternar}
        resumo={estado.total ? `${estado.marcadas} de ${estado.total}` : 'Nada que você possa atribuir'}
        acoes={estado.total ? (
          <CaixaDePermissao nome="Marcar toda a seção" rotuloAcessivel={`Marcar toda a seção ${secao.secao}`} valor={estado.valor}
            aoMudar={() => aoMudar((atuais) => alternarSecao(atuais, secao.codigos, marcavel, estado.valor))} />
        ) : null} />
    )}>
      {!aberta ? null : largo ? (
        <View role="table" aria-label={`Permissões da seção ${secao.secao}`}>
          <View role="row" style={[estilos.linha, estilos.cabecalho, { borderBottomColor: cores.divisor }]}>
            <View role="columnheader" style={estilos.colRecurso}><Texto variante="rotulo" cor={cores.textoSuave}>Recurso</Texto></View>
            {COLUNAS.map((c) => (
              <View key={c.chave} role="columnheader" style={c.chave === 'outras' ? estilos.colOutras : [estilos.colFixa, LARGURAS[c.chave]]}>
                <Texto variante="rotulo" cor={cores.textoSuave} style={c.chave === 'outras' ? null : estilos.centro}>{c.rotulo}</Texto>
              </View>
            ))}
          </View>
          {secao.linhas.map((l, i) => (
            <View key={l.recurso} role="row" style={[estilos.linha, i > 0 ? { borderTopWidth: 1, borderTopColor: cores.divisor } : null, contem([...FIXAS.map((k) => l.celulas[k]), ...l.outras]) ? estilos.porCima : null]}>
              <View role="rowheader" style={[estilos.colRecurso, estilos.recuoDoNome]}>{recurso(l)}</View>
              {FIXAS.map((k) => {
                const c = l.celulas[k];
                return <View key={k} role="cell" style={[estilos.colFixa, LARGURAS[k], contem([c]) ? estilos.porCima : null]}>{c ? caixa(c, false, i === 0) : <NaoSeAplica />}</View>;
              })}
              <View role="cell" style={[estilos.colOutras, estilos.outras, contem(l.outras) ? estilos.porCima : null]}>
                {l.outras.length ? l.outras.map((c) => caixa(c, true, i === 0)) : <NaoSeAplica />}
              </View>
            </View>
          ))}
        </View>
      ) : (
        <View style={estilos.blocos}>
          {secao.linhas.map((l) => (
            <View key={l.recurso} style={[estilos.bloco, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
              {recurso(l)}
              {[...FIXAS.map((k) => l.celulas[k]), ...l.outras].map((c) => (c ? caixa(c, true) : null))}
            </View>
          ))}
        </View>
      )}
    </Cartao>
  );
}

// Colunas fixas para Ver, Criar e editar e Publicar ficarem no mesmo lugar em todas as seções.
const LARGURAS = { ver: { width: LARGURAS_DAS_COLUNAS.ver }, editar: { width: LARGURAS_DAS_COLUNAS.editar }, publicar: { width: LARGURAS_DAS_COLUNAS.publicar } };

/** Primeira linha do nome centrada com a caixa de 22 px num alvo de 44: tudo alinhado pelo topo da linha. */
const RECUO_DO_NOME = (ALVO_TOQUE - 22) / 2;

const estilos = StyleSheet.create({
  // Alinhadas pelo topo (11/12): "Outras" que quebra em duas linhas não desloca as caixas das colunas fixas.
  linha: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DA_LINHA, paddingVertical: espaco(0.5) },
  cabecalho: { alignItems: 'center', borderBottomWidth: 1, paddingBottom: espaco(1) },
  // Larguras fixas, as mesmas em todas as seções (`arranjoDaPagina` só escolhe a tabela quando ela cabe).
  colRecurso: { width: LARGURA_DO_RECURSO },
  recuoDoNome: { paddingTop: RECUO_DO_NOME - 1 },
  // Em linha: a caixa (que se alinha pelo topo, `alignSelf`) fica no centro da coluna, debaixo do título dela.
  colFixa: { flexDirection: 'row', justifyContent: 'center' },
  colOutras: { flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 160 },
  centro: { textAlign: 'center' },
  porCima: { zIndex: 1 },
  recurso: { gap: 2, alignItems: 'flex-start' },
  nomeDoRecurso: { fontFamily: fontes.semi },
  selo: { marginTop: 4 },
  naoSeAplica: { width: 22, minHeight: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center' },
  outras: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', columnGap: espaco(2) },
  blocos: { gap: espaco(1.5) },
  bloco: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: 2 },
});
