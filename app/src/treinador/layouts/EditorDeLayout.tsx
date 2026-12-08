import { router } from 'expo-router';
import { ArrowLeft, MessageSquare, Save } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  atualizarLayout,
  criarLayout,
  listarTemplatesMetaAprovados,
  type CatalogoMetaWhatsAppResponse,
  type LayoutDeEnvio,
  type LayoutRequest,
  type TemplateMetaAprovado,
} from '../../api/layouts';
import { Switch } from '../../components/ui/switch';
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
import { semAcento } from '../../dominio/telas';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmFolha, type OpcaoDaFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { codigoApi, errosPorCampo, textoDoErro } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { EditorDocumentoRico, PreviaFolhaDocumento } from '../../ui/editor/EditorDocumentoRico';
import { EditorWhatsApp, PreviaBalaoWhatsApp, type EditorInserivelHandle } from '../../ui/editor/EditorWhatsApp';
import { PainelDeTags } from '../../ui/editor/PainelDeTags';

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

function ehTipoRico(tipo: TipoEnvio): boolean {
  return tipo === 'EMAIL' || tipo === 'IMPRESSAO';
}

function chaveDoTemplate(nome: string, idioma: string): string {
  return `${nome}::${idioma}`;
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
  const largo = largura >= 1024;
  const podeAlterar = pode('LAYOUT_ALTERAR');
  const podeWhatsAppOficial = pode('WHATSAPP_ALTERAR');

  const [nome, setNome] = useState(inicial?.nome ?? '');
  const [tipoLayout, setTipoLayout] = useState<TipoLayout>(inicial?.tipoLayout ?? 'ANIVERSARIO');
  const [tipoEnvio, setTipoEnvio] = useState<TipoEnvio>(inicial?.tipoEnvio ?? 'WHATSAPP');
  const [assunto, setAssunto] = useState(inicial?.assunto ?? '');
  const [conteudo, setConteudo] = useState(inicial?.conteudo ?? '');
  const [ativo, setAtivo] = useState(inicial?.ativo ?? true);
  const [padrao, setPadrao] = useState(inicial?.padrao ?? false);
  const [metaModeloNome, setMetaModeloNome] = useState<string | null>(inicial?.metaModeloNome ?? null);
  const [metaModeloIdioma, setMetaModeloIdioma] = useState<string | null>(inicial?.metaModeloIdioma ?? null);
  const [metaVariaveis, setMetaVariaveis] = useState<string[]>(inicial?.metaVariaveis ?? []);

  const [buscaTipoLayout, setBuscaTipoLayout] = useState('');
  const [buscaTipoEnvio, setBuscaTipoEnvio] = useState('');
  const [buscaTemplate, setBuscaTemplate] = useState('');
  const [trocaPendente, setTrocaPendente] = useState<TipoEnvio | null>(null);
  const [tentou, setTentou] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [errosApi, setErrosApi] = useState<Record<string, string>>({});

  const editorRef = useRef<EditorInserivelHandle | null>(null);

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

  // Ajusta o tamanho do array de variáveis quando o template muda.
  useEffect(() => {
    if (tipoEnvio !== 'WHATSAPP_OFICIAL' || !templateSelecionado) return;
    const qtd = Math.max(templateSelecionado.quantidadeVariaveis, contarVariaveisTemplateMeta(templateSelecionado.corpo));
    setMetaVariaveis((atual) => {
      if (atual.length === qtd) return atual;
      return Array.from({ length: qtd }, (_, i) => atual[i] ?? '');
    });
  }, [tipoEnvio, templateSelecionado]);

  const opcoesTipoLayout = useMemo<OpcaoDaFolha<TipoLayout>[]>(() => {
    const termo = semAcento(buscaTipoLayout);
    return TIPOS_LAYOUT
      .map((v) => ({ valor: v, rotulo: ROTULO_TIPO_LAYOUT[v] }))
      .filter((o) => !termo || semAcento(o.rotulo).includes(termo));
  }, [buscaTipoLayout]);

  const opcoesTipoEnvio = useMemo<OpcaoDaFolha<TipoEnvio>[]>(() => {
    const termo = semAcento(buscaTipoEnvio);
    return TIPOS_ENVIO
      .map((v) => ({ valor: v, rotulo: ROTULO_TIPO_ENVIO[v] }))
      .filter((o) => !termo || semAcento(o.rotulo).includes(termo));
  }, [buscaTipoEnvio]);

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
    if (Object.keys(errosLocais).length > 0) return;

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
      versao: inicial?.versao ?? null,
    };

    setSalvando(true);
    const pedido = inicial ? atualizarLayout(inicial.id, corpo) : criarLayout(corpo);
    pedido.then(
      (salvo) => {
        setSalvando(false);
        avisar(inicial ? 'Layout salvo.' : 'Layout criado.', 'sucesso');
        aoSalvo(salvo);
      },
      (err: unknown) => {
        setSalvando(false);
        if (codigoApi(err) === 'CONFLITO_EDICAO') {
          avisar('Outra pessoa alterou este layout. Volte à lista e abra novamente.', 'neutro');
          return;
        }
        const porCampo = errosPorCampo(err);
        if (codigoApi(err) === 'LAYOUT_NOME_EM_USO' && !porCampo.nome) {
          porCampo.nome = 'Já existe um layout com este nome.';
        }
        setErrosApi(porCampo);
        avisar(textoDoErro(err), 'perigo');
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

  return (
    <View style={estilos.raiz} onLayout={aoMedir}>
      <Cabecalho
        titulo={inicial ? 'Editar layout' : 'Novo layout'}
        subtitulo={inicial ? inicial.nome : 'Monte o modelo e use as tags para preencher dados automaticamente.'}
        acoes={
          <LinhaDeAcoes>
            <Botao rotulo="Voltar" tipo="secundario" Icone={ArrowLeft} aoTocar={aoVoltar} />
            {podeAlterar ? (
              <Botao rotulo="Salvar layout" Icone={Save} aoTocar={salvar} carregando={salvando} />
            ) : null}
          </LinhaDeAcoes>
        }
      />

      <Cartao titulo="Identificação">
        <View style={[estilos.identificacao, largo ? estilos.identificacaoLarga : null]}>
          <View style={estilos.campoNome}>
            <Campo
              rotulo="Nome do Layout *"
              valor={nome}
              aoMudar={setNome}
              maxLength={120}
              editable={podeAlterar}
              erro={erroDe('nome')}
              placeholder="Ex.: Parabéns no WhatsApp"
            />
          </View>
          <View style={estilos.seletores}>
            <EscolhaEmFolha<TipoLayout>
              rotulo="Tipo Layout *"
              valor={tipoLayout}
              opcoes={opcoesTipoLayout}
              aoMudar={setTipoLayout}
              desabilitado={!podeAlterar}
              busca={{ valor: buscaTipoLayout, aoMudar: setBuscaTipoLayout, rotulo: 'Buscar tipo de layout' }}
            />
            <EscolhaEmFolha<TipoEnvio>
              rotulo="Tipo de Envio *"
              valor={tipoEnvio}
              opcoes={opcoesTipoEnvio}
              aoMudar={solicitarTrocaDeEnvio}
              desabilitado={!podeAlterar}
              busca={{ valor: buscaTipoEnvio, aoMudar: setBuscaTipoEnvio, rotulo: 'Buscar tipo de envio' }}
            />
          </View>
          <View style={estilos.interruptores}>
            <View style={estilos.interruptorItem}>
              <Switch
                accessibilityLabel="Ativo"
                checked={ativo}
                disabled={!podeAlterar}
                onCheckedChange={(v) => {
                  setAtivo(v);
                  if (!v) setPadrao(false);
                }}
              />
              <Texto variante="rotulo">Ativo</Texto>
            </View>
            <View style={estilos.interruptorItem}>
              <Switch
                accessibilityLabel="Padrão"
                checked={ativo && padrao}
                disabled={!podeAlterar || !ativo}
                onCheckedChange={setPadrao}
              />
              <Texto variante="rotulo">Padrão</Texto>
            </View>
          </View>
        </View>
      </Cartao>

      {tipoEnvio === 'WHATSAPP' ? (
        <View style={largo ? estilos.tresColunas : estilos.empilhado}>
          <View style={largo ? estilos.colEditor : null}>
            <EditorWhatsApp
              ref={editorRef}
              rotulo="Mensagem do WhatsApp"
              valor={conteudo}
              aoMudar={setConteudo}
              erro={erroDe('conteudo')}
              desabilitado={!podeAlterar}
              maxLength={4096}
              placeholder="Escreva a mensagem e clique nas tags ao lado para inserir..."
            />
          </View>
          <View style={largo ? estilos.colPrevia : null}>
            <PreviaBalaoWhatsApp textoRenderizado={previaConteudo} titulo="Prévia no WhatsApp" />
          </View>
          <View style={largo ? estilos.colTags : null}>
            <PainelDeTags
              tags={tags}
              aoEscolher={inserirTag}
              titulo="Tags disponíveis"
              dica="Clique numa tag para inserir no cursor."
              desabilitado={!podeAlterar}
            />
          </View>
        </View>
      ) : null}

      {ehTipoRico(tipoEnvio) ? (
        <View style={estilos.blocoRico}>
          {tipoEnvio === 'EMAIL' ? (
            <Campo
              rotulo="Assunto sugerido"
              valor={assunto}
              aoMudar={setAssunto}
              maxLength={200}
              editable={podeAlterar}
              erro={erroDe('assunto')}
              placeholder="Ex.: Boas-vindas à #CONSULTORIA.NOME#"
            />
          ) : null}
          <View style={largo ? estilos.tresColunas : estilos.empilhado}>
            <View style={largo ? estilos.colEditor : null}>
              <EditorDocumentoRico
                ref={editorRef}
                rotulo={tipoEnvio === 'EMAIL' ? 'Conteúdo do e-mail' : 'Conteúdo para impressão'}
                valor={conteudo}
                aoMudar={setConteudo}
                erro={erroDe('conteudo')}
                desabilitado={!podeAlterar}
                permitirLinks={tipoEnvio === 'EMAIL'}
                maxLength={50000}
              />
            </View>
            <View style={largo ? estilos.colPrevia : null}>
              <PreviaFolhaDocumento
                conteudo={previaConteudo}
                titulo={tipoEnvio === 'EMAIL' ? 'Prévia do e-mail' : 'Prévia de impressão'}
                consultoriaNome={marca?.nome}
                assuntoEmail={previaAssunto}
              />
            </View>
            <View style={largo ? estilos.colTags : null}>
              <PainelDeTags
                tags={tags}
                aoEscolher={inserirTag}
                titulo="Tags disponíveis"
                dica="Clique numa tag para inserir no cursor."
                desabilitado={!podeAlterar}
              />
            </View>
          </View>
        </View>
      ) : null}

      {tipoEnvio === 'WHATSAPP_OFICIAL' ? (
        <View style={estilos.blocoMeta}>
          {!podeWhatsAppOficial ? (
            <Cartao titulo="WhatsApp Oficial (Meta)">
              <Texto variante="suave">
                Seu perfil não tem permissão para configurar o WhatsApp Oficial (WHATSAPP_ALTERAR). Peça ao administrador da consultoria.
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
                          Clique numa tag ao lado para preencher a próxima variável vazia.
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
              <View style={largo ? estilos.colTags : null}>
                <PainelDeTags
                  tags={tags}
                  aoEscolher={inserirTag}
                  titulo="Tags disponíveis"
                  dica="Clique numa tag ao lado para preencher a próxima variável vazia."
                  desabilitado={!podeAlterar || !templateSelecionado || quantidadeVariaveisMeta <= 0}
                />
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
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { gap: espaco(2) },
  identificacao: { gap: espaco(1.5) },
  identificacaoLarga: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1.5) },
  campoNome: { flex: 1, minWidth: 240 },
  seletores: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  interruptores: { flexDirection: 'row', alignItems: 'center', gap: espaco(2), paddingVertical: espaco(0.5) },
  interruptorItem: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  blocoRico: { gap: espaco(1.5) },
  blocoMeta: { gap: espaco(1.5) },
  empilhado: { gap: espaco(1.5) },
  tresColunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  colEditor: { flex: 1.2, minWidth: 0 },
  colPrevia: { flex: 1, minWidth: 0 },
  colTags: { width: 290, flexShrink: 0 },
  duasColunasMeta: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1.5) },
  colConfigMeta: { flex: 1, minWidth: 0 },
  camposMeta: { gap: espaco(1.5) },
  variaveisMeta: { gap: espaco(1) },
  cartaoTemplateMeta: { borderWidth: 1, borderRadius: RAIO_CONTROLE, padding: espaco(1.5), gap: espaco(1) },
  topoTemplateMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: espaco(1) },
  cabecalhoMeta: { fontFamily: fontes.negrito, fontSize: 15 },
});
