import { Ban, Ellipsis, EyeOff, Hourglass, Pencil, ShieldCheck, TriangleAlert } from 'lucide-react-native';
import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View, type ViewStyle } from 'react-native';

import type { DetalheDaFonte, FonteDoAgente, TrechoDaFonte } from '../../../api/tipos';
import { Switch } from '../../../components/ui/switch';
import { dataEmBrasilia } from '../../../dominio/agendaPresencial';
import { dataParaTela, plural } from '../../../dominio/formatos';
import { camposDosUsos, ESCOLHA_ONDE_USAR, linhaDaFonte, nomesNoTrecho, textoDosUsos, textoDoOcultado, USOS_DA_FONTE, usosMarcados, type UsoDaFonte } from '../../../dominio/fontesDoAgente';
import { contornoDoCartao } from '../../../dominio/preferencias';
import { useTema } from '../../../tema/TemaProvider';
import { espaco, LARGURA_TEXTO_CORRIDO, RAIO, RAIO_CONTROLE } from '../../../tema/tokens';
import { CampoLeitura } from '../../../ui/CampoLeitura';
import { ChipsMultiplos } from '../../../ui/ChipsDeFiltro';
import { Esqueleto } from '../../../ui/Esqueleto';
import { Alerta, Bloqueado, MensagemErro } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { Folha } from '../../../ui/Folha';
import { Grade } from '../../../ui/Grade';
import { IconeBotao } from '../../../ui/IconeBotao';
import { ItemDeLista } from '../../../ui/ItemDeLista';
import { ListaComIcones, type ItemComIcone } from '../../../ui/ListaComIcones';
import { MostrarMais, useMostrarMais } from '../../../ui/MostrarMais';
import { Selo } from '../../../ui/Selo';
import { Texto } from '../../../ui/Texto';
import { useAlturaDaColunaGrudada } from '../../../ui/useAlturaDaColunaGrudada';
import { FALAR_COM_ELE } from '../agente';
import { QUEBRA } from './CartaoDaFonte';

export interface DadosDoDetalhe {
  /** A da lista, que é a dona: o `detalhe` só traz os trechos e a conferência. */
  fonte: FonteDoAgente;
  /** Nulo enquanto carrega. */
  detalhe: DetalheDaFonte | null;
  erro: unknown;
  aoTentarDeNovo: () => void;
  aoPerguntar: (pergunta: string) => void;
  /** Só para quem grava. */
  acoes: null | {
    aoMudar: (mudanca: Partial<Pick<FonteDoAgente, 'ligada' | UsoDaFonte>>) => void;
    aoCorrigir: (t: TrechoDaFonte) => void;
    aoAbrirMenu: () => void;
  };
}

function Bloco({ titulo, children }: { titulo: string; children: ReactNode }) {
  return <View style={estilos.bloco}><Texto variante="bloco" nivel={3}>{titulo}</Texto>{children}</View>;
}

/** Os trechos que o servidor leu, com o que cada um pede: tirar um nome, ou saber que o Over não o usa. */
function Trechos({ fonte, detalhe, aoCorrigir }: { fonte: FonteDoAgente; detalhe: DetalheDaFonte; aoCorrigir?: (t: TrechoDaFonte) => void }) {
  const { cores } = useTema();
  const { limite, mostrarMais } = useMostrarMais(fonte.id);
  return (
    <Bloco titulo={`Texto lido · ${plural(detalhe.trechos.length, 'trecho', 'trechos')}`}>
      <View role="list" style={estilos.trechos}>
        <Grade>
          {detalhe.trechos.slice(0, limite).map((t) => {
            const nomes = nomesNoTrecho(t, detalhe.nomesAConferir);
            const onde = t.pagina ? `Página ${t.pagina}` : `Trecho ${t.ordem + 1}`;
            return (
              <View key={t.id} role="listitem" style={[estilos.trecho, { borderColor: cores.divisor, backgroundColor: t.bloqueado ? cores.superficie2 : cores.superficie }]}>
                <View style={estilos.topoDoTrecho}>
                  <View style={estilos.tituloDoTrecho}>
                    {t.titulo ? <Texto variante="subtitulo" nivel={3} style={QUEBRA}>{t.titulo}</Texto> : null}
                    <Texto variante="pequeno">{onde}</Texto>
                  </View>
                  {aoCorrigir ? <IconeBotao Icone={Pencil} rotulo={`Editar ${t.titulo ?? onde}`} aoTocar={() => aoCorrigir(t)} /> : null}
                </View>
                {t.bloqueado ? <Selo texto="Não usado pelo Over" Icone={Ban} pilula /> : null}
                {nomes.length ? <Selo texto={`Conferir: ${nomes.join(', ')}`} tipo="atencao" Icone={TriangleAlert} /> : null}
                <Texto selectable cor={t.bloqueado ? cores.textoSuave : undefined} style={[estilos.leitura, QUEBRA]}>{t.texto}</Texto>
              </View>
            );
          })}
        </Grade>
      </View>
      <MostrarMais limite={limite} total={detalhe.trechos.length} aoMostrarMais={mostrarMais} />
    </Bloco>
  );
}

