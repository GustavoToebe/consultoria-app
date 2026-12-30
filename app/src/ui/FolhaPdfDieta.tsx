import { FileDown } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import { fatoresDosAlimentos } from '../api/rotas';
import type { ConteudoDieta, FatoresDoAlimento } from '../api/tipos';
import { alimentosDaDieta, comFatoresDaBiblioteca, listaDeCompras, textosDasOpcoes, type EscolhasDeOpcao, type PeriodoDaLista } from '../dominio/listaDeCompras';
import { resolver } from '../dominio/configuracaoPdf';
import { OPCOES_DO_PDF } from '../dominio/editorDoPdf';
import type { ModoPdfDieta } from '../dominio/preferencias';
import { soAVariacao } from '../dominio/variacoesDaDieta';
import type { DadosPdfDieta } from '../pdf/pdfDieta';
import { useSessao } from '../sessao/SessaoProvider';
import { useTema } from '../tema/TemaProvider';
import { espaco } from '../tema/tokens';
import { useAviso } from './Aviso';
import { Botao } from './Botao';
import { Interruptor } from './Campos';
import { Escolha } from './Escolha';
import { Esqueleto } from './Esqueleto';
import { MensagemErro } from './Estados';
import { textoDoErro } from './erros';
import { Folha } from './Folha';
import { EscolhasDaLista } from './ListaDeCompras';
import { Texto } from './Texto';
import { useCarregar } from './useCarregar';

const IDS_POR_PEDIDO = 200;
/** Valor do chip "Todas as variações" (o uid de uma variação nunca é este texto). */
const TODAS = 'todas';

async function buscarFatores(ids: string[]): Promise<FatoresDoAlimento[]> {
  const partes: string[][] = [];
  for (let i = 0; i < ids.length; i += IDS_POR_PEDIDO) partes.push(ids.slice(i, i + IDS_POR_PEDIDO));
  return (await Promise.all(partes.map(fatoresDosAlimentos))).flat();
}

/**
 * Folha "PDF da dieta": Simples (a dieta de hoje) ou Detalhado (dieta e lista no fim). Com mais de uma variação por dia, antes
 * escolhe "Todas as variações" ou uma só (o PDF e a lista levam só ela).
 * Abre na última forma escolhida neste aparelho; sem escolha, na padrão da consultoria (Documentos em PDF). As escolhas ficam
 * nas preferências do aparelho. Os fatores nunca desligam a conta: o interruptor só mostra as colunas.
 * `versao` nula é prévia (rascunho ou modelo): busca os fatores atuais da biblioteca.
 */
export function FolhaPdfDieta({
  visivel,
  aoFechar,
  conteudo,
  versao,
  aoBaixar,
}: {
  visivel: boolean;
  aoFechar: () => void;
  conteudo: ConteudoDieta | null;
  versao: number | null;
  /** `variacaoUid` nulo = todas as variações (ou a dieta sem variação). */
  aoBaixar: (lista: DadosPdfDieta['lista'] | undefined, variacaoUid: string | null) => Promise<string | void>;
}) {
  return (
    <Folha visivel={visivel} titulo="PDF da dieta" aoFechar={aoFechar}>
      {visivel ? <Corpo conteudo={conteudo} versao={versao} aoBaixar={aoBaixar} aoFechar={aoFechar} /> : null}
    </Folha>
  );
}

