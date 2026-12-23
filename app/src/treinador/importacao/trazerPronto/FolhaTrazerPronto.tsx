import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

import { assistenteVisivel } from '../../../dominio/agente';
import { RecusaDaLeitura } from '../../../dominio/arquivoNoEditor';
import { BYTES_POR_ARQUIVO } from '../../../dominio/importacaoAssistida';
import { motivoDoArquivo, type AbaDaOrigem } from '../../../dominio/trazerPronto';
import { useSessao } from '../../../sessao/SessaoProvider';
import { espaco, LARGURA_FOLHA_LARGA } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Folha } from '../../../ui/Folha';
import { type ItemComIcone, ListaComIcones } from '../../../ui/ListaComIcones';
import { Texto } from '../../../ui/Texto';
import { useFecharComAviso } from '../../../comunidade/useFecharComAviso';
import { useAgente } from '../../agente/agente';
import { arquivoSolto, escolherArquivoDoEditor, type ArquivoDoEditor } from '../escolherArquivoDoEditor';
import { IndicadorDeEtapas } from '../planilhaCompleta/IndicadorDeEtapas';
import { type LeituraComAssistente, OfertaDoAssistente } from './OfertaDoAssistente';
import { PassoOrigem, type EstadoDoArquivo } from './PassoOrigem';

type Passo = 'origem' | 'conferir' | 'pronto';
const PASSOS = [{ etapa: 'origem', rotulo: 'Origem' }, { etapa: 'conferir', rotulo: 'Conferir' }, { etapa: 'pronto', rotulo: 'Pronto' }] as const;

/**
 * "Trazer pronto" (22/12, `docs/planos/trazer-pronto-22-12.md`): a janela única dos editores da pasta, em três passos (Origem →
 * Conferir → Pronto). Aqui moram os passos, o texto e o arquivo; o que foi lido (`L`), a conferência e o que "trazer" faz são do
 * editor (`FolhaTrazerTreino`, `FolhaTrazerDieta`, `FolhaTrazerMobilidade`). Nada muda no rascunho antes do "Trazer para o editor". O texto e o arquivo
 * ficam só na memória desta janela: nem em log nem no aparelho. Com o `assistente`, o texto que o leitor não entendeu pode ser
 * lido pela IA, só no toque (gasta créditos).
 */