/** O que a limpeza fez e o que sobra para a pessoa olhar. */
function Conferencia({ fonte, detalhe, corrige }: { fonte: FonteDoAgente; detalhe: DetalheDaFonte; corrige: boolean }) {
  const ocultado = textoDoOcultado(detalhe.ocultado);
  const itens: ItemComIcone[] = [
    { icone: ocultado ? EyeOff : ShieldCheck, texto: ocultado ? `Tirado antes de guardar: ${ocultado}.` : 'Nenhum CPF, contato ou nome de aluno encontrado.' },
    ...(detalhe.nomesAConferir.length
      ? [{ icone: TriangleAlert, tom: 'aviso' as const, texto: `Nomes a conferir: ${detalhe.nomesAConferir.join(', ')}.${corrige ? ' Se for de aluno, edite o trecho e tire.' : ''}` }] : []),
    ...(fonte.trechosBloqueados
      ? [{ icone: Ban, texto: `${plural(fonte.trechosBloqueados, 'trecho não usado', 'trechos não usados')} pelo Over: ${fonte.trechosBloqueados === 1 ? 'fala' : 'falam'} de hormônio ou ergogênico.` }] : []),
  ];
  return <Bloco titulo="Conferência"><ListaComIcones compacta itens={itens} /></Bloco>;
}

function UsoDaFonteNoOver({ fonte, acoes }: Pick<DadosDoDetalhe, 'fonte' | 'acoes'>) {
  const usos = textoDosUsos(fonte);
  return (
    <Bloco titulo="Uso">
      {acoes ? (
        <>
          <View style={estilos.linhaDoInterruptor}>
            <View style={estilos.cresce}>
              <Texto>Ligada</Texto>
              <Texto variante="pequeno">Desligada, ela fica guardada e o Over não a usa.</Texto>
            </View>
            <Switch checked={fonte.ligada} onCheckedChange={(ligada) => acoes.aoMudar({ ligada })} accessibilityLabel="Ligada" />
          </View>
          <ChipsMultiplos rotulo="Usar em" opcoes={USOS_DA_FONTE} marcados={usosMarcados(fonte)} aoMudar={(m) => acoes.aoMudar(camposDosUsos(m))} />
          {usos ? null : <ListaComIcones compacta itens={[{ icone: TriangleAlert, tom: 'aviso', texto: `${ESCOLHA_ONDE_USAR}: sem isso, o Over não a usa.` }]} />}
        </>
      ) : (
        <>
          <CampoLeitura rotulo="Situação" valor={fonte.ligada ? 'Ligada' : 'Desligada'} />
          <CampoLeitura rotulo="Usar em" valor={usos} />
        </>
      )}
    </Bloco>
  );
}

function Resumo({ fonte, aoPerguntar }: Pick<DadosDoDetalhe, 'fonte' | 'aoPerguntar'>) {
  return (
    <>
      <Bloco titulo="Resumo">
        {fonte.resumo ? <Texto style={estilos.leitura}>{fonte.resumo}</Texto> : (
          <Texto variante="suave" aria-live="polite">{fonte.resumoPendente ? 'Fazendo o resumo. Ele aparece aqui sozinho.' : 'O resumo não foi feito. O texto lido continua valendo.'}</Texto>
        )}
      </Bloco>
      {/* As perguntas abrem a conversa, que só consulta fonte de Treinos ou Dietas. */}
      {fonte.perguntas.length && (fonte.usarEmTreinos || fonte.usarEmDietas) ? (
        <Bloco titulo="Perguntas para começar">
          <View role="list" aria-label={FALAR_COM_ELE} style={estilos.perguntas}>
            {fonte.perguntas.map((p) => <View key={p} role="listitem"><ItemDeLista titulo={p} rotulo={`Perguntar: ${p}`} aoTocar={() => aoPerguntar(p)} /></View>)}
          </View>
        </Bloco>
      ) : null}
    </>
  );
}

