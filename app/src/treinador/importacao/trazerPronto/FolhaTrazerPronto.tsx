import { useEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';

import { iniciarLeituraDoPlano, leiturasDoPlano, type AlvoDoPlano, type EtapaDaLeitura, type LeituraDto, type PropostaDoPlano } from '../../../api/leituras';
import { RecusaDaLeitura } from '../../../dominio/arquivoNoEditor';
import { BYTES_POR_ARQUIVO, IA_BLOQUEADA, SEM_CREDITOS_IA } from '../../../dominio/importacaoAssistida';
import { motivoDoArquivo, type AbaDaOrigem } from '../../../dominio/trazerPronto';
import { acompanharLeitura, esquecerLeitura, leituraPendente } from '../../../servicos/leitura';
import { useSessao } from '../../../sessao/SessaoProvider';
import { ALVO_TOQUE, espaco, LARGURA_MENU_LATERAL } from '../../../tema/tokens';
import { Botao } from '../../../ui/Botao';
import { Alerta } from '../../../ui/Estados';
import { type ItemComIcone, ListaComIcones } from '../../../ui/ListaComIcones';
import { Texto } from '../../../ui/Texto';
import { useFecharComAviso } from '../../../comunidade/useFecharComAviso';
import { arquivoSolto, escolherArquivoDoEditor, type ArquivoDoEditor } from '../escolherArquivoDoEditor';
import { formulario } from '../formularioDaImportacao';
import { EsperaDaLeitura } from './EsperaDaLeitura';
import { JanelaDoTrazer, type PassoDoTrazer } from './JanelaDoTrazer';
import { PassoOrigem, type EstadoDoArquivo } from './PassoOrigem';

type Passo = PassoDoTrazer;
const SEM_CREDITOS_NA_CONFERENCIA = 'Os créditos de IA acabaram: fica o que o sistema reconheceu.';

/**
 * "Trazer pronto" (22/12, `docs/planos/trazer-pronto-22-12.md`): a janela única dos editores da pasta, em três passos (Origem →
 * Conferir → Pronto). Aqui moram os passos, o texto e o arquivo; o que foi lido (`L`), a conferência e o que "trazer" faz são do
 * editor (`FolhaTrazerTreino`, `FolhaTrazerDieta`, `FolhaTrazerMobilidade`). Nada muda no rascunho antes do "Trazer para o editor". O texto e o arquivo
 * ficam só na memória desta janela: nem em log nem no aparelho.
 *
 * Arquivo e texto com sobra vão à leitura única (`/leituras`). O texto é lido na hora no aparelho; a IA só completa o que
 * faltou e dá para voltar à leitura anterior. Fechar não cancela: ao reabrir, a leitura guardada aparece.
 *
 * A janela em si (etapas, altura fixa no PC, foco) é a `JanelaDoTrazer`, a mesma dos alimentos da biblioteca.
 */
export function FolhaTrazerPronto<L>({
  titulo, rotuloDoTexto, exemplo, comArquivo, comecarPeloTexto, espera, avisoDaBiblioteca, alvo, alunoId, chaveDaLeitura, lerTexto, nadaNoTexto, daProposta, sobrou, aoLer,
  conferencia, contagem, resumo, comoEntra, aviso: avisoDoPronto, impedimento, aoTrazer, aoFechar, children,
}: {
  titulo: string;
  rotuloDoTexto: string;
  exemplo: string;
  /** Pode ler arquivo (chave ligada e permissão); sem isso a janela é só de colar. */
  comArquivo: boolean;
  /** Abre em "Colar texto" (o atalho `?colar=1` da Importação). */
  comecarPeloTexto?: boolean;
  /** Por que ainda não dá para ler (a biblioteca carregando). */
  espera: string | null;
  avisoDaBiblioteca: string | null;
  alvo: AlvoDoPlano;
  /** Editor do plano de um aluno: o servidor só manda à IA se o portão de saúde dele deixar. */
  alunoId: string | null;
  /** Uma por editor: a leitura que ficou pendente ao fechar só aparece na mesma janela. */
  chaveDaLeitura: string;
  /** O que o texto diz, ou `null` quando nada foi reconhecido (aí vale o `nadaNoTexto`). */
  lerTexto: (texto: string) => L | null;
  nadaNoTexto: string;
  /** A proposta do servidor pronta para conferir; lança {@link RecusaDaLeitura} quando não há o que trazer. */
  daProposta: (proposta: PropostaDoPlano) => L;
  /** Ficou linha não reconhecida ou nome sem par: vale pedir à IA. */
  sobrou: (lido: L) => boolean;
  aoLer: (lido: L) => void;
  /** O passo Conferir, montado pelo editor com o `PassoConferir`. */
  conferencia: ReactNode;
  contagem: { entram: number; pendentes: number };
  /** "3 sessões · 14 exercícios". */
  resumo: string;
  /** Onde o conteúdo entra e o que muda no plano (passo Pronto). */
  comoEntra: ItemComIcone[];
  /** O que ainda vale acertar antes de trazer, com o caminho de volta à conferência. Não impede. */
  aviso?: { titulo: string; texto: string; rotulo: string } | null;
  /** Por que não dá para trazer (limite do plano). */
  impedimento: string | null;
  aoTrazer: () => void;
  aoFechar: () => void;
  /** Folha por cima desta (escolher da biblioteca). */
  children?: ReactNode;
}) {
  const { emTeste, importacaoPorImagemHabilitada } = useSessao();
  const comImagem = importacaoPorImagemHabilitada;
  const podeCompletar = comArquivo && !emTeste;
  // O mesmo corte da `Folha`: daqui para cima ela é centralizada, na altura do conteúdo.
  const noCentro = useWindowDimensions().width >= LARGURA_MENU_LATERAL;
  const [passo, setPasso] = useState<Passo>('origem');
  const [aba, setAba] = useState<AbaDaOrigem>(!comArquivo || comecarPeloTexto || emTeste ? 'texto' : 'arquivo');
  const [texto, setTexto] = useState('');
  const [erroDoTexto, setErroDoTexto] = useState<string | null>(null);
  const [arquivo, setArquivo] = useState<EstadoDoArquivo>({ estado: 'parado' });
  // O texto que está na conferência (`null` = veio do arquivo ou nada lido): voltar sem mexer nele não desfaz o que foi conferido.
  const [textoLido, setTextoLido] = useState<string | null>(null);
  // A leitura em curso: começar outra, desistir ou fechar descarta a resposta que chegar depois.
  const vez = useRef(0);
  const desistidas = useRef(new Set<number>());
  useEffect(() => () => { vez.current += 1; }, []);
  const [correndo, setCorrendo] = useState<{ etapa: EtapaDaLeitura | null; desde: number } | null>(null);
  // A leitura que ficou de antes de a janela fechar.
  const [guardada, setGuardada] = useState<LeituraDto<PropostaDoPlano> | null>(null);
  // O que o aparelho tinha lido do texto antes de a IA completar.
  const [anterior, setAnterior] = useState<{ lido: L } | null>(null);
  // Por que a IA não completou (nulo = completou ou nem foi chamada).
  const [avisoDaIa, setAvisoDaIa] = useState<string | null>(null);
  // Cada leitura nova remonta a conferência (ela fixa as dúvidas ao abrir).
  const [versao, setVersao] = useState(0);
  const receberLido = (lido: L) => { aoLer(lido); setVersao((v) => v + 1); };

  useEffect(() => {
    const id = leituraPendente(chaveDaLeitura);
    if (!id) return undefined;
    let vivo = true;
    leiturasDoPlano.buscar(id).then((l) => {
      if (!vivo) return;
      if (l.estado === 'FALHOU') esquecerLeitura(chaveDaLeitura);
      else setGuardada(l);
    }, () => esquecerLeitura(chaveDaLeitura));
    return () => { vivo = false; };
  }, [chaveDaLeitura]);

  /** A proposta foi usada ou recusada: some daqui e do servidor. */
  const descartar = () => {
    const id = leituraPendente(chaveDaLeitura);
    if (!id) return;
    esquecerLeitura(chaveDaLeitura);
    void leiturasDoPlano.cancelar(id).catch(() => undefined);
  };
  // Sem aluno é um modelo: a API recusa o pedido que não diz de quem é.
  const dizerDeQuem = (dados: FormData) => dados.append(alunoId ? 'alunoId' : 'modelo', alunoId || 'true');
  const acompanhar = async (iniciar: () => Promise<LeituraDto<PropostaDoPlano>>, aoPronta: (p: PropostaDoPlano) => void, aoFalhar: (erro: unknown) => void) => {
    vez.current += 1;
    const esta = vez.current;
    setGuardada(null);
    setAvisoDaIa(null);
    setCorrendo({ etapa: null, desde: Date.now() });
    try {
      const inicial = await iniciar();
      if (desistidas.current.has(esta)) { void leiturasDoPlano.cancelar(inicial.id).catch(() => undefined); return; }
      const proposta = await acompanharLeitura(chaveDaLeitura, inicial, leiturasDoPlano, {
        aoAndar: (etapa) => { if (esta === vez.current) setCorrendo((c) => c && { ...c, etapa }); },
        parou: () => esta !== vez.current,
      });
      if (!proposta || esta !== vez.current) return;
      setCorrendo(null);
      aoPronta(proposta);
    } catch (erro) {
      if (esta !== vez.current) return;
      setCorrendo(null);
      aoFalhar(erro);
    }
  };
  const desistir = () => {
    desistidas.current.add(vez.current);
    vez.current += 1;
    setCorrendo(null);
    descartar();
  };

  const { fechar, aviso } = useFecharComAviso(true, texto.trim() !== '' || arquivo.estado === 'lido' || passo !== 'origem', aoFechar);

  const conferirTexto = () => {
    if (texto === textoLido) { setPasso('conferir'); return; }
    const lido = lerTexto(texto);
    const completar = podeCompletar && (lido === null || sobrou(lido));
    if (lido === null && !completar) { setErroDoTexto(nadaNoTexto); return; }
    setAnterior(null);
    setAvisoDaIa(null);
    setArquivo({ estado: 'parado' });
    if (lido !== null) {
      receberLido(lido);
      setTextoLido(texto);
      setPasso('conferir');
    }
    if (!completar) return;
    const semIa = () => {
      descartar();
      if (lido === null) setErroDoTexto(nadaNoTexto);
    };
    void acompanhar(() => {
      const dados = new FormData();
      dados.append('alvo', alvo);
      dados.append('texto', texto);
      dizerDeQuem(dados);
      return iniciarLeituraDoPlano(dados);
    }, (proposta) => {
      if (!proposta.lidoComIa) {
        semIa();
        if (proposta.aviso === IA_BLOQUEADA) {
          if (lido === null) setErroDoTexto(`${proposta.avisos[0]} ${nadaNoTexto}`);
          else setAvisoDaIa(proposta.avisos[0]);
          return;
        }
        if (proposta.aviso !== SEM_CREDITOS_IA) return;
        if (lido === null) setErroDoTexto(`Os créditos de IA acabaram. ${nadaNoTexto}`);
        else setAvisoDaIa(SEM_CREDITOS_NA_CONFERENCIA);
        return;
      }
      try {
        receberLido(daProposta(proposta));
      } catch {
        semIa();
        return;
      }
      if (lido !== null) setAnterior({ lido });
      else { setTextoLido(texto); setPasso('conferir'); }
    }, () => {
      if (lido === null) setErroDoTexto(nadaNoTexto);
      else setAvisoDaIa('A IA não completou: fica o que o sistema reconheceu.');
    });
  };
  const conferirProposta = (nome: string, tamanho?: number | null) => (proposta: PropostaDoPlano) => {
    try {
      receberLido(daProposta(proposta));
    } catch (erro) {
      descartar();
      setArquivo({ estado: 'erro', nome, erro: proposta.aviso === SEM_CREDITOS_IA
        ? new RecusaDaLeitura('Os créditos de IA acabaram e o sistema não reconheceu o arquivo sem ela. Cole o texto.')
        : proposta.aviso === IA_BLOQUEADA ? new RecusaDaLeitura(`${proposta.avisos[0]} Cole o texto.`) : erro });
      return;
    }
    if (proposta.aviso === SEM_CREDITOS_IA) setAvisoDaIa(SEM_CREDITOS_NA_CONFERENCIA);
    setAnterior(null);
    setTextoLido(null);
    setArquivo({ estado: 'lido', nome, tamanho });
    setPasso('conferir');
  };
  const ler = (escolhido: ArquivoDoEditor) => {
    const motivo = motivoDoArquivo(escolhido, comImagem, BYTES_POR_ARQUIVO);
    if (motivo) { setArquivo({ estado: 'erro', nome: escolhido.nome, erro: new RecusaDaLeitura(motivo) }); return; }
    setArquivo({ estado: 'lendo', nome: escolhido.nome, tamanho: escolhido.tamanho });
    void acompanhar(async () => {
      const dados = await formulario(escolhido);
      dados.append('alvo', alvo);
      dizerDeQuem(dados);
      return iniciarLeituraDoPlano(dados);
    }, conferirProposta(escolhido.nome, escolhido.tamanho), (erro) => setArquivo({ estado: 'erro', nome: escolhido.nome, erro }));
  };
  const escolher = () => {
    const esta = vez.current;
    escolherArquivoDoEditor(comImagem).then((e) => { if (e && esta === vez.current) ler(e); }, (erro: unknown) => setArquivo({ estado: 'erro', erro }));
  };
  const remover = () => {
    desistir();
    setArquivo({ estado: 'parado' });
  };
  const soltar = (arquivos: File[]) => {
    if (arquivos.length > 1) setArquivo({ estado: 'erro', erro: new RecusaDaLeitura('Solte um arquivo por vez.') });
    else ler(arquivoSolto(arquivos[0]));
  };

  // O motivo do botão desabilitado (e o aviso das dúvidas) fica à esquerda, na linha dos botões: embaixo dele, aumentaria o rodapé.
  const motivo = passo === 'origem' ? (aba === 'texto' ? (texto.trim() ? espera : 'Cole o texto primeiro.') : null)
    : passo === 'pronto' ? impedimento
      : correndo ? 'Aguarde a IA ou siga sem ela.'
        : contagem.entram === 0 ? 'Tudo foi ignorado: não há o que trazer.'
          : contagem.pendentes === 0 ? null
            : contagem.pendentes === 1 ? '1 item com dúvida entra como está.' : `${contagem.pendentes} itens com dúvida entram como estão.`;
  const acoes = passo === 'origem' ? (
    <>
      <Botao key="cancelar" rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
      {aba === 'texto' ? (
        <Botao key="conferir" rotulo="Conferir" aoTocar={conferirTexto} carregando={correndo !== null} desabilitado={!texto.trim() || espera !== null} />
      ) : arquivo.estado === 'lido' ? <Botao key="conferir" rotulo="Conferir" aoTocar={() => setPasso('conferir')} />
        // Em Arquivo a leitura já leva à conferência, sem botão. No celular os botões são empilhados: o lugar dele fica, para o rodapé não encolher.
        : noCentro ? null : (
          <View style={estilos.lugarDoConferir}>
            {correndo ? null : <Texto variante="pequeno" style={estilos.centro}>A leitura começa ao escolher o arquivo.</Texto>}
          </View>
        )}
    </>
  ) : passo === 'conferir' ? (
    <>
      <Botao key="voltar" rotulo="Voltar" tipo="secundario" aoTocar={() => setPasso('origem')} />
      <Botao key="continuar" rotulo="Continuar" aoTocar={() => setPasso('pronto')} desabilitado={contagem.entram === 0 || correndo !== null} />
    </>
  ) : (
    <>
      <Botao key="revisar" rotulo="Voltar" tipo="secundario" aoTocar={() => setPasso('conferir')} />
      <Botao key="trazer" rotulo="Trazer para o editor" aoTocar={() => { descartar(); aoTrazer(); }} desabilitado={impedimento !== null} />
    </>
  );

  const conteudo = passo === 'origem' ? (
    <>
      {guardada ? (
        <Alerta tom={guardada.estado === 'PRONTA' ? 'sucesso' : 'atencao'} texto={guardada.estado === 'PRONTA' ? 'Sua leitura ficou pronta.' : 'Sua leitura ainda está em andamento.'}>
          <View style={estilos.acoes}>
            <Botao rotulo="Ver a leitura" tipo="secundario" tamanho="pequeno" desabilitado={espera !== null} motivo={espera ?? undefined}
              aoTocar={() => void acompanhar(() => Promise.resolve(guardada), conferirProposta('Leitura anterior'), (erro) => setArquivo({ estado: 'erro', erro }))} />
            <Botao rotulo="Descartar" tipo="fantasma" tamanho="pequeno" aoTocar={() => { setGuardada(null); descartar(); }} />
          </View>
        </Alerta>
      ) : null}
      <PassoOrigem comArquivo={comArquivo} aba={aba} aoMudarAba={setAba} texto={texto} aoMudarTexto={(t) => { setTexto(t); setErroDoTexto(null); }}
        rotuloDoTexto={rotuloDoTexto} exemplo={exemplo} erroDoTexto={erroDoTexto} avisoDaBiblioteca={avisoDaBiblioteca}
        arquivo={arquivo} espera={espera} comImagem={comImagem} comIa={podeCompletar} preencher={noCentro} aoEscolher={escolher} aoRemover={remover} aoSoltar={soltar} />
    </>
  ) : passo === 'conferir' && correndo ? (
    <>
      <Texto variante="subtitulo" nivel={3} aria-live="polite">Completando com a IA…</Texto>
      <EsperaDaLeitura etapa={correndo.etapa} desde={correndo.desde} />
      <Botao rotulo="Seguir sem a IA" tipo="secundario" aoTocar={desistir} />
    </>
  ) : passo === 'conferir' ? (
    <>
      {avisoDaIa ? <Alerta tom="atencao" texto={avisoDaIa} /> : null}
      {anterior ? (
        <View style={estilos.acoes}>
          <Botao rotulo="Voltar à leitura sem IA" tipo="fantasma" tamanho="pequeno" aoTocar={() => { receberLido(anterior.lido); setAnterior(null); }} />
        </View>
      ) : null}
      <View key={versao} style={estilos.corpo}>{conferencia}</View>
    </>
  ) : (
    <>
      <Texto variante="titulo" nivel={3}>{resumo}</Texto>
      <ListaComIcones itens={comoEntra} compacta />
      {avisoDoPronto ? (
        <Alerta tom="atencao" titulo={avisoDoPronto.titulo} texto={avisoDoPronto.texto}>
          <Botao rotulo={avisoDoPronto.rotulo} tipo="secundario" aoTocar={() => setPasso('conferir')} style={estilos.noInicio} />
        </Alerta>
      ) : null}
    </>
  );

  return (
    <JanelaDoTrazer titulo={titulo} passo={passo} aoAbrirPasso={setPasso} rodape={acoes} aoFechar={fechar}
      // Sempre com uma linha: no celular ela fica acima dos botões, e aparecer ou sumir mudaria a altura do rodapé.
      status={passo === 'origem' && correndo ? <EsperaDaLeitura etapa={correndo.etapa} desde={correndo.desde} />
        : <Texto variante="pequeno" aria-live="polite" accessibilityLiveRegion="polite">{motivo ?? ' '}</Texto>}
      porCima={<>{children}{aviso}</>}>
      {conteudo}
    </JanelaDoTrazer>
  );
}

const estilos = StyleSheet.create({
  lugarDoConferir: { minHeight: ALVO_TOQUE, justifyContent: 'center' },
  centro: { textAlign: 'center' },
  corpo: { gap: espaco(2) },
  noInicio: { alignSelf: 'flex-start' },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
