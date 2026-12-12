import { router, usePathname, type Href } from 'expo-router';
import { ArrowLeft, MessageSquare, Save, Tag } from 'lucide-react-native';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import {
  atualizarLayout,
  criarLayout,
  listarTemplatesMetaAprovados,
  obterLayout,
  type CatalogoMetaWhatsAppResponse,
  type LayoutDeEnvio,
  type LayoutRequest,
  type TemplateMetaAprovado,
} from '../../api/layouts';
import {
  contarVariaveisTemplateMeta,
  htmlParaWhatsapp,
  renderizarPreviaDeExemplo,
  renderizarTemplateMetaComTags,
  ROTULO_TIPO_ENVIO,
  ROTULO_TIPO_LAYOUT,
  tagsDesconhecidas,
  tagsDoTipoLayout,
  whatsappParaEmail,
  type TipoEnvio,
  type TipoLayout,
} from '../../dominio/tagsDeLayout';
import { mesmaTela } from '../../dominio/mesmaTela';
import { semAcento } from '../../dominio/telas';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho, type PassoDaTrilha } from '../../ui/Cabecalho';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { Interruptor } from '../../ui/Campos';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmFolha, type OpcaoDaFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Folha } from '../../ui/Folha';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, erroDeConexao, errosPorCampo, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { useGuardaDeSaida, useSaidaGuardada, useSairSemPerguntar } from '../../ui/GuardaDeSaida';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { EditorDocumentoRico, PreviaFolhaDocumento } from '../../ui/editor/EditorDocumentoRico';
import { EditorWhatsApp, PreviaBalaoWhatsApp, type EditorInserivelHandle } from '../../ui/editor/EditorWhatsApp';
import { PainelDeTags } from '../../ui/editor/PainelDeTags';
import { IndicadorDeSalvamento } from '../plano/IndicadorDeSalvamento';

const TIPOS_LAYOUT: readonly TipoLayout[] = [
  'ANIVERSARIO',
  'INTERESSADO',
  'BOAS_VINDAS_ACESSO',
  'ANAMNESE',
  'CONTRATO',
  'COBRANCA',
  'INADIMPLENCIA',
  'AGENDA',
  'REENGAJAMENTO',
  'SATISFACAO',
  'ALUNO_GERAL',
];

const TIPOS_ENVIO: readonly TipoEnvio[] = ['EMAIL', 'WHATSAPP', 'WHATSAPP_OFICIAL', 'IMPRESSAO'];

/** Área (medida) a partir da qual Mensagem, Prévia e Tags ficam lado a lado; abaixo, empilham e as tags viram o "Inserir tag". */
const AREA_PARA_TRES_COLUNAS = 880;
/** As três colunas não ficam mais baixas que isto (janela baixa: a página rola). */
const ALTURA_MINIMA_DAS_COLUNAS = 480;
/** O que a `Tela` e a raiz põem em volta da área das colunas: o recuo de cima, o vão depois do topo e o recuo de baixo. */
const FOLGA_EM_VOLTA_DAS_COLUNAS = espaco(2) * 3;

function ehTipoRico(tipo: TipoEnvio): boolean {
  return tipo === 'EMAIL' || tipo === 'IMPRESSAO';
}

function chaveDoTemplate(nome: string, idioma: string): string {
  return `${nome}::${idioma}`;
}

/** O que o formulário edita, a partir do layout salvo (ou dos valores de um layout novo). */
function valoresDoLayout(l: LayoutDeEnvio | null) {
  return {
    nome: l?.nome ?? '',
    tipoLayout: l?.tipoLayout ?? ('ANIVERSARIO' as TipoLayout),
    tipoEnvio: l?.tipoEnvio ?? ('WHATSAPP' as TipoEnvio),
    assunto: l?.assunto ?? '',
    conteudo: l?.conteudo ?? '',
    ativo: l?.ativo ?? true,
    padrao: l?.padrao ?? false,
    metaModeloNome: l?.metaModeloNome ?? null,
    metaModeloIdioma: l?.metaModeloIdioma ?? null,
    metaVariaveis: l?.metaVariaveis ?? [],
  };
}

export interface EditorDeLayoutProps {
  inicial: LayoutDeEnvio | null;
  aoVoltar: () => void;
  aoSalvo: (salvo: LayoutDeEnvio) => void;
}