function Conteudo({ fonte, detalhe, erro, aoTentarDeNovo, aoPerguntar, acoes }: DadosDoDetalhe) {
  if (fonte.situacao === 'LENDO') {
    return <Bloqueado Icone={Hourglass} titulo="Lendo o arquivo" texto="Pode sair desta tela: a leitura continua, e a lista se atualiza sozinha." />;
  }
  if (fonte.situacao === 'FALHOU') {
    return <Alerta tom="perigo" titulo="Não deu para ler" texto={`${fonte.motivo ?? 'A leitura não terminou.'}${acoes ? ' Esta fonte pode ser excluída.' : ''}`} />;
  }
  return (
    <>
      <Grade gap={espaco(3)} alinhar="inicio" colunas={(largura) => (largura >= 760 ? 2 : 1)}>
        <View style={estilos.coluna}><Resumo fonte={fonte} aoPerguntar={aoPerguntar} /></View>
        <View style={estilos.coluna}>
          <UsoDaFonteNoOver fonte={fonte} acoes={acoes} />
          {detalhe ? <Conferencia fonte={fonte} detalhe={detalhe} corrige={!!acoes} /> : null}
        </View>
      </Grade>
      {detalhe ? <Trechos fonte={fonte} detalhe={detalhe} aoCorrigir={acoes?.aoCorrigir} />
        : erro ? <MensagemErro texto={`Não foi possível carregar o texto lido. ${textoDoErro(erro)}`} erro={erro} tentarDeNovo={aoTentarDeNovo} />
        : <Esqueleto texto="Carregando o texto lido" cartoes={2} />}
      <Texto variante="pequeno">
        {[`Uso do material confirmado${fonte.confirmadaPor ? ` por ${fonte.confirmadaPor}` : ''} em ${dataParaTela(dataEmBrasilia(fonte.confirmadaEm))}`,
          fonte.creditosGastos ? plural(fonte.creditosGastos, 'crédito gasto', 'créditos gastos') : null].filter(Boolean).join(' · ')}
      </Texto>
    </>
  );
}

const Menu = ({ fonte, acoes }: Pick<DadosDoDetalhe, 'fonte' | 'acoes'>) =>
  (acoes ? <IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${fonte.nome}`} aoTocar={acoes.aoAbrirMenu} moldura /> : null);

/** Ao lado da lista: acompanha a rolagem dela na altura da janela, e o texto lido rola por dentro. */
export function PainelDaFonte(p: DadosDoDetalhe) {
  const { cores, bordas, preferencias } = useTema();
  const altura = useAlturaDaColunaGrudada();
  const grudado = (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), height: altura } : null) as ViewStyle | null;
  return (
    <View role="region" aria-label={`Detalhe da fonte ${p.fonte.nome}`} testID="detalhe-da-fonte"
      style={[estilos.painel, grudado, { backgroundColor: cores.superficie, borderColor: contornoDoCartao(cores, preferencias.contraste), borderWidth: bordas.bloco, boxShadow: cores.sombra }]}>
      <View style={[estilos.topo, { borderBottomColor: cores.divisor, borderBottomWidth: bordas.bloco }]}>
        <View style={estilos.cresce}>
          <Texto variante="bloco" nivel={2} numberOfLines={2} style={QUEBRA}>{p.fonte.nome}</Texto>
          <Texto variante="pequeno">{linhaDaFonte(p.fonte)}</Texto>
        </View>
        <Menu fonte={p.fonte} acoes={p.acoes} />
      </View>
      {/* A chave volta a rolagem ao começo na troca de fonte. */}
      <ScrollView key={p.fonte.id} style={estilos.rolagem} contentContainerStyle={estilos.conteudo}><Conteudo {...p} /></ScrollView>
    </View>
  );
}

/** Sem espaço para as duas colunas, o mesmo detalhe em tela cheia no celular. */
export function FolhaDaFonte({ aoFechar, children, ...p }: DadosDoDetalhe & { aoFechar: () => void; children?: ReactNode }) {
  return (
    <Folha visivel titulo={p.fonte.nome} subtitulo={linhaDaFonte(p.fonte)} aoFechar={aoFechar} telaCheiaNoCelular acaoNoTopo={<Menu fonte={p.fonte} acoes={p.acoes} />}>
      <View style={estilos.conteudoDaFolha}><Conteudo {...p} /></View>
      {children}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  painel: { flexGrow: 3, flexShrink: 1, flexBasis: 0, minWidth: 0, alignSelf: 'flex-start', borderRadius: RAIO, overflow: 'hidden' },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingLeft: espaco(2.5), paddingRight: espaco(1.5), paddingVertical: espaco(1.5) },
  cresce: { flex: 1, minWidth: 0, gap: espaco(0.25) },
  rolagem: { flexShrink: 1 },
  conteudo: { padding: espaco(2.5), gap: espaco(3) },
  conteudoDaFolha: { gap: espaco(3) },
  coluna: { gap: espaco(3) },
  bloco: { gap: espaco(1.25) },
  leitura: { maxWidth: LARGURA_TEXTO_CORRIDO },
  perguntas: { gap: espaco(1) },
  linhaDoInterruptor: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  trechos: { gap: espaco(1) },
  trecho: { flexGrow: 1, gap: espaco(1), padding: espaco(1.5), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  topoDoTrecho: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1) },
  tituloDoTrecho: { flex: 1, minWidth: 0, gap: espaco(0.25) },
});
