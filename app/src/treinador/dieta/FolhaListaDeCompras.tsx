import { FileDown } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { consultoria } from '../../api/rotas';
import type { ConteudoDieta } from '../../api/tipos';
import { contagemDoGrupo } from '../../dominio/gruposDaLista';
import {
  alimentosDaDieta,
  comFatoresDaBiblioteca,
  listaDeCompras,
  mudancasNaLista,
  NOTA_DA_LISTA_TREINADOR,
  NOTA_DA_PREVIA,
  escolhasDaLista,
  textoDoPeriodo,
  textosDasOpcoes,
  type EscolhasDeOpcao,
  type LinhaDaLista,
  type PeriodoDaLista,
} from '../../dominio/listaDeCompras';
import { imprimir } from '../../pdf/imprimir';
import { logoComoDataUri } from '../../pdf/logo';
import { documentoListaDeCompras } from '../../pdf/pdfListaDeCompras';
import { contatoDaEquipe } from '../../pdf/secoes';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_EDITOR, LARGURA_FOLHA_LARGA } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { EscolhaDoPeriodo, ListaDeCompras, textoDasVariacoes } from '../../ui/ListaDeCompras';
import { Selo } from '../../ui/Selo';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { buscarFatores } from './buscarFatores';
import { OpcoesDaPrevia } from './OpcoesDaPrevia';

/** Corpo da folha a partir do qual as opções e a lista ficam lado a lado (35% | 65%); abaixo, empilham. */
const LARGURA_DAS_COLUNAS = 640;
/**
 * Lista longa (24/12): com menos itens, uma coluna de ~61 px por item ainda deixa menos de 60% da altura vazia embaixo das opções;
 * a partir daqui a folha alarga e a lista vai em duas colunas.
 */
const ITENS_DA_LISTA_LONGA = 16;
/** Quanto dura o destaque das linhas que a troca de opção mexeu. */
const DURACAO_DO_DESTAQUE = 1000;

/**
 * Prévia da lista de compras no editor da dieta (plano do aluno ou modelo do Planejamento), para o treinador conferir
 * antes de publicar. Calcula sobre o conteúdo da tela, mesmo não salvo, com os fatores **atuais** da biblioteca
 * (buscados ao abrir a folha: o rascunho não os guarda); a lista do aluno sai dos fatores copiados na publicação.
 * Folha média (26/11; duas colunas em 12/12): numa linha, o selo "Prévia" com o ⓘ (as notas da prévia e do cálculo
 * estimado), a contagem e, à direita, o período; embaixo, "Opções das refeições" (`OpcoesDaPrevia`, ~35%) ao lado da lista
 * (`ui/ListaDeCompras`, ~65%), empilhadas abaixo de 640 px de corpo e a lista na largura toda quando nenhuma refeição tem
 * escolha. Lista longa (24/12): a folha passa à largura do editor, a coluna das opções para em 280 e a lista ganha as duas
 * colunas dela (decidido pela dieta com as opções iniciais: trocar de opção não muda a largura). Uma rolagem só, a do corpo da folha. Trocar a opção acende por 1 s as linhas que entraram ou mudaram e mostra
 * riscadas as que saíram. No rodapé fixo, "Baixar PDF da lista" à esquerda e "Fechar" à direita. Período e opções são
 * estado da folha, não ficam salvos.
 */
