import { Lock, Tag, Target, Trash2 } from 'lucide-react-native';
import { useId, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Configuracao } from '../../api/tipos';
import { barraDoTipo } from '../../aluno/PartesDaSerie';
import type { TipoEmEdicao } from '../../dominio/edicaoMetodologia';
import { COR_DO_TIPO_LIGADA, marcadorDoTipoDeSerie } from '../../dominio/coresDeSerie';
import { duasColunasCom } from '../../dominio/grade';
import { PAPEIS, rotuloDoPapel, tipoTrabalho } from '../../dominio/metodologia';
import { seloDaPrescricaoPadrao } from '../../dominio/prescricaoPadraoDoTipo';
import type { Problemas } from '../../dominio/validacaoDeSerie';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { MarcadorDoTipo } from '../../ui/CamadaDaSerie';
import { Campo } from '../../ui/Campo';
import { Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { Grade } from '../../ui/Grade';
import { ListaComIcones, type ItemComIcone } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { BotaoDeInfo, Explicacao } from '../treino/BotaoDeAbrir';
import { ErroDoCampo } from '../treino/CamposDaPrescricao';
import { acoesDeMover } from '../acoesDeMover';
import { useCorDosTipos } from '../../ui/useCorDosTipos';
import { CorDoTipoDeSerie } from './CorDoTipoDeSerie';
import { ItemDaMetodologia } from './ItemDaMetodologia';
import { PercentuaisPorQuantidade } from './PercentuaisPorQuantidade';
import { PrescricaoPadraoDoTipo } from './PrescricaoPadraoDoTipo';

const LIMITE_EXPLICACAO = 500;
const VAO_DOS_BLOCOS = espaco(3);
/** Duas colunas de blocos só quando cada uma tem ao menos 340 px (na prática, o item aberto em 2560 e 3440). */
const colunasDosBlocos = duasColunasCom(340, VAO_DOS_BLOCOS);

interface Props {
  tipo: TipoEmEdicao;
  config: Configuracao;
  /** Problemas deste tipo, com a chave relativa a ele (`nome`, `cargaPadrao.percentualMin`...). */
  problemas: Problemas;
  posicao: number;
  total: number;
  aberto: boolean;
  aoAlternar: () => void;
  aoMover: (delta: -1 | 1) => void;
  aoRemover: () => void;
  aoMudar: (parte: Partial<TipoEmEdicao>) => void;
}

/**
 * Um tipo de série (linha da lista, com o ⋯ de mover e excluir). Recolhido: a barra na cor do tipo, o nome, o papel e a
 * pílula com a prescrição padrão. Aberto (11/12), blocos com título: Identificação (nome e papel; o código num selo de
 * leitura), Cor (21/12: paleta, "Personalizada" com a trava de contraste e a prévia no claro e no escuro; só com
 * `COR_DO_TIPO_LIGADA`), Explicação para o aluno (com a prévia do que ele vê), Prescrição padrão (em frase, com o resumo ao vivo) e, no
 * tipo de preparação, os percentuais por quantidade. Em pares numa `Grade` (duas colunas quando cabem; as linhas alinhadas
 * e da mesma altura). Só organização: os campos, as regras e o que se grava são os de antes.
 */
export function CartaoDoTipo({ tipo: t, config, problemas: p, posicao, total, aberto, aoAlternar, aoMover, aoRemover, aoMudar }: Props) {
  const { doTipo: corDoTipo } = useCorDosTipos();
  const nome = t.nome.trim() || 'Novo tipo';
  const quantos = Object.keys(p).length;
  const ws = tipoTrabalho(config) ?? 'WS';
  // A faixa na cor do tipo, a mesma do treino e do aluno: a escolhida, senão a do papel; "Outro" sem cor fica neutro.
  const faixa = barraDoTipo(corDoTipo(t.codigo, t.papel, t.cor)?.cor ?? null);
  const blocos = [
    <Identificacao key="identificacao" tipo={t} problemas={p} aoMudar={aoMudar} />,
    ...(COR_DO_TIPO_LIGADA ? [<Bloco key="cor" titulo="Cor" dica="A faixa e o selo deste tipo no treino e no app do aluno. Um tom só; o app ajusta a leitura em cada tema.">
      <CorDoTipoDeSerie codigo={t.codigo} papel={t.papel} nome={nome} cor={t.cor} aoMudar={(cor) => aoMudar({ cor })} />
    </Bloco>] : []),
    <ExplicacaoParaOAluno key="explicacao" tipo={t} nome={nome} erro={p.explicacao} aoMudar={aoMudar} />,
    <Bloco key="prescricao" titulo="Prescrição padrão" dica="O que as séries novas deste tipo recebem. Mudar aqui não altera séries já gravadas.">
      <PrescricaoPadraoDoTipo tipo={t} config={config} problemas={p} aoMudar={aoMudar} />
    </Bloco>,
    ...(t.papel === 'AQUECIMENTO' || t.papel === 'PREPARACAO' ? [<Bloco key="guia" titulo="Registro do aluno" dica="Por padrão estas séries são só um guia no app do aluno.">
      <Interruptor rotulo="Pedir registro de carga e repetições nestas séries" valor={t.somenteGuia === false} aoMudar={(pedir) => aoMudar({ somenteGuia: !pedir })}
        ajuda="Desligado: mostra apenas o guia de peso calculado e repetições no app do aluno, sem exigir preenchimento nem confirmação." />
    </Bloco>] : []),
    ...(t.papel === 'PREPARACAO' ? [<Bloco key="percentuais" titulo="Regra de percentuais por quantidade" dica="Cada série recebe a sua faixa da carga de trabalho.">
      <PercentuaisPorQuantidade regra={t.regraPercentuais} emPercentual={t.cargaPadrao?.modo === 'PERCENTUAL_WS'} problemas={p} ws={ws}
        aoMudar={(regraPercentuais) => aoMudar({ regraPercentuais })} />
    </Bloco>] : []),
  ];
  return <ItemDaMetodologia titulo={nome} resumo={rotuloDoPapel(t.papel)} selo={seloDaPrescricaoPadrao(t, ws)} problemas={quantos} aberto={aberto} aoAlternar={aoAlternar}
    style={faixa} acoes={[...acoesDeMover({ nome: `o tipo ${nome}`, posicao, total, aoMover }),
      { rotulo: 'Excluir tipo', detalhe: 'Dá para desfazer logo depois.', Icone: Trash2, perigo: true, aoTocar: aoRemover }]}>
    <Grade colunas={colunasDosBlocos} gap={VAO_DOS_BLOCOS} ultimaLinha="esticar">{blocos}</Grade>
  </ItemDaMetodologia>;
}

/** Um bloco do tipo aberto: título de verdade (com o ⓘ, se houver), uma linha curta e o conteúdo. */
function Bloco({ titulo, dica, info, children }: { titulo: string; dica?: string; info?: { rotulo: string; itens: readonly ItemComIcone[] }; children: ReactNode }) {
  const [aberto, setAberto] = useState(false);
  return <View style={estilos.bloco}>
    <View style={estilos.cabecalho}>
      <View style={[estilos.titulo, info ? estilos.comInfo : null]}>
        <Texto variante="bloco" nivel={3}>{titulo}</Texto>
        {info ? <BotaoDeInfo rotulo={info.rotulo} aberto={aberto} aoAlternar={() => setAberto(!aberto)} /> : null}
      </View>
      {dica ? <Texto variante="pequeno">{dica}</Texto> : null}
      {info && aberto ? <ListaComIcones itens={info.itens} /> : null}
    </View>
    {children}
  </View>;
}

function Identificacao({ tipo: t, problemas: p, aoMudar }: { tipo: TipoEmEdicao; problemas: Problemas; aoMudar: (parte: Partial<TipoEmEdicao>) => void }) {
  const [sobreOCodigo, setSobreOCodigo] = useState(false);
  return <Bloco titulo="Identificação" info={{
    rotulo: 'Sobre o nome e o papel',
    itens: [
      { icone: Tag, texto: 'O nome é o que o treinador e o aluno leem, e pode mudar quando quiser.' },
      { icone: Target, texto: 'O papel diz para que a série serve; o primeiro tipo de trabalho dá nome ao percentual da carga.' },
    ],
  }}>
    <View style={estilos.nomeEPapel}>
      <View style={estilos.nome}>
        <Campo rotulo="Nome do tipo" valor={t.nome} aoMudar={(n) => aoMudar({ nome: n })} maxLength={30} erro={p.nome} ajuda="O que o treinador e o aluno leem." />
      </View>
      <View style={estilos.papel}>
        <Escolha rotulo="Papel" valor={t.papel} opcoes={PAPEIS} erro={p.papel} aoMudar={(papel) => aoMudar({ papel, regraPercentuais: papel === 'PREPARACAO' ? t.regraPercentuais : null, ...(papel === 'AQUECIMENTO' ? { esforcoPadrao: null } : {}) })} />
        <ErroDoCampo mensagem={p.papel} />
        {p.papel ? null : <Texto variante="pequeno">Para que a série serve.</Texto>}
      </View>
    </View>
    <View style={estilos.codigo}>
      {/* O selo se alinha pelo topo sozinho; dentro da View, fica centrado com o ⓘ (alvo de 44). */}
      <View><Selo texto={`Código: ${t.codigo}`} pilula Icone={Lock} /></View>
      <BotaoDeInfo rotulo="Sobre o código" aberto={sobreOCodigo} aoAlternar={() => setSobreOCodigo(!sobreOCodigo)} />
    </View>
    {sobreOCodigo ? <Explicacao texto="O código é gerado quando o tipo é criado e não muda mais: é ele que as séries gravam." /> : null}
    <ErroDoCampo mensagem={p.codigo} />
  </Bloco>;
}

/** A caixa da explicação (contador à direita) e, ao lado na área larga ou embaixo na estreita, a prévia do que o aluno vê. */
function ExplicacaoParaOAluno({ tipo: t, nome, erro, aoMudar }: { tipo: TipoEmEdicao; nome: string; erro?: string; aoMudar: (parte: Partial<TipoEmEdicao>) => void }) {
  const id = useId();
  const texto = t.explicacao ?? '';
  const ajuda = 'O aluno lê ao tocar no tipo.';
  return <Bloco titulo="Explicação">
    <View style={estilos.explicacao}>
      <View style={estilos.caixa}>
        <Campo rotulo="Explicação para o aluno" valor={texto} aoMudar={(explicacao) => aoMudar({ explicacao })} linhas={3} maxLength={LIMITE_EXPLICACAO} erro={erro}
          ajudaForaDoCampo={{ id, texto: `${ajuda} ${texto.length} de ${LIMITE_EXPLICACAO} caracteres.` }} />
        <View nativeID={id} style={estilos.contador}>
          <Texto variante="pequeno" style={estilos.encolhe}>{ajuda}</Texto>
          <Texto variante="pequeno" numerico>{`${texto.length}/${LIMITE_EXPLICACAO}`}</Texto>
        </View>
      </View>
      <PreviaDoAluno tipo={t} nome={nome} />
    </View>
  </Bloco>;
}

/** O que o aluno vê ao tocar no tipo: o selo na cor do tipo (neutro na preferência "Cor de ação") e a explicação. Não é clicável. */
function PreviaDoAluno({ tipo: t, nome }: { tipo: TipoEmEdicao; nome: string }) {
  const { cores, preferencias } = useTema();
  const { doTipo: corDoTipo } = useCorDosTipos();
  const tom = preferencias.corDasSeries === 'ACAO' ? null : corDoTipo(t.codigo, t.papel, t.cor);
  // Modo daltônico: a letra e a forma ao lado do selo, como no app do aluno (`aluno/PartesDaSerie`).
  const marcador = preferencias.modoDaltonico ? marcadorDoTipoDeSerie(t.codigo, t.papel, nome) : null;
  const selo = tom ? <Selo texto={nome} categoria={tom} corpo /> : <Texto style={estilos.nomeSemCor} cor={cores.texto}>{nome}</Texto>;
  const explicacao = t.explicacao?.trim();
  return <View style={[estilos.previa, { borderColor: cores.divisor, backgroundColor: cores.superficie }]} role="group" aria-label="Prévia: como o aluno vê">
    <Texto variante="pequeno">Como o aluno vê</Texto>
    {marcador ? <View style={estilos.comMarcador}><MarcadorDoTipo marcador={marcador} tom={tom} />{selo}</View> : selo}
    {explicacao ? <Texto cor={cores.texto}>{explicacao}</Texto> : <Texto variante="suave">Seu treinador não escreveu uma explicação para este item.</Texto>}
  </View>;
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  cabecalho: { gap: 2 },
  titulo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  // O ⓘ tem o alvo de toque de 44: o título fica centrado com ele.
  comInfo: { minHeight: ALVO_TOQUE },
  nomeEPapel: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(2), rowGap: espaco(1.5), alignItems: 'flex-start' },
  nome: { flexGrow: 1, flexBasis: 220, minWidth: 0 },
  papel: { flexGrow: 1, flexBasis: 300, minWidth: 0, gap: espaco(0.5) },
  codigo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  explicacao: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2), alignItems: 'flex-start' },
  caixa: { flexGrow: 3, flexBasis: 260, minWidth: 0, gap: espaco(0.5) },
  contador: { flexDirection: 'row', justifyContent: 'space-between', gap: espaco(1) },
  encolhe: { flexShrink: 1 },
  previa: { flexGrow: 2, flexBasis: 220, minWidth: 0, borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  nomeSemCor: { fontFamily: fontes.semi, fontSize: 16 },
  comMarcador: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
});