function Corpo({
  conteudo,
  versao,
  aoBaixar,
  aoFechar,
}: {
  conteudo: ConteudoDieta | null;
  versao: number | null;
  aoBaixar: (lista: DadosPdfDieta['lista'] | undefined, variacaoUid: string | null) => Promise<string | void>;
  aoFechar: () => void;
}) {
  const { preferencias, escolherPreferencia } = useTema();
  const { avisar } = useAviso();
  const salva = preferencias.pdfDieta;
  const { marca } = useSessao();
  const modo = salva.modo ?? resolver(marca?.temaPdf, marca?.opcoesPdf).dieta.formaPadrao;
  const [periodo, setPeriodo] = useState<PeriodoDaLista>(salva.periodo);
  const [fatores, setFatores] = useState(salva.fatores);
  const [escolhas, setEscolhas] = useState<EscolhasDeOpcao>({});
  // Dieta com variações por dia: o PDF leva todas ou só uma (não fica salvo nas preferências: é por pedido).
  const [variacao, setVariacao] = useState<string>(TODAS);
  const [gerando, setGerando] = useState(false);
  const previa = versao == null;
  const pedido = useCarregar(previa && conteudo ? `pdf-dieta:${alimentosDaDieta(conteudo).join(',')}` : null, () =>
    buscarFatores(conteudo ? alimentosDaDieta(conteudo) : []),
  );

  const gravar = (parcial: Partial<{ modo: ModoPdfDieta; periodo: PeriodoDaLista; fatores: boolean }>) => {
    const proxima = { modo: salva.modo, periodo, fatores, ...parcial };
    setPeriodo(proxima.periodo);
    setFatores(proxima.fatores);
    escolherPreferencia({ pdfDieta: proxima });
  };

  const comFatores = conteudo && previa && pedido.dados ? comFatoresDaBiblioteca(conteudo, pedido.dados) : conteudo;
  // A variação que sumiu (outra versão) volta a "todas"; a lista de compras segue a mesma escolha do PDF.
  const uidDaVariacao = comFatores?.variacoes.some((v) => v.uid === variacao) ? variacao : null;
  const base = comFatores ? soAVariacao(comFatores, uidDaVariacao) : comFatores;
  const baixar = async () => {
    if (!base) return;
    setGerando(true);
    try {
      const lista = modo === 'DETALHADO'
        ? { periodo, opcoes: textosDasOpcoes(base, escolhas), linhas: listaDeCompras(base, escolhas, periodo), mostrarFatores: fatores }
        : undefined;
      const aviso = await aoBaixar(lista, uidDaVariacao);
      if (aviso) avisar(aviso, 'atencao');
      aoFechar();
    } catch (e) {
      avisar(textoDoErro(e), 'perigo');
    } finally {
      setGerando(false);
    }
  };
  const esperandoFatores = modo === 'DETALHADO' && previa && !pedido.dados && !pedido.erro;

  if (!conteudo) return <Esqueleto />;
  return (
    <View style={{ gap: espaco(2) }}>
      <Escolha
        descricao="Forma do PDF"
        opcoes={[...OPCOES_DO_PDF.formaDaDieta]}
        valor={modo}
        aoMudar={(m) => gravar({ modo: m })}
      />
      <Texto variante="suave">{modo === 'SIMPLES' ? 'Só a dieta.' : 'Dieta e lista de compras.'}</Texto>
      {conteudo.variacoes.length > 1 ? (
        <Escolha chips rotulo="Quais variações" valor={uidDaVariacao ?? TODAS} aoMudar={setVariacao}
          opcoes={[{ valor: TODAS, rotulo: 'Todas as variações' }, ...conteudo.variacoes.map((v) => ({ valor: v.uid, rotulo: v.rotulo.trim() || 'Variação sem nome' }))]} />
      ) : null}
      {modo === 'DETALHADO' ? (
        <>
          {pedido.erro ? <MensagemErro texto={textoDoErro(pedido.erro)} erro={pedido.erro} tentarDeNovo={pedido.recarregar} /> : null}
          {esperandoFatores ? <Esqueleto /> : null}
          {base ? (
            <EscolhasDaLista conteudo={base} periodo={periodo} aoMudarPeriodo={(p) => gravar({ periodo: p })} escolhas={escolhas} aoMudarEscolhas={setEscolhas} />
          ) : null}
          <Interruptor rotulo="Mostrar FC e FCc" valor={fatores} aoMudar={(v) => gravar({ fatores: v })} ajuda="As quantidades já usam os fatores; isto só mostra as colunas." />
        </>
      ) : null}
      <Botao rotulo="Baixar PDF" Icone={FileDown} carregando={gerando} desabilitado={!base || esperandoFatores} motivo={esperandoFatores ? 'Buscando os fatores da biblioteca.' : undefined} aoTocar={() => void baixar()} />
    </View>
  );
}