export function FolhaTrazerPronto<L>({
  titulo, rotuloDoTexto, exemplo, comArquivo, semIA = false, comecarPeloTexto, espera, avisoDaBiblioteca, lerTexto, nadaNoTexto, lerArquivo, aoLer,
  conferencia, contagem, resumo, comoEntra, impedimento, assistente, aoTrazer, aoFechar, children,
}: {
  titulo: string;
  rotuloDoTexto: string;
  exemplo: string;
  /** Pode ler arquivo (chave ligada e permissão); sem isso a janela é só de colar. */
  comArquivo: boolean;
  /** O arquivo é lido só pelo texto, sem provedor de IA (mobilidade): só PDF e DOCX e sem o aviso de privacidade. */
  semIA?: boolean;
  /** Abre em "Colar texto" (o atalho `?colar=1` da Importação). */
  comecarPeloTexto?: boolean;
  /** Por que ainda não dá para ler (a biblioteca carregando). */
  espera: string | null;
  avisoDaBiblioteca: string | null;
  /** O que o texto diz, ou `null` quando nada foi reconhecido (aí vale o `nadaNoTexto`). */
  lerTexto: (texto: string) => L | null;
  nadaNoTexto: string;
  lerArquivo: (arquivo: ArquivoDoEditor) => Promise<L>;
  aoLer: (lido: L) => void;
  /** O passo Conferir, montado pelo editor com o `PassoConferir`. */
  conferencia: ReactNode;
  contagem: { entram: number; pendentes: number };
  /** "3 sessões · 14 exercícios". */
  resumo: string;
  /** Onde o conteúdo entra e o que muda no plano (passo Pronto). */
  comoEntra: ItemComIcone[];
  /** Por que não dá para trazer (limite do plano). */
  impedimento: string | null;
  /** A leitura pela IA deste editor (a mobilidade não tem) e quantos trechos o leitor do app deixou sem entender. */
  assistente?: { ler: (texto: string) => Promise<LeituraComAssistente<L>>; naoEntendidas: number };
  aoTrazer: () => void;
  aoFechar: () => void;
  /** Folha por cima desta (escolher da biblioteca). */
  children?: ReactNode;
}) {
  const { emTeste, importacaoPorImagemHabilitada, agenteHabilitado, pode } = useSessao();
  // No teste grátis a leitura por IA é fechada, como a do arquivo.
  const comAssistente = assistente !== undefined && !emTeste && assistenteVisivel(agenteHabilitado, pode);
  const agente = useAgente();
  const [ia, setIa] = useState<{ estado: 'parado' | 'lendo' } | { estado: 'erro'; erro: unknown } | { estado: 'lido'; creditos: number }>({ estado: 'parado' });
  const interpretando = ia.estado === 'lendo';
  const comImagem = importacaoPorImagemHabilitada && !semIA;
  const [passo, setPasso] = useState<Passo>('origem');
  const [aba, setAba] = useState<AbaDaOrigem>(!comArquivo || comecarPeloTexto || emTeste ? 'texto' : 'arquivo');
  const [texto, setTexto] = useState('');
  const [erroDoTexto, setErroDoTexto] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<EstadoDoArquivo>({ estado: 'parado' });
  // O texto que está na conferência (`null` = veio do arquivo ou nada lido): voltar sem mexer nele não desfaz o que foi conferido.
  const [textoLido, setTextoLido] = useState<string | null>(null);
  const [largura, setLargura] = useState(0);
  // A leitura em curso: trocar de aba, escolher outro arquivo ou fechar descarta a resposta que chegar depois.
  const vez = useRef(0);
  useEffect(() => () => { vez.current += 1; }, []);

  // O passo novo recebe o foco (o botão que o abriu sumiu do rodapé) e o leitor de tela diz onde a pessoa está.
  const corpo = useRef<View>(null);
  const passoFocado = useRef<Passo>('origem');
  useEffect(() => {
    if (passoFocado.current === passo) return;
    passoFocado.current = passo;
    if (Platform.OS === 'web') (corpo.current as unknown as HTMLElement | null)?.focus?.();
  }, [passo]);

  const lendo = arquivo.estado === 'lendo';
  const { fechar, aviso } = useFecharComAviso(true, texto.trim() !== '' || lendo || interpretando || arquivo.estado === 'lido' || passo !== 'origem', aoFechar);

  const mudarAba = (nova: AbaDaOrigem) => {
    vez.current += 1;
    if (lendo) setArquivo({ estado: 'parado' });
    if (interpretando) setIa({ estado: 'parado' });
    setAba(nova);
  };
  const conferirTexto = () => {
    if (texto !== textoLido) {
      const lido = lerTexto(texto);
      if (lido === null) { setErroDoTexto(nadaNoTexto); return; }
      aoLer(lido);
      setTextoLido(texto);
      setArquivo({ estado: 'parado' });
      setIa({ estado: 'parado' });
    }
    setPasso('conferir');
  };
  const ler = (escolhido: ArquivoDoEditor) => {
    const motivo = motivoDoArquivo(escolhido, comImagem, BYTES_POR_ARQUIVO);
    if (motivo) { setArquivo({ estado: 'erro', erro: new RecusaDaLeitura(motivo) }); return; }
    vez.current += 1;
    const esta = vez.current;
    setArquivo({ estado: 'lendo', nome: escolhido.nome });
    lerArquivo(escolhido).then((lido) => {
      if (esta !== vez.current) return;
      aoLer(lido);
      setTextoLido(null);
      setArquivo({ estado: 'lido', nome: escolhido.nome });
      setPasso('conferir');
    }, (erro: unknown) => { if (esta === vez.current) setArquivo({ estado: 'erro', erro }); });
  };
  const interpretar = () => {
    if (!assistente || interpretando) return;
    vez.current += 1;
    const esta = vez.current;
    setIa({ estado: 'lendo' });
    assistente.ler(texto).then(({ lido, creditos }) => {
      agente?.relerSaldo();
      if (esta !== vez.current) return;
      aoLer(lido);
      setTextoLido(texto);
      setErroDoTexto(null);
      setArquivo({ estado: 'parado' });
      setIa({ estado: 'lido', creditos });
      setPasso('conferir');
    }, (erro: unknown) => {
      agente?.relerSaldo();
      if (esta === vez.current) setIa({ estado: 'erro', erro });
    });
  };
  const oferta = (explicacao: string) => (
    <OfertaDoAssistente explicacao={explicacao} lendo={interpretando} erro={ia.estado === 'erro' ? ia.erro : null} aoInterpretar={interpretar} />
  );
  const escolher = () => {
    const esta = vez.current;
    escolherArquivoDoEditor(comImagem).then((e) => { if (e && esta === vez.current) ler(e); }, (erro: unknown) => setArquivo({ estado: 'erro', erro }));
  };
  const soltar = (arquivos: File[]) => {
    if (arquivos.length > 1) setArquivo({ estado: 'erro', erro: new RecusaDaLeitura('Solte um arquivo por vez.') });
    else ler(arquivoSolto(arquivos[0]));
  };

  const acoes = passo === 'origem' ? (
    <>
      <Botao key="cancelar" rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
      {aba === 'texto' ? (
        <Botao key="conferir" rotulo="Conferir" aoTocar={conferirTexto} desabilitado={!texto.trim() || espera !== null || interpretando}
          motivo={texto.trim() ? espera ?? undefined : 'Cole o texto primeiro.'} />
      ) : arquivo.estado === 'lido' ? <Botao key="conferir" rotulo="Conferir" aoTocar={() => setPasso('conferir')} /> : null}
    </>
  ) : passo === 'conferir' ? (
    <>
      <Botao key="voltar" rotulo="Voltar" tipo="secundario" aoTocar={() => setPasso('origem')} />
      <Botao key="continuar" rotulo="Continuar" aoTocar={() => setPasso('pronto')} desabilitado={contagem.entram === 0 || interpretando}
        motivo={interpretando ? undefined : 'Tudo foi ignorado: não há o que trazer.'} />
    </>
  ) : (
    <>
      <Botao key="revisar" rotulo="Voltar" tipo="secundario" aoTocar={() => setPasso('conferir')} />
      <Botao key="trazer" rotulo="Trazer para o editor" aoTocar={aoTrazer} desabilitado={impedimento !== null} motivo={impedimento ?? undefined} />
    </>
  );

  return (
    <Folha visivel titulo={titulo} largura={LARGURA_FOLHA_LARGA} telaCheiaNoCelular aoFechar={fechar} rodape={acoes}
      statusDoRodape={passo === 'conferir' && contagem.entram > 0 && contagem.pendentes > 0
        ? <Texto variante="pequeno">{contagem.pendentes === 1 ? '1 item com dúvida entra como está.' : `${contagem.pendentes} itens com dúvida entram como estão.`}</Texto> : undefined}
      faixa={(
        <View onLayout={(e) => setLargura(Math.round(e.nativeEvent.layout.width))}>
          <IndicadorDeEtapas etapas={PASSOS} atual={passo} largura={largura} nomesSempre rotuloDaLista="Etapas do Trazer pronto" aoVoltarPara={setPasso} />
        </View>
      )}>
      <View ref={corpo} role="group" aria-label={`Etapa ${PASSOS.find((p) => p.etapa === passo)?.rotulo}`} tabIndex={-1} style={[estilos.corpo, SEM_ANEL]}>
        {passo === 'origem' ? (
          <PassoOrigem comArquivo={comArquivo} semIA={semIA} aba={aba} aoMudarAba={mudarAba} texto={texto} aoMudarTexto={(t) => { setTexto(t); setErroDoTexto(null); if (ia.estado === 'erro') setIa({ estado: 'parado' }); }}
            rotuloDoTexto={rotuloDoTexto} exemplo={exemplo} erroDoTexto={erroDoTexto} avisoDaBiblioteca={avisoDaBiblioteca} textoTravado={interpretando}
            oferta={comAssistente && erroDoTexto ? oferta('O leitor do app não entendeu este texto. O assistente de IA pode interpretar.') : null}
            arquivo={arquivo} espera={espera} comImagem={comImagem} aoEscolher={escolher} aoSoltar={soltar} />
        ) : passo === 'conferir' ? (
          <>
            {ia.estado === 'lido' ? (
              <Texto variante="suave">{`O assistente leu o texto e usou ${ia.creditos === 1 ? '1 crédito' : `${ia.creditos} créditos`}. Confira tudo antes de trazer.`}</Texto>
            ) : comAssistente && textoLido !== null && assistente.naoEntendidas > 0
              ? oferta(`${assistente.naoEntendidas === 1 ? '1 trecho do texto não foi entendido' : `${assistente.naoEntendidas} trechos do texto não foram entendidos`}. O assistente de IA pode ler o texto inteiro de novo; o que você acertou aqui é substituído.`)
              : null}
            {conferencia}
          </>
        ) : (
          <>
            <Texto variante="titulo" nivel={3}>{resumo}</Texto>
            <ListaComIcones itens={comoEntra} compacta />
          </>
        )}
      </View>
      {children}
      {aviso}
    </Folha>
  );
}

/** O corpo só recebe foco pelo código (troca de passo): sem anel, como o título das telas, e sem rolar para fora o respiro do topo. */
const SEM_ANEL = Platform.OS === 'web' ? ({ outlineWidth: 0, scrollMarginTop: espaco(2) } as unknown as ViewStyle) : null;

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
});