export function EditorDeLayout({ inicial, aoVoltar, aoSalvo }: EditorDeLayoutProps) {
  const { pode, marca } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { largura, aoMedir } = useFaixaDeLargura();
  const largo = largura >= AREA_PARA_TRES_COLUNAS;
  const { height: alturaDaJanela } = useWindowDimensions();
  // Altura do topo (cabeçalho, alerta e Identificação): as colunas ficam com o resto da janela, todas com a mesma altura.
  const [alturaDoTopo, setAlturaDoTopo] = useState(0);
  const alturaDasColunas = Math.max(ALTURA_MINIMA_DAS_COLUNAS, alturaDaJanela - alturaDoTopo - FOLGA_EM_VOLTA_DAS_COLUNAS);
  const [tagsAbertas, setTagsAbertas] = useState(false);
  const caminho = usePathname();
  const podeAlterar = pode('LAYOUT_ALTERAR');
  const podeWhatsAppOficial = pode('WHATSAPP_ALTERAR');

  // A versão salva que o formulário editou: muda ao recarregar depois de um conflito (409), com a `versao` nova.
  const [base, setBase] = useState<LayoutDeEnvio | null>(inicial);
  const valoresBase = valoresDoLayout(base);
  const [nome, setNome] = useState(valoresBase.nome);
  const [tipoLayout, setTipoLayout] = useState<TipoLayout>(valoresBase.tipoLayout);
  const [tipoEnvio, setTipoEnvio] = useState<TipoEnvio>(valoresBase.tipoEnvio);
  const [assunto, setAssunto] = useState(valoresBase.assunto);
  const [conteudo, setConteudo] = useState(valoresBase.conteudo);
  const [ativo, setAtivo] = useState(valoresBase.ativo);
  const [padrao, setPadrao] = useState(valoresBase.padrao);
  const [metaModeloNome, setMetaModeloNome] = useState<string | null>(valoresBase.metaModeloNome);
  const [metaModeloIdioma, setMetaModeloIdioma] = useState<string | null>(valoresBase.metaModeloIdioma);
  const [metaVariaveis, setMetaVariaveis] = useState<readonly string[]>(valoresBase.metaVariaveis);

  const [buscaTipoLayout, setBuscaTipoLayout] = useState('');
  const [buscaTipoEnvio, setBuscaTipoEnvio] = useState('');
  const [buscaTemplate, setBuscaTemplate] = useState('');
  const [trocaPendente, setTrocaPendente] = useState<TipoEnvio | null>(null);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [errosApi, setErrosApi] = useState<Record<string, string>>({});
  const [conflito, setConflito] = useState(false);
  const [recarregando, setRecarregando] = useState(false);

  const editorRef = useRef<EditorInserivelHandle | null>(null);
  const nomeRef = useRef<TextInput>(null);
  const assuntoRef = useRef<TextInput>(null);
  // Só os campos de texto recebem foco; o conteúdo e os seletores da Meta mostram o erro no lugar.
  const camposComFoco = [['nome', nomeRef], ['assunto', assuntoRef]] as const;

  // Nada é salvo sozinho: com alteração pendente, Voltar, menu lateral e voltar do navegador perguntam antes.
  const atuais = { nome, tipoLayout, tipoEnvio, assunto, conteudo, ativo, padrao, metaModeloNome, metaModeloIdioma, metaVariaveis };
  const pendente = podeAlterar && JSON.stringify(atuais) !== JSON.stringify(valoresBase);
  useGuardaDeSaida(pendente, undefined, { nome });
  const { confirmar } = useSaidaGuardada();
  const sairSemPerguntar = useSairSemPerguntar();

  const tags = useMemo(() => tagsDoTipoLayout(tipoLayout), [tipoLayout]);

  const deveCarregarMeta = tipoEnvio === 'WHATSAPP_OFICIAL' && podeWhatsAppOficial;
  const catalogoMeta = useCarregar<CatalogoMetaWhatsAppResponse>(
    deveCarregarMeta ? 'layouts:meta-templates' : null,
    () => listarTemplatesMetaAprovados(),
  );

  const templateSelecionado: TemplateMetaAprovado | null = useMemo(() => {
    if (!metaModeloNome || !catalogoMeta.dados?.templates.length) return null;
    return (
      catalogoMeta.dados.templates.find(
        (t) => t.nome === metaModeloNome && (!metaModeloIdioma || t.idioma === metaModeloIdioma),
      ) ?? null
    );
  }, [catalogoMeta.dados, metaModeloNome, metaModeloIdioma]);

  const quantidadeVariaveisMeta = useMemo(() => {
    if (!templateSelecionado) return metaVariaveis.length;
    return Math.max(templateSelecionado.quantidadeVariaveis, contarVariaveisTemplateMeta(templateSelecionado.corpo));
  }, [templateSelecionado, metaVariaveis.length]);

  const opcoesTipoLayout = useMemo<OpcaoDaFolha<TipoLayout>[]>(() => {
    const termo = semAcento(buscaTipoLayout);
    return TIPOS_LAYOUT
      .map((v) => ({ valor: v, rotulo: ROTULO_TIPO_LAYOUT[v] }))
      .filter((o) => !termo || semAcento(o.rotulo).includes(termo));
  }, [buscaTipoLayout]);

  const opcoesTipoEnvio = useMemo<OpcaoDaFolha<TipoEnvio>[]>(() => {
    const termo = semAcento(buscaTipoEnvio);
    // Sem permissão do WhatsApp Oficial a opção some, salvo no layout que já é desse tipo (o valor atual continua legível).
    const oficialVisivel = podeWhatsAppOficial || inicial?.tipoEnvio === 'WHATSAPP_OFICIAL';
    return TIPOS_ENVIO
      .filter((v) => v !== 'WHATSAPP_OFICIAL' || oficialVisivel)
      .map((v) => ({ valor: v, rotulo: ROTULO_TIPO_ENVIO[v] }))
      .filter((o) => !termo || semAcento(o.rotulo).includes(termo));
  }, [buscaTipoEnvio, podeWhatsAppOficial, inicial?.tipoEnvio]);

  const opcoesTemplatesMeta = useMemo<OpcaoDaFolha<string>[]>(() => {
    const lista = catalogoMeta.dados?.templates ?? [];
    const termo = semAcento(buscaTemplate);
    return lista
      .map((t) => ({
        valor: chaveDoTemplate(t.nome, t.idioma),
        rotulo: `${t.nome} (${t.idioma})`,
        detalhe: `${t.categoria}${t.quantidadeVariaveis > 0 ? ` · ${t.quantidadeVariaveis} variáveis` : ''}`,
      }))
      .filter((o) => !termo || semAcento(`${o.rotulo} ${o.detalhe ?? ''}`).includes(termo));
  }, [catalogoMeta.dados, buscaTemplate]);

  const opcoesTagsParaVariavel = useMemo<OpcaoDaFolha<string>[]>(() => [
    { valor: '', rotulo: 'Nenhuma (vazia)' },
    ...tags.map((t) => ({ valor: t.codigo, rotulo: t.codigo, detalhe: t.descricao })),
  ], [tags]);

  const solicitarTrocaDeEnvio = (proximo: TipoEnvio) => {
    if (proximo === tipoEnvio) return;
    const entreRicoEWhatsApp =
      (ehTipoRico(tipoEnvio) && proximo === 'WHATSAPP') ||
      (tipoEnvio === 'WHATSAPP' && ehTipoRico(proximo));
    if (entreRicoEWhatsApp && conteudo.trim().length > 0) {
      setTrocaPendente(proximo);
      return;
    }
    setTipoEnvio(proximo);
  };

  const confirmarConversaoDeEnvio = (converter: boolean) => {
    if (!trocaPendente) return;
    const destino = trocaPendente;
    if (converter) {
      if (destino === 'WHATSAPP') {
        setConteudo((atual) => htmlParaWhatsapp(atual));
      } else if (tipoEnvio === 'WHATSAPP' && ehTipoRico(destino)) {
        setConteudo((atual) => whatsappParaEmail(atual));
      }
    }
    setTipoEnvio(destino);
    setTrocaPendente(null);
  };

  const escolherTemplateMeta = (chave: string) => {
    const encontrado = catalogoMeta.dados?.templates.find((t) => chaveDoTemplate(t.nome, t.idioma) === chave);
    if (!encontrado) return;
    setMetaModeloNome(encontrado.nome);
    setMetaModeloIdioma(encontrado.idioma);
    const qtd = Math.max(encontrado.quantidadeVariaveis, contarVariaveisTemplateMeta(encontrado.corpo));
    setMetaVariaveis(Array.from({ length: qtd }, () => ''));
  };

  const inserirTag = (codigo: string) => {
    if (!podeAlterar) return;
    if (tipoEnvio === 'WHATSAPP_OFICIAL') {
      if (quantidadeVariaveisMeta <= 0) {
        avisar('Este template não possui variáveis para mapear.', 'neutro');
        return;
      }
      setMetaVariaveis((atual) => {
        const proximo = Array.from({ length: quantidadeVariaveisMeta }, (_, i) => atual[i] ?? '');
        const vazia = proximo.findIndex((v) => !v.trim());
        if (vazia >= 0) {
          proximo[vazia] = codigo;
          return proximo;
        }
        avisar('Todas as variáveis já estão preenchidas. Troque alguma no seletor.', 'neutro');
        return atual;
      });
      return;
    }
    editorRef.current?.inserirNoCursor(codigo);
  };

  // Validação local
  const errosLocais = useMemo(() => {
    const e: Record<string, string> = {};
    if (!nome.trim()) e.nome = 'Informe o nome do layout.';
    if (tipoEnvio === 'WHATSAPP') {
      if (!conteudo.trim()) e.conteudo = 'Escreva o conteúdo da mensagem.';
      else if (conteudo.length > 4096) e.conteudo = 'A mensagem do WhatsApp pode ter no máximo 4.096 caracteres.';
      else {
        const invalidas = tagsDesconhecidas(conteudo, tags);
        if (invalidas.length > 0) e.conteudo = `Tags não permitidas neste tipo: ${invalidas.join(', ')}.`;
      }
    } else if (tipoEnvio === 'EMAIL' || tipoEnvio === 'IMPRESSAO') {
      if (!conteudo.trim()) e.conteudo = 'Escreva o conteúdo do documento.';
      else if (conteudo.length > 50000) e.conteudo = 'O conteúdo pode ter no máximo 50.000 caracteres.';
      else {
        const invalidas = tagsDesconhecidas(conteudo, tags);
        if (invalidas.length > 0) e.conteudo = `Tags não permitidas neste tipo: ${invalidas.join(', ')}.`;
      }
      if (tipoEnvio === 'EMAIL' && assunto.trim()) {
        const invalidasAssunto = tagsDesconhecidas(assunto, tags);
        if (invalidasAssunto.length > 0) e.assunto = `Tags não permitidas no assunto: ${invalidasAssunto.join(', ')}.`;
      }
    } else if (tipoEnvio === 'WHATSAPP_OFICIAL') {
      if (!metaModeloNome || !metaModeloIdioma) e.metaModeloNome = 'Escolha um template aprovado da Meta.';
      else if (quantidadeVariaveisMeta > 0 && metaVariaveis.slice(0, quantidadeVariaveisMeta).some((v) => !v.trim())) {
        e.metaVariaveis = 'Preencha todas as variáveis do template.';
      }
    }
    return e;
  }, [nome, tipoEnvio, conteudo, assunto, tags, metaModeloNome, metaModeloIdioma, quantidadeVariaveisMeta, metaVariaveis]);

  const salvar = () => {
    if (!podeAlterar) return;
    setTentou(true);
    setErrosApi({});
    setConflito(false);
    if (Object.keys(errosLocais).length > 0) {
      focarPrimeiroComErro(errosLocais, camposComFoco);
      return;
    }

    const conteudoMeta =
      tipoEnvio === 'WHATSAPP_OFICIAL' && templateSelecionado
        ? renderizarTemplateMetaComTags(templateSelecionado.corpo, metaVariaveis)
        : conteudo;

    const corpo: LayoutRequest = {
      nome: nome.trim(),
      tipoLayout,
      tipoEnvio,
      assunto: tipoEnvio === 'EMAIL' ? (assunto.trim() || null) : null,
      conteudo: tipoEnvio === 'WHATSAPP_OFICIAL' ? conteudoMeta : conteudo,
      metaModeloNome: tipoEnvio === 'WHATSAPP_OFICIAL' ? metaModeloNome : null,
      metaModeloIdioma: tipoEnvio === 'WHATSAPP_OFICIAL' ? metaModeloIdioma : null,
      metaVariaveis: tipoEnvio === 'WHATSAPP_OFICIAL' ? metaVariaveis.slice(0, quantidadeVariaveisMeta) : null,
      ativo,
      padrao: ativo ? padrao : false,
      versao: base?.versao ?? null,
    };

    setSalvando(true);
    const pedido = base ? atualizarLayout(base.id, corpo) : criarLayout(corpo);
    pedido.then(
      (salvo) => {
        setSalvando(false);
        avisar(base ? 'Layout salvo.' : 'Layout criado.', 'sucesso');
        // Sai sem perguntar e sem deixar a entrada da guarda no histórico da web.
        sairSemPerguntar(() => aoSalvo(salvo));
      },
      (err: unknown) => {
        setSalvando(false);
        if (codigoApi(err) === 'CONFLITO_EDICAO') {
          // O texto digitado fica na tela: só o "Recarregar versão atual" troca pelo que está salvo.
          setConflito(true);
          return;
        }
        const porCampo = errosPorCampo(err);
        if (codigoApi(err) === 'LAYOUT_NOME_EM_USO' && !porCampo.nome) {
          porCampo.nome = 'Já existe um layout com este nome.';
        }
        setErrosApi(porCampo);
        focarPrimeiroComErro(porCampo, camposComFoco);
        avisar(erroDeConexao(err) ? 'Sem conexão. Confira a internet e tente de novo.' : textoDoErro(err), 'perigo');
      },
    );
  };

  const recarregarVersaoAtual = () => {
    if (!base || recarregando) return;
    setRecarregando(true);
    obterLayout(base.id).then(
      (atual) => {
        setRecarregando(false);
        const v = valoresDoLayout(atual);
        setBase(atual);
        setNome(v.nome);
        setTipoLayout(v.tipoLayout);
        setTipoEnvio(v.tipoEnvio);
        setAssunto(v.assunto);
        setConteudo(v.conteudo);
        setAtivo(v.ativo);
        setPadrao(v.padrao);
        setMetaModeloNome(v.metaModeloNome);
        setMetaModeloIdioma(v.metaModeloIdioma);
        setMetaVariaveis(v.metaVariaveis);
        setErrosApi({});
        setTentou(false);
        setConflito(false);
      },
      (err: unknown) => {
        setRecarregando(false);
        avisar(erroDeConexao(err) ? 'Sem conexão. Confira a internet e tente de novo.' : textoDoErro(err), 'perigo');
      },
    );
  };

  const previaConteudo = useMemo(
    () => renderizarPreviaDeExemplo(conteudo, tipoEnvio, marca?.nome),
    [conteudo, tipoEnvio, marca?.nome],
  );
  const previaAssunto = useMemo(
    () => (tipoEnvio === 'EMAIL' && assunto.trim() ? renderizarPreviaDeExemplo(assunto, 'EMAIL', marca?.nome) : null),
    [tipoEnvio, assunto, marca?.nome],
  );

  const erroDe = (campo: string) => (tentou ? errosLocais[campo] : null) ?? errosApi[campo] ?? null;

  const numeroMetaFormatado = useMemo(() => {
    const d = catalogoMeta.dados;
    if (!d) return '—';
    const partes = [d.nomeVerificado, d.numeroExibicao].filter((p): p is string => !!p?.trim());
    return partes.length ? partes.join(' · ') : (d.phoneNumberId ?? 'Conectado');
  }, [catalogoMeta.dados]);

  // Trilha até o layout. O passo "Layouts" volta à lista pela guarda (o editor é um estado da tela da lista); o endereço é só
  // para o Ctrl+clique e precisa ser outro que o atual, senão a trilha o trataria como a mesma tela e não faria nada.
  const enderecoDaLista: Href = mesmaTela(caminho, '/treinador/layouts') ? '/treinador/configuracoes/layouts' : '/treinador/layouts';
  const sair = () => confirmar(aoVoltar);
  const trilha: PassoDaTrilha[] = [
    { rotulo: 'Configurações', href: '/treinador/configuracoes' },
    { rotulo: 'Layouts', href: enderecoDaLista, aoTocar: sair },
    { rotulo: base?.nome ?? 'Novo layout' },
  ];
  // "● Salvo" só para o que já existe salvo; layout novo mostra o estado só depois de mudar algo. Só leitura, nenhum.
  const situacao = salvando ? 'salvando' : pendente ? 'pendente' : 'salvo';
  const comIndicador = podeAlterar && (!!base || pendente || salvando);

  const dasTags = {
    tags,
    titulo: 'Tags disponíveis',
    dica: tipoEnvio === 'WHATSAPP_OFICIAL' ? 'Toque numa tag para preencher a próxima variável vazia.' : 'Toque numa tag para inserir na posição do cursor.',
    desabilitado: !podeAlterar || (tipoEnvio === 'WHATSAPP_OFICIAL' && (!templateSelecionado || quantidadeVariaveisMeta <= 0)),
  };
  const abrirTags = () => setTagsAbertas(true);

  // Mensagem (~40%), Prévia (~35%) e Tags (~25%), lado a lado com a mesma altura; no estreito, empilhadas e sem a coluna das
  // tags (o "Inserir tag" abre a mesma lista).
  const colunas = (mensagem: ReactNode, previa: ReactNode) =>
    largo ? (
      <View style={[estilos.colunas, { height: alturaDasColunas }]} testID="colunas-do-layout">
        <View style={estilos.colMensagem}>{mensagem}</View>
        <View style={estilos.colPrevia}>{previa}</View>
        <View style={estilos.colTags}><PainelDeTags {...dasTags} aoEscolher={inserirTag} variante="coluna" /></View>
      </View>
    ) : (
      <View style={estilos.empilhado}>
        {mensagem}
        {previa}
      </View>
    );

  return (
    <View style={estilos.raiz} onLayout={aoMedir}>
      <View style={estilos.topo} onLayout={(e) => setAlturaDoTopo(Math.round(e.nativeEvent.layout.height))}>
        <Cabecalho
          titulo={inicial ? 'Editar layout' : 'Novo layout'}
          subtitulo={base?.nome}
          trilha={trilha}
          setaNaTrilha
          acoesNaLinha
          voltar="/treinador/layouts"
          aoVoltar={sair}
          descricao="Monte a mensagem e use as tags para preencher os dados de cada pessoa automaticamente."
          acoes={
            <View style={estilos.acoes} accessibilityRole="toolbar" accessibilityLabel="Ações do layout">
              {comIndicador ? <IndicadorDeSalvamento situacao={situacao} salvoAs={null} /> : null}
              <Botao rotulo="Voltar" tipo="secundario" Icone={ArrowLeft} aoTocar={sair} />
              {podeAlterar ? <Botao rotulo="Salvar layout" Icone={Save} aoTocar={salvar} carregando={salvando} /> : null}
            </View>
          }
        />

        {conflito ? (
          <Alerta
            tom="atencao"
            texto="Outra pessoa alterou este layout enquanto você editava. O seu texto continua aqui: copie o que quiser manter e recarregue para ver a versão atual."
          >
            <View style={estilos.acaoDoAlerta}>
              <Botao rotulo="Recarregar versão atual" tipo="secundario" carregando={recarregando} aoTocar={recarregarVersaoAtual} />
            </View>
          </Alerta>
        ) : null}

        <Cartao titulo="Identificação">
          {/* Grade: Nome (metade) · Tipo de layout · Tipo de envio; embaixo Ativo e Padrão, nas mesmas bordas. */}
          <View style={largo ? estilos.linhaDaGrade : estilos.empilhado}>
            <View style={largo ? estilos.metade : null}>
              <Campo
                ref={nomeRef}
                rotulo="Nome do layout *"
                valor={nome}
                aoMudar={setNome}
                maxLength={120}
                editable={podeAlterar}
                erro={erroDe('nome')}
                placeholder="Ex.: Parabéns no WhatsApp"
              />
            </View>
            <View style={largo ? estilos.quarto : null}>
              <EscolhaEmFolha<TipoLayout>
                rotulo="Tipo de layout *"
                rotuloEmCima
                valor={tipoLayout}
                opcoes={opcoesTipoLayout}
                aoMudar={setTipoLayout}
                desabilitado={!podeAlterar}
                busca={{ valor: buscaTipoLayout, aoMudar: setBuscaTipoLayout, rotulo: 'Buscar tipo de layout' }}
              />
            </View>
            <View style={largo ? estilos.quarto : null}>
              <EscolhaEmFolha<TipoEnvio>
                rotulo="Tipo de envio *"
                rotuloEmCima
                valor={tipoEnvio}
                opcoes={opcoesTipoEnvio}
                aoMudar={solicitarTrocaDeEnvio}
                desabilitado={!podeAlterar}
                busca={{ valor: buscaTipoEnvio, aoMudar: setBuscaTipoEnvio, rotulo: 'Buscar tipo de envio' }}
              />
            </View>
          </View>
          {podeAlterar ? (
            <View style={largo ? estilos.linhaDaGrade : estilos.empilhado}>
              <View style={largo ? estilos.metade : null}>
                <Interruptor
                  rotulo="Ativo"
                  ajuda="Só layouts ativos aparecem na hora de enviar."
                  valor={ativo}
                  aoMudar={(v) => {
                    setAtivo(v);
                    if (!v) setPadrao(false);
                  }}
                />
              </View>
              <View style={largo ? estilos.metadeDaDireita : null}>
                {/* Layout inativo não pode ser o padrão: no lugar do interruptor, o motivo. */}
                {ativo ? (
                  <Interruptor
                    rotulo="Padrão"
                    ajuda="Vem escolhido ao enviar este tipo de mensagem."
                    valor={padrao}
                    aoMudar={setPadrao}
                  />
                ) : (
                  <View style={estilos.padraoIndisponivel}>
                    <Texto variante="rotulo" cor={cores.textoSuave}>Padrão</Texto>
                    <Texto variante="pequeno">Só um layout ativo pode ser o padrão.</Texto>
                  </View>
                )}
              </View>
            </View>
          ) : (
            <CampoLeitura rotulo="Situação" valor={!ativo ? 'Inativo' : padrao ? 'Ativo · padrão' : 'Ativo'} />
          )}
        </Cartao>
      </View>

      {tipoEnvio === 'WHATSAPP'
        ? colunas(
            <EditorWhatsApp
              ref={editorRef}
              rotulo="Mensagem do WhatsApp"
              valor={conteudo}
              aoMudar={setConteudo}
              erro={erroDe('conteudo')}
              desabilitado={!podeAlterar}
              limite={4096}
              tags={tags}
              aoInserirTag={abrirTags}
              preencher={largo}
            />,
            <PreviaBalaoWhatsApp textoRenderizado={previaConteudo} titulo="Prévia no WhatsApp" preencher={largo} />,
          )
        : null}

      {ehTipoRico(tipoEnvio)
        ? colunas(
            <View style={[estilos.painel, largo ? estilos.cresce : null, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
              {tipoEnvio === 'EMAIL' ? (
                <Campo
                  ref={assuntoRef}
                  rotulo="Assunto sugerido"
                  valor={assunto}
                  aoMudar={setAssunto}
                  maxLength={200}
                  editable={podeAlterar}
                  erro={erroDe('assunto')}
                  placeholder="Ex.: Boas-vindas à #CONSULTORIA.NOME#"
                />
              ) : null}
              {largo ? null : (
                <View style={estilos.inserirTag}>
                  <Botao rotulo="Inserir tag" tipo="secundario" Icone={Tag} aoTocar={abrirTags}
                    desabilitado={!podeAlterar} motivo="Só quem pode alterar layouts insere tags." />
                </View>
              )}
              <EditorDocumentoRico
                ref={editorRef}
                rotulo={tipoEnvio === 'EMAIL' ? 'Conteúdo do e-mail' : 'Conteúdo para impressão'}
                valor={conteudo}
                aoMudar={setConteudo}
                erro={erroDe('conteudo')}
                desabilitado={!podeAlterar}
                permitirLinks={tipoEnvio === 'EMAIL'}
                limite={50000}
                preencher={largo}
              />
            </View>,
            <View style={[estilos.painel, largo ? estilos.cresce : null, { backgroundColor: cores.superficie, borderColor: cores.divisor }]}>
              <ScrollView style={largo ? estilos.cresce : null} contentContainerStyle={estilos.rolagemDaPrevia}>
                <PreviaFolhaDocumento
                  conteudo={previaConteudo}
                  titulo={tipoEnvio === 'EMAIL' ? 'Prévia do e-mail' : 'Prévia de impressão'}
                  consultoriaNome={marca?.nome}
                  assuntoEmail={previaAssunto}
                  preencher={largo}
                />
              </ScrollView>
            </View>,
          )
        : null}

      {tipoEnvio === 'WHATSAPP_OFICIAL' ? (
        <View style={estilos.blocoMeta}>
          {!podeWhatsAppOficial ? (
            <Cartao titulo="WhatsApp Oficial (Meta)">
              <Texto variante="suave">
                Seu perfil não tem permissão para configurar o WhatsApp Oficial. Peça ao administrador da consultoria.
              </Texto>
            </Cartao>
          ) : catalogoMeta.erro ? (
            <MensagemErro
              texto={`Não foi possível consultar os templates da Meta. ${textoDoErro(catalogoMeta.erro)}`}
              erro={catalogoMeta.erro}
              tentarDeNovo={catalogoMeta.recarregar}
            />
          ) : !catalogoMeta.dados ? (
            <Esqueleto texto="Carregando templates aprovados da Meta" cartoes={2} />
          ) : !catalogoMeta.dados.whatsappHabilitado || !catalogoMeta.dados.conectado ? (
            <Cartao titulo="WhatsApp Oficial não conectado">
              <Texto variante="suave">
                Conecte a conta do WhatsApp Oficial da Meta para escolher templates aprovados e mapear as variáveis.
              </Texto>
              <LinhaDeAcoes>
                <Botao
                  rotulo="Configurar WhatsApp oficial"
                  Icone={MessageSquare}
                  aoTocar={() => router.push('/treinador/whatsapp')}
                />
              </LinhaDeAcoes>
            </Cartao>
          ) : catalogoMeta.dados.metaIndisponivel ? (
            <MensagemErro
              texto="A API da Meta não respondeu agora. Tente novamente em instantes."
              tentarDeNovo={catalogoMeta.recarregar}
            />
          ) : (
            <View style={largo ? estilos.duasColunasMeta : estilos.empilhado}>
              <View style={largo ? estilos.colConfigMeta : estilos.empilhado}>
                <Cartao titulo="Template aprovado da Meta">
                  <View style={estilos.camposMeta}>
                    <CampoLeitura rotulo="Número" valor={numeroMetaFormatado} />
                    <EscolhaEmFolha<string>
                      rotulo="Template aprovado *"
                      valor={metaModeloNome && metaModeloIdioma ? chaveDoTemplate(metaModeloNome, metaModeloIdioma) : ''}
                      opcoes={opcoesTemplatesMeta}
                      aoMudar={escolherTemplateMeta}
                      rotuloDoValor="Escolher template"
                      desabilitado={!podeAlterar}
                      busca={{ valor: buscaTemplate, aoMudar: setBuscaTemplate, rotulo: 'Buscar template aprovado' }}
                      textoVazio="Nenhum template aprovado encontrado nesta conta."
                    />
                    {erroDe('metaModeloNome') ? <MensagemDeErro erro={erroDe('metaModeloNome')} /> : null}

                    {templateSelecionado && quantidadeVariaveisMeta > 0 ? (
                      <View style={estilos.variaveisMeta}>
                        <Texto variante="rotulo">Mapeamento de variáveis</Texto>
                        <Texto variante="pequeno">
                          Toque numa tag para preencher a próxima variável vazia.
                        </Texto>
                        {Array.from({ length: quantidadeVariaveisMeta }, (_, indice) => (
                          <EscolhaEmFolha<string>
                            key={indice}
                            rotulo={`Variável ${indice + 1}`}
                            valor={metaVariaveis[indice] ?? ''}
                            opcoes={opcoesTagsParaVariavel}
                            aoMudar={(codigo) =>
                              setMetaVariaveis((atual) => {
                                const proximo = Array.from({ length: quantidadeVariaveisMeta }, (_, i) => atual[i] ?? '');
                                proximo[indice] = codigo;
                                return proximo;
                              })
                            }
                            rotuloDoValor="Escolher tag"
                            desabilitado={!podeAlterar}
                          />
                        ))}
                        {erroDe('metaVariaveis') ? <MensagemDeErro erro={erroDe('metaVariaveis')} /> : null}
                      </View>
                    ) : null}

                    {templateSelecionado ? (
                      <View style={[estilos.cartaoTemplateMeta, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
                        <View style={estilos.topoTemplateMeta}>
                          <Texto variante="pequeno">Prévia do template da Meta (somente leitura)</Texto>
                          <Selo texto={templateSelecionado.categoria} tipo="neutro" pilula />
                        </View>
                        {templateSelecionado.cabecalho ? (
                          <Texto style={estilos.cabecalhoMeta}>{templateSelecionado.cabecalho}</Texto>
                        ) : null}
                        <Texto>{renderizarTemplateMetaComTags(templateSelecionado.corpo, metaVariaveis)}</Texto>
                        {templateSelecionado.rodape ? (
                          <Texto variante="pequeno">{templateSelecionado.rodape}</Texto>
                        ) : null}
                      </View>
                    ) : null}
                  </View>
                </Cartao>
              </View>
              <View style={largo ? estilos.colTagsMeta : null}>
                <PainelDeTags {...dasTags} aoEscolher={inserirTag} />
              </View>
            </View>
          )}
        </View>
      ) : null}

      <PainelConfirmacao
        visivel={trocaPendente !== null}
        titulo="Converter o conteúdo ao trocar o tipo de envio?"
        mensagem="Você já digitou texto neste layout. Deseja converter a formatação para o novo formato ou manter o texto como está?"
        rotuloCancelar="Cancelar"
        rotuloConfirmar="Manter como está"
        aoConfirmar={() => confirmarConversaoDeEnvio(false)}
        acaoPrincipal={{ rotulo: 'Converter conteúdo', aoTocar: () => confirmarConversaoDeEnvio(true) }}
        aoCancelar={() => setTrocaPendente(null)}
      />

      {/* A mesma lista da coluna de tags: no estreito é o único caminho até ela. Escolher fecha e insere no cursor. */}
      {tagsAbertas ? (
        <Folha visivel titulo="Inserir tag" aoFechar={() => setTagsAbertas(false)}>
          <PainelDeTags
            {...dasTags}
            aoEscolher={(codigo) => {
              setTagsAbertas(false);
              inserirTag(codigo);
            }}
          />
        </Folha>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(2) },
  topo: { gap: espaco(2) },
  acoes: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1) },
  // Nome = metade; cada tipo = um quarto. Embaixo, a metade da direita começa onde começa o "Tipo de layout": a base de
  // `espaco(2)` repõe o vão que a linha de cima tem a mais.
  linhaDaGrade: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2) },
  metade: { flexGrow: 2, flexBasis: 0, minWidth: 0 },
  metadeDaDireita: { flexGrow: 2, flexBasis: espaco(2), minWidth: 0 },
  quarto: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  padraoIndisponivel: { gap: 2, minHeight: ALVO_TOQUE, justifyContent: 'center' },
  acaoDoAlerta: { marginTop: espaco(1), alignItems: 'flex-start' },
  empilhado: { gap: espaco(2) },
  colunas: { flexDirection: 'row', alignItems: 'stretch', gap: espaco(2) },
  colMensagem: { flex: 4, minWidth: 0 },
  colPrevia: { flex: 3.5, minWidth: 0 },
  colTags: { flex: 2.5, minWidth: 0 },
  cresce: { flex: 1, minHeight: 0 },
  painel: { borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1.5) },
  inserirTag: { alignItems: 'flex-start' },
  rolagemDaPrevia: { flexGrow: 1 },
  blocoMeta: { gap: espaco(1.5) },
  duasColunasMeta: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  colConfigMeta: { flex: 1, minWidth: 0 },
  colTagsMeta: { width: 290, flexShrink: 0 },
  camposMeta: { gap: espaco(1.5) },
  variaveisMeta: { gap: espaco(1) },
  cartaoTemplateMeta: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1) },
  topoTemplateMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1) },
  cabecalhoMeta: { fontFamily: fontes.negrito, fontSize: 15 },
});