export function FolhaListaDeCompras({
  conteudo,
  titulo,
  aluno,
  aoFechar,
}: {
  conteudo: ConteudoDieta;
  /** Título do plano ou do modelo, para o PDF. */
  titulo: string;
  /** Nome do aluno no plano; nulo no modelo (ou ainda carregando). */
  aluno: string | null;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const { temFuncionalidade } = useSessao();
  const [periodo, setPeriodo] = useState<PeriodoDaLista>('semana');
  const [escolhas, setEscolhas] = useState<EscolhasDeOpcao>({});
  const [gerando, setGerando] = useState(false);
  const [dicaAberta, setDicaAberta] = useState(false);
  const [dicaDasOpcoes, setDicaDasOpcoes] = useState(false);
  const [mudancas, setMudancas] = useState<{ mudaram: Set<string>; saidas: LinhaDaLista[] } | null>(null);
  const { largura, aoMedir } = useFaixaDeLargura();
  const ids = alimentosDaDieta(conteudo);
  // A folha cobre o editor: o conteúdo não muda enquanto ela está aberta, então a chave só serve para buscar uma vez.
  const fatores = useCarregar(ids.length ? ids.join(',') : null, () => buscarFatores(ids));
  const prontos = ids.length ? fatores.dados : [];
  const base = !fatores.erro && prontos ? comFatoresDaBiblioteca(conteudo, prontos) : null;
  const linhas = base ? listaDeCompras(base, escolhas, periodo) : [];

  // O destaque apaga sozinho; trocar de novo antes do fim recomeça a contagem (o efeito anterior é limpo).
  useEffect(() => {
    if (!mudancas) return undefined;
    const t = setTimeout(() => setMudancas(null), DURACAO_DO_DESTAQUE);
    return () => clearTimeout(t);
  }, [mudancas]);

  const mudarEscolhas = (novas: EscolhasDeOpcao) => {
    if (base) setMudancas(mudancasNaLista(linhas, listaDeCompras(base, novas, periodo)));
    setEscolhas(novas);
  };
  // O período muda todos os números: não é a troca de opção que o destaque mostra.
  const mudarPeriodo = (novo: PeriodoDaLista) => {
    setMudancas(null);
    setPeriodo(novo);
  };
  const comOpcoes = !!base && escolhasDaLista(base).length > 0;
  const lado = largura >= LARGURA_DAS_COLUNAS;
  const longa = listaDeCompras(conteudo, {}, 'semana').length >= ITENS_DA_LISTA_LONGA;

  const pdf = async () => {
    if (!base) return;
    setGerando(true);
    try {
      const c = await consultoria();
      const { marca } = c;
      await imprimir(
        documentoListaDeCompras({
          marca,
          logoDataUri: await logoComoDataUri(marca),
          aluno,
          titulo: titulo.trim() || 'Dieta',
          versao: null,
          periodo,
          opcoes: textosDasOpcoes(base, escolhas),
          linhas,
          emitidoEm: new Date(),
          contato: contatoDaEquipe(c),
        }),
      );
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setGerando(false);
    }
  };

  const motivoDoPdf = fatores.erro ? 'A lista não carregou.' : !base ? 'A lista ainda está carregando.' : 'A lista está vazia.';
  const comPdf = temFuncionalidade('PDF');
  const notas = [NOTA_DA_PREVIA, NOTA_DA_LISTA_TREINADOR, base ? textoDasVariacoes(base) : null].filter(Boolean).join('\n\n');

  return (
    <Folha
      visivel
      titulo="Lista de compras"
      aoFechar={aoFechar}
      largura={longa && escolhasDaLista(conteudo).length ? LARGURA_EDITOR : LARGURA_FOLHA_LARGA}
      reservarBarra
      rodape={(
        <LinhaDeAcoes alinhar={comPdf ? 'entre' : 'fim'}>
          {comPdf ? (
            <Botao rotulo="Baixar PDF da lista" tipo="secundario" Icone={FileDown} carregando={gerando} desabilitado={!linhas.length} motivo={motivoDoPdf} aoTocar={() => void pdf()} />
          ) : null}
          <Botao rotulo="Fechar" tipo="secundario" aoTocar={aoFechar} />
        </LinhaDeAcoes>
      )}>
      <View style={[estilos.topo, dicaAberta && estilos.porCima]}>
        {/* O resumo também sobe: o período, que vem depois, pintaria por cima do balão quando desce de linha (celular). */}
        <View style={[estilos.resumo, dicaAberta && estilos.porCima]}>
          {/* O selo se alinha pelo topo (`alignSelf`); a caixa o centra na altura do ⓘ. */}
          <View><Selo texto="Prévia" tipo="atencao" /></View>
          <DicaDeTexto rotulo="Sobre esta prévia" texto={notas} aoMudar={setDicaAberta} />
          {linhas.length ? <Texto variante="suave" numerico accessibilityLiveRegion="polite">{`${contagemDoGrupo(linhas.length)} · ${textoDoPeriodo(periodo)}`}</Texto> : null}
        </View>
        {/* Lista vazia: o período não muda nada (o vazio diz por quê). */}
        {linhas.length ? <EscolhaDoPeriodo periodo={periodo} aoMudar={mudarPeriodo} /> : null}
      </View>
      {fatores.erro ? <MensagemErro texto={textoDoErro(fatores.erro)} erro={fatores.erro} tentarDeNovo={fatores.recarregar} /> : null}
      {!fatores.erro && !base ? <Esqueleto /> : null}
      {/* Medido sempre (também carregando), para as colunas já nascerem no lugar quando a lista chega. */}
      <View onLayout={aoMedir} style={[estilos.corpo, lado && comOpcoes && estilos.lado]}>
        {base && comOpcoes ? (
          // A coluna estica até a base da lista, com o fio à direita: a separação das duas, sem vão solto embaixo das opções.
          <View style={[lado && [estilos.colunaDasOpcoes, { borderRightColor: cores.divisor }], dicaDasOpcoes && estilos.porCima]}>
            <OpcoesDaPrevia conteudo={base} escolhas={escolhas} aoMudar={mudarEscolhas} aoMudarDica={setDicaDasOpcoes} />
          </View>
        ) : null}
        {base ? (
          <View style={lado && comOpcoes ? estilos.colunaDaLista : null}>
            <ListaDeCompras linhas={linhas} mudaram={mudancas?.mudaram} saidas={mudancas?.saidas} longa={longa} />
          </View>
        ) : null}
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  // Selo, ⓘ e contagem à esquerda, o período à direita; sem espaço (celular, texto grande), o período desce.
  topo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  porCima: { zIndex: 10 },
  resumo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: espaco(0.5) },
  corpo: { paddingTop: espaco(1), gap: espaco(3) },
  lado: { flexDirection: 'row', alignItems: 'stretch' },
  colunaDasOpcoes: { flexBasis: '35%', maxWidth: 280, flexGrow: 0, flexShrink: 0, paddingRight: espaco(2), borderRightWidth: 1 },
  colunaDaLista: { flex: 1, minWidth: 0 },
});
