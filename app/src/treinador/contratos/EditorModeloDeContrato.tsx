import * as DocumentPicker from 'expo-document-picker';
import { ArrowLeft, Eye, FileText, FileUp, Save, Sparkles } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, View, type TextInput } from 'react-native';

import {
  alterarModeloDeContrato, criarModeloDeContrato, importarDocxDeModelo, importarPdfDeModelo, LIMITES_DO_CONTRATO, listarModelosDeContrato,
  type ModeloDeContrato,
} from '../../api/contratos';
import { TEXTO_DE_EXEMPLO_DO_MODELO } from '../../dominio/contratos';
import {
  MODELOS_DE_CONTRATO_PRONTOS, renderizarPreviaContratoDeExemplo, ROTULO_MODALIDADE_CONTRATO, TAGS_DE_CONTRATO,
  type ModalidadeSugeridaContrato, type ModeloDeContratoPronto,
} from '../../dominio/modelosDeContratoProntos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho, type PassoDaTrilha } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { VisualizadorPdf } from '../../contratos/VisualizadorPdf';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { AREA_PARA_TRES_COLUNAS, TresColunasDoDocumento, useAlturaDasColunas } from '../../ui/editor/TresColunasDoDocumento';
import { EditorDocumentoRico, PreviaFolhaDocumento, type EditorInserivelHandle } from '../../ui/editor/EditorDocumentoRico';
import { PainelDeTags } from '../../ui/editor/PainelDeTags';
import { Alerta, MensagemErro } from '../../ui/Estados';
import { codigoApi, erroDeConexao, errosPorCampo, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { useGuardaDeSaida, useSaidaGuardada } from '../../ui/GuardaDeSaida';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useFaixaDeLargura } from '../../ui/useFaixaDeLargura';
import { IndicadorDeSalvamento } from '../plano/IndicadorDeSalvamento';
import { OpcaoDeModelo } from '../plano/OpcaoDeModelo';
import { FolhaColarTextoDoContrato } from './FolhaColarTextoDoContrato';

const SEM_INTERNET = 'Confira a internet e tente de novo.';
const ARQUIVO_GRANDE = 'O arquivo passa de 1 MB, o limite para importar. Use um arquivo menor ou cole o texto.';
/** Texto (~40%), prévia (~40%) e tags (~20%), na área de trabalho do Editar layout (`TresColunasDoDocumento`). */
const PROPORCOES = [4, 4, 2] as const;
const DICA_DO_SUGERIR = 'Ao gerar o contrato de um aluno com essa forma de cobrança, o app já escolhe este modelo; você pode trocar na hora.';
const AVISO_DA_TAG = (lista: string) => `Tag desconhecida: ${lista}. O modelo salva assim, mas só gera contrato depois de trocar por uma da lista.`;

type OpcaoModalidade = ModalidadeSugeridaContrato | 'NENHUMA';
interface AlertaDoEditor { tom: 'perigo' | 'atencao'; texto: string; recarregar?: boolean }
type Arquivo = 'docx' | 'pdf';
/** O texto lido (Word, PDF ou colado) esperando "Trazer para o editor"; o aviso é o de sucesso. */
interface Importado { html: string; aviso: string; nomeSugerido?: string }
type Substituicao = { tipo: 'pronto'; pronto: ModeloDeContratoPronto } | ({ tipo: 'importado' } & Importado);

/** Word e PDF: o seletor de arquivo, a rota e o aviso de sucesso (a resposta das duas rotas é a mesma). */
const ARQUIVOS: Record<Arquivo, { tipos: string[]; enviar: typeof importarDocxDeModelo; aviso: string }> = {
  docx: { tipos: ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.docx'], enviar: importarDocxDeModelo, aviso: 'Documento Word importado.' },
  pdf: { tipos: ['application/pdf', '.pdf'], enviar: importarPdfDeModelo, aviso: 'Texto do PDF importado.' },
};

/** Texto com conteúdo de verdade (o editor rico deixa `<p></p>` quando está vazio). */
const temTexto = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, ' ').trim() !== '';

const OPCOES_MODALIDADE: readonly { valor: OpcaoModalidade; rotulo: string }[] = [
  { valor: 'NENHUMA', rotulo: 'Nenhuma' },
  { valor: 'RECORRENTE', rotulo: ROTULO_MODALIDADE_CONTRATO.RECORRENTE },
  { valor: 'PARCELADO_FIXO', rotulo: ROTULO_MODALIDADE_CONTRATO.PARCELADO_FIXO },
  { valor: 'SALDO_ABERTO', rotulo: ROTULO_MODALIDADE_CONTRATO.SALDO_ABERTO },
  { valor: 'AVISTA', rotulo: ROTULO_MODALIDADE_CONTRATO.AVISTA },
];

/**
 * Editor de modelo de contrato (14/12, `docs/planos/contratos-telas-14-12.md`, pedido B), no arranjo do Editar layout:
 * - Cabeçalho dos editores (trilha, título, "● Salvo / Alterações não salvas" e "Importar", "Começar de um modelo pronto" e
 *   "Salvar modelo"), sem grudar ao rolar.
 * - Identificação numa linha: "Nome do modelo" (~1/3) e "Sugerir automaticamente para" (o ⓘ explica).
 * - `TresColunasDoDocumento` (a mesma peça do Editar layout): texto, prévia no visualizador do contrato da ficha (folha branca,
 *   zoom, dados de exemplo) e as tags, com a mesma altura até a base da janela; no estreito, texto e prévia empilham e as
 *   tags vêm pelo "Inserir tag" da barra do texto. A tag desconhecida é só aviso (quem recusa ao salvar é a API, 422).
 * - Com alteração não salva, sair (Voltar, menu, trilha, voltar do navegador) pergunta antes, com "Salvar e sair"
 *   (`useGuardaDeSaida`); "Usar modelo" e o "Trazer para o editor" das três formas de importar (sempre depois da prévia)
 *   pedem confirmação antes de trocar um texto já alterado.
 */
export function EditorModeloDeContrato({
  modelo,
  modeloProntoInicial,
  abrirImportar = false,
  podeAlterar,
  aoSalvar,
  aoFechar,
}: {
  modelo: ModeloDeContrato | null;
  modeloProntoInicial?: ModeloDeContratoPronto | null;
  /** Chega com o "Importar" aberto (o ponto de partida "Importar" de Modelos e regras). */
  abrirImportar?: boolean;
  podeAlterar: boolean;
  aoSalvar: (m: ModeloDeContrato) => void;
  aoFechar: () => void;
}) {
  const { marca } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { largura, aoMedir } = useFaixaDeLargura();
  const largo = largura >= AREA_PARA_TRES_COLUNAS;
  const { altura: alturaDasColunas, aoMedirTopo } = useAlturaDasColunas();
  const [tagsAbertas, setTagsAbertas] = useState(false);

  const [atual, setAtual] = useState(modelo);
  const base = atual
    ? { nome: atual.nome, texto: atual.texto, modalidade: (atual.modalidadeSugerida ?? 'NENHUMA') as OpcaoModalidade }
    : modeloProntoInicial
      ? { nome: modeloProntoInicial.nome, texto: modeloProntoInicial.html, modalidade: modeloProntoInicial.modalidadeSugerida as OpcaoModalidade }
      : { nome: '', texto: TEXTO_DE_EXEMPLO_DO_MODELO, modalidade: 'NENHUMA' as OpcaoModalidade };

  const [nome, setNome] = useState(base.nome);
  const [texto, setTexto] = useState(base.texto);
  const [modalidade, setModalidade] = useState<OpcaoModalidade>(base.modalidade);
  const [arquivou, setArquivou] = useState(false);
  const editavel = podeAlterar && !atual?.arquivadoEm && !arquivou;
  const [escolhendoPronto, setEscolhendoPronto] = useState(false);
  const [importar, setImportar] = useState<'opcoes' | 'colar' | null>(abrirImportar ? 'opcoes' : null);
  const [importando, setImportando] = useState<Arquivo | null>(null);
  const [erroDoArquivo, setErroDoArquivo] = useState<string | null>(null);
  const [lido, setLido] = useState<(Importado & { tipo: Arquivo }) | null>(null);
  // Cada abertura da folha é uma leitura: a resposta que chega com a folha fechada (ou reaberta) é descartada.
  const leitura = useRef(0);
  const [erros, setErros] = useState<{ nome?: string; texto?: string }>({});
  const [alerta, setAlerta] = useState<AlertaDoEditor | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [substituir, setSubstituir] = useState<Substituicao | null>(null);

  const nomeRef = useRef<TextInput>(null);
  const editorRef = useRef<EditorInserivelHandle>(null);

  const mudou = nome !== base.nome || texto !== base.texto || modalidade !== base.modalidade || (!atual && !!modeloProntoInicial);
  // Trocar o texto inteiro só pergunta se há o que perder: texto mexido e não vazio.
  const textoAlterado = texto !== base.texto && temTexto(texto);
  const { confirmar } = useSaidaGuardada();
  const fechar = () => confirmar(aoFechar);

  const aplicarModeloPronto = (pronto: ModeloDeContratoPronto) => {
    setTexto(pronto.html);
    setModalidade(pronto.modalidadeSugerida);
    if (!nome.trim()) setNome(pronto.nome);
    setErros((e) => ({ ...e, texto: undefined }));
    setSubstituir(null);
    setEscolhendoPronto(false);
    avisar(`Modelo "${pronto.nome}" aplicado.`, 'sucesso');
  };

  const pedirModeloPronto = (pronto: ModeloDeContratoPronto) => {
    if (textoAlterado) setSubstituir({ tipo: 'pronto', pronto });
    else aplicarModeloPronto(pronto);
  };

  const fecharImportar = () => {
    leitura.current += 1;
    setImportar(null);
    setSubstituir(null);
    setErroDoArquivo(null);
    setLido(null);
  };

  /** Troca o texto do editor pelo importado (o nome sugerido só entra com o nome vazio) e fecha a folha. */
  const trazerTexto = ({ html, aviso, nomeSugerido }: Importado) => {
    setTexto(html);
    if (!nome.trim() && nomeSugerido?.trim()) setNome(nomeSugerido.trim().slice(0, LIMITES_DO_CONTRATO.nomeDoModelo));
    setErros((e) => ({ ...e, texto: undefined }));
    // Sem leitura em andamento aqui (as opções ficam desabilitadas enquanto lê): fecha sem mexer no contador.
    setImportar(null);
    setSubstituir(null);
    setLido(null);
    avisar(aviso, 'sucesso');
  };

  /** "Trazer para o editor" (Word, PDF ou colado): com texto já alterado, confirma antes de trocar. */
  const pedirTrazer = (importado: Importado) => {
    if (textoAlterado) setSubstituir({ ...importado, tipo: 'importado' });
    else trazerTexto(importado);
  };

  /** Escolhe o arquivo e mostra a prévia do que a API leu; nada muda no editor até "Trazer para o editor". */
  const lerArquivo = async (tipo: Arquivo) => {
    if (importando || !editavel) return;
    const esta = leitura.current;
    setErroDoArquivo(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: ARQUIVOS[tipo].tipos, copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0] || esta !== leitura.current) return;
      const asset = res.assets[0];
      // O corte de 1 MB da API responde antes de ler o arquivo: aqui o aviso sai sem enviar nada.
      if ((asset.size ?? 0) > LIMITES_DO_CONTRATO.arquivoImportado) {
        setErroDoArquivo(ARQUIVO_GRANDE);
        return;
      }
      setImportando(tipo);
      const importado = await ARQUIVOS[tipo].enviar({
        uri: asset.uri,
        nome: asset.name,
        mimeType: asset.mimeType ?? undefined,
        file: Platform.OS === 'web' ? asset.file : undefined,
      });
      if (esta === leitura.current) setLido({ tipo, html: importado.html, aviso: ARQUIVOS[tipo].aviso, nomeSugerido: importado.nomeSugerido });
    } catch (e: unknown) {
      if (esta === leitura.current) setErroDoArquivo(erroDeConexao(e) ? SEM_INTERNET : codigoApi(e) === 'CORPO_EXCEDIDO' ? ARQUIVO_GRANDE : textoDoErro(e));
    } finally {
      setImportando(null);
    }
  };

  const recarregar = () => {
    if (!atual) return;
    listarModelosDeContrato().then(
      (todos) => {
        const novo = todos.find((m) => m.id === atual.id);
        if (!novo) return;
        setAtual(novo);
        setNome(novo.nome);
        setTexto(novo.texto);
        setModalidade((novo.modalidadeSugerida ?? 'NENHUMA') as OpcaoModalidade);
        setAlerta(null);
        if (novo.arquivadoEm) setArquivou(true);
        aoSalvar(novo);
      },
      (e: unknown) => setAlerta({ tom: 'perigo', texto: erroDeConexao(e) ? SEM_INTERNET : textoDoErro(e) }),
    );
  };

  /** Devolve `true` se salvou (o "Salvar e sair" da guarda de saída só sai nesse caso). */
  const salvar = (): Promise<boolean> => {
    if (salvando || !editavel) return Promise.resolve(false);
    const locais = {
      nome: nome.trim() ? undefined : 'Informe o nome do modelo.',
      // A tag desconhecida não segura o salvar aqui (14/12, só aviso): a API a recusa com 422 no campo do texto.
      texto: !temTexto(texto) ? 'Escreva o texto do contrato.' : undefined,
    };
    setErros(locais);
    setAlerta(null);
    if (locais.nome || locais.texto) {
      focarPrimeiroComErro(locais as Record<string, string>, [['nome', nomeRef]]);
      return Promise.resolve(false);
    }
    setSalvando(true);
    const modalidadeSugerida: ModalidadeSugeridaContrato | null = modalidade === 'NENHUMA' ? null : modalidade;
    const corpo = { nome: nome.trim(), texto, modalidadeSugerida };
    return (atual ? alterarModeloDeContrato(atual.id, { ...corpo, versao: atual.versao }) : criarModeloDeContrato(corpo)).then(
      (salvo) => {
        setSalvando(false);
        setAtual(salvo);
        setNome(salvo.nome);
        setTexto(salvo.texto);
        setModalidade((salvo.modalidadeSugerida ?? 'NENHUMA') as OpcaoModalidade);
        aoSalvar(salvo);
        avisar('Modelo salvo.', 'sucesso');
        return true;
      },
      (e: unknown) => {
        setSalvando(false);
        const codigo = codigoApi(e);
        if (codigo === 'CONTRATO_MODELO_NOME_EM_USO') {
          setErros({ nome: 'Já existe um modelo ativo com este nome.' });
          focarPrimeiroComErro({ nome: 'x' }, [['nome', nomeRef]]);
        } else if (codigo === 'CONTRATO_MODELO_INVALIDO') {
          const campos = errosPorCampo(e);
          if (campos.nome || campos.texto) {
            setErros({ nome: campos.nome, texto: campos.texto });
            focarPrimeiroComErro(campos, [['nome', nomeRef]]);
          } else {
            setAlerta({ tom: 'perigo', texto: textoDoErro(e) });
          }
        } else if (codigo === 'CONFLITO_EDICAO') {
          setAlerta({ tom: 'atencao', texto: 'Outra pessoa alterou este modelo. Recarregue para ver a versão atual.', recarregar: true });
        } else if (codigo === 'CONTRATO_MODELO_ARQUIVADO') {
          setArquivou(true);
          setAlerta({ tom: 'atencao', texto: 'Este modelo foi arquivado e não pode mais ser editado.' });
        } else {
          setAlerta({ tom: 'perigo', texto: erroDeConexao(e) ? SEM_INTERNET : textoDoErro(e) });
        }
        return false;
      },
    );
  };

  useGuardaDeSaida(editavel && mudou, salvar, { nome });

  const titulo = !atual ? 'Novo modelo de contrato' : editavel ? 'Editar modelo de contrato' : 'Modelo de contrato';
  const previaHtml = renderizarPreviaContratoDeExemplo(texto, marca?.nome);
  const inserirTag = (codigo: string) => {
    editorRef.current?.inserirNoCursor(codigo);
    setErros((e) => ({ ...e, texto: undefined }));
  };
  const trilha: PassoDaTrilha[] = [
    { rotulo: 'Gestão' },
    { rotulo: 'Contratos', aoTocar: fechar },
    { rotulo: 'Modelos', aoTocar: fechar },
    { rotulo: atual?.nome || 'Novo modelo' },
  ];
  // "● Salvo" só no que já existe; o novo mostra o estado depois da primeira mudança.
  const situacao = salvando ? 'salvando' : mudou ? 'pendente' : 'salvo';
  const comIndicador = editavel && (!!atual || mudou || salvando);
  const dasTags = { tags: TAGS_DE_CONTRATO, titulo: 'Tags disponíveis', dica: 'Toque numa tag para inserir na posição do cursor.', desabilitado: !editavel };

  const blocoEditor = (
    <EditorDocumentoRico
      ref={editorRef}
      rotulo="Texto do contrato"
      valor={texto}
      aoMudar={(t) => { setTexto(t); setErros((e) => ({ ...e, texto: undefined })); }}
      erro={erros.texto}
      limite={LIMITES_DO_CONTRATO.textoDoModelo}
      placeholder="Formate o contrato e insira as tags que o app preenche."
      desabilitado={!editavel}
      preencher={largo}
      tags={TAGS_DE_CONTRATO}
      avisoDaTagDesconhecida={AVISO_DA_TAG}
      aoInserirTag={largo ? undefined : () => setTagsAbertas(true)}
      contadorEmbaixo
    />
  );

  const visualizador = (conteudo: string, comSelo: boolean) => (
    <VisualizadorPdf
      titulo={comSelo ? 'Prévia com dados de exemplo' : 'Documento'}
      aoLadoDoTitulo={comSelo ? <Selo texto="Dados fictícios apenas para visualização" tipo="neutro" /> : undefined}
      texto={{ conteudo, consultoriaNome: marca?.nome }}
      preencher={largo}
    />
  );

  const painelSubstituir = (tipo: Substituicao['tipo']) => (
    <PainelConfirmacao
      visivel={substituir?.tipo === tipo}
      perigo
      titulo="Substituir o texto do contrato?"
      mensagem={substituir?.tipo === 'pronto'
        ? `O texto do editor será trocado pelo modelo "${substituir.pronto.nome}". As alterações que você fez no texto serão perdidas.`
        : 'O texto do editor será trocado pelo texto importado. As alterações que você fez no texto serão perdidas.'}
      rotuloConfirmar="Substituir texto"
      aoConfirmar={() => {
        const pedido = substituir;
        setSubstituir(null);
        if (pedido?.tipo === 'pronto') aplicarModeloPronto(pedido.pronto);
        else if (pedido) trazerTexto(pedido);
      }}
      aoCancelar={() => setSubstituir(null)}
    />
  );

  return (
    <View style={estilos.raiz} onLayout={aoMedir}>
      <View style={estilos.topo} onLayout={aoMedirTopo}>
        <Cabecalho
          titulo={titulo}
          trilha={trilha}
          setaNaTrilha
          acoesNaLinha
          aoVoltar={fechar}
          acoes={(
            <View style={estilos.acoesBarra} accessibilityRole="toolbar" accessibilityLabel="Ações do modelo">
              {comIndicador ? <IndicadorDeSalvamento situacao={situacao} salvoAs={null} /> : null}
              <Botao rotulo="Voltar" tipo="secundario" Icone={ArrowLeft} aoTocar={fechar} />
              {editavel ? (
                <>
                  <Botao rotulo="Importar" tipo="secundario" Icone={FileUp} carregando={!!importando} aoTocar={() => setImportar('opcoes')} />
                  <Botao rotulo="Começar de um modelo pronto" tipo="secundario" Icone={Sparkles} aoTocar={() => setEscolhendoPronto(true)} />
                  <Botao rotulo="Salvar modelo" Icone={Save} carregando={salvando} desabilitado={!mudou && !!atual} motivo={!mudou && !!atual ? 'Nenhuma alteração pendente.' : undefined} aoTocar={() => { void salvar(); }} />
                </>
              ) : null}
            </View>
          )}
        />

        {alerta ? (
          <Alerta tom={alerta.tom} texto={alerta.texto}>
            {alerta.recarregar ? <View style={estilos.acaoDoAlerta}><Botao rotulo="Recarregar" tipo="secundario" aoTocar={recarregar} /></View> : null}
          </Alerta>
        ) : null}

        <Cartao titulo="Identificação">
          {editavel ? (
            <View style={largo ? estilos.linhaDaIdentificacao : estilos.empilhado}>
              <View style={largo ? estilos.terco : null}>
                <Campo
                  ref={nomeRef}
                  rotulo="Nome do modelo"
                  valor={nome}
                  aoMudar={(t) => { setNome(t); setErros((e) => ({ ...e, nome: undefined })); }}
                  erro={erros.nome}
                  maxLength={LIMITES_DO_CONTRATO.nomeDoModelo}
                />
              </View>
              <View style={[largo ? estilos.resto : null, estilos.blocoDoSugerir]}>
                <View style={estilos.rotuloComDica}>
                  <Texto variante="rotulo" cor={cores.texto}>Sugerir automaticamente para (opcional)</Texto>
                  <DicaDeTexto rotulo="Sobre sugerir automaticamente" texto={DICA_DO_SUGERIR} />
                </View>
                <Escolha descricao="Sugerir automaticamente para (opcional)" valor={modalidade} opcoes={[...OPCOES_MODALIDADE]} aoMudar={setModalidade} />
              </View>
            </View>
          ) : (
            <View style={estilos.leitura}>
              <Texto variante="rotulo">Nome do modelo</Texto>
              <Texto>{atual?.nome}</Texto>
              {atual?.modalidadeSugerida ? (
                <Texto variante="pequeno">{`Sugerido para: ${ROTULO_MODALIDADE_CONTRATO[atual.modalidadeSugerida]}`}</Texto>
              ) : null}
            </View>
          )}
        </Cartao>
      </View>

      {!editavel ? (
        visualizador(atual?.texto ?? '', false)
      ) : (
        <TresColunasDoDocumento
          largo={largo}
          altura={alturaDasColunas}
          proporcoes={PROPORCOES}
          testID="colunas-do-modelo"
          texto={blocoEditor}
          previa={visualizador(previaHtml, true)}
          tags={<PainelDeTags {...dasTags} aoEscolher={inserirTag} variante="coluna" />}
        />
      )}

      {/* No estreito, a mesma lista da coluna de tags: escolher fecha e insere no cursor. */}
      {tagsAbertas ? (
        <Folha visivel titulo="Inserir tag" aoFechar={() => setTagsAbertas(false)}>
          <PainelDeTags {...dasTags} aoEscolher={(codigo) => { setTagsAbertas(false); inserirTag(codigo); }} />
        </Folha>
      ) : null}

      {escolhendoPronto ? (
        <Folha visivel titulo="Começar de um modelo pronto" aoFechar={() => { setEscolhendoPronto(false); setSubstituir(null); }}>
          <View style={estilos.listaProntos}>
            <Texto variante="suave">Escolha um modelo pronto para preencher o editor e ajustar como preferir:</Texto>
            <ListaDeLinhas>
              {MODELOS_DE_CONTRATO_PRONTOS.map((m) => (
                <LinhaDaLista
                  key={m.chave}
                  titulo={m.nome}
                  metadados={m.descricao}
                  selos={[{ texto: ROTULO_MODALIDADE_CONTRATO[m.modalidadeSugerida], tipo: 'neutro' }]}
                  acoes={<Botao rotulo="Usar modelo" rotuloAcessivel={`Usar o modelo ${m.nome}`} tipo="secundario" Icone={FileText} aoTocar={() => pedirModeloPronto(m)} />}
                />
              ))}
            </ListaDeLinhas>
          </View>
          {/* Dentro da Folha: o painel vai para o portal dela, por cima do Modal. */}
          {painelSubstituir('pronto')}
        </Folha>
      ) : null}

      {importar === 'opcoes' ? (
        <Folha
          visivel
          titulo="Importar texto do contrato"
          aoFechar={fecharImportar}
          rodape={lido ? (
            <>
              <Botao rotulo="Escolher outro" tipo="secundario" aoTocar={() => setLido(null)} />
              <Botao rotulo="Trazer para o editor" aoTocar={() => pedirTrazer(lido)} />
            </>
          ) : undefined}>
          {lido ? (
            <View style={estilos.listaProntos}>
              <Texto variante="suave">{lido.tipo === 'pdf' ? 'Confira o texto lido do PDF antes de trazer.' : 'Confira o texto lido do documento Word antes de trazer.'}</Texto>
              <PreviaFolhaDocumento conteudo={lido.html} titulo={lido.nomeSugerido || 'Texto importado'} selecionavel permitirLinks={false} formato="HTML" />
            </View>
          ) : (
            <View style={estilos.listaProntos}>
              <ListaComIcones itens={[
                { icone: FileUp, texto: 'Traga o texto de um arquivo ou cole.' },
                { icone: Eye, texto: 'Você confere a prévia antes; nada é salvo até “Salvar modelo”.' },
              ]} />
              <OpcaoDeModelo titulo="Word (.docx)" descricao="Traz títulos, negrito, listas e as #TAGS# do documento Word." desabilitado={!!importando} aoEscolher={() => void lerArquivo('docx')} />
              <OpcaoDeModelo titulo="PDF" descricao="Lê o texto de um PDF de até 30 páginas. PDF escaneado (imagem) não tem texto para trazer." desabilitado={!!importando} aoEscolher={() => void lerArquivo('pdf')} />
              <OpcaoDeModelo titulo="Colar texto" descricao="Cole o texto do Word, Google Docs, PDF ou WhatsApp e veja a prévia antes de trazer." desabilitado={!!importando} aoEscolher={() => { setErroDoArquivo(null); setImportar('colar'); }} />
              {importando ? <Texto variante="suave" accessibilityLiveRegion="polite">{importando === 'pdf' ? 'Lendo o PDF…' : 'Lendo o documento Word…'}</Texto> : null}
              {erroDoArquivo ? <MensagemErro texto={erroDoArquivo} /> : null}
            </View>
          )}
          {painelSubstituir('importado')}
        </Folha>
      ) : null}

      {importar === 'colar' ? (
        <FolhaColarTextoDoContrato aoFechar={fecharImportar} aoTrazer={(html) => pedirTrazer({ html, aviso: 'Texto colado no editor.' })} confirmacao={painelSubstituir('importado')} />
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  // Vão de 16: o mesmo que `useAlturaDasColunas` desconta em volta das colunas.
  raiz: { width: '100%', gap: espaco(2) },
  topo: { gap: espaco(2) },
  acoesBarra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'flex-end', gap: espaco(1), maxWidth: '100%', flexShrink: 1 },
  // Pela base: o rótulo do "Sugerir" tem o ⓘ (alvo de 44 px) e ficaria mais alto que o do nome.
  linhaDaIdentificacao: { flexDirection: 'row', alignItems: 'flex-end', gap: espaco(3) },
  // Nome em ~30%: o segmentado (cinco opções) cabe numa linha em 1440 com o menu aberto.
  terco: { flexGrow: 1, flexBasis: 0, minWidth: 0 },
  resto: { flexGrow: 2.4, flexBasis: 0, minWidth: 0 },
  blocoDoSugerir: { gap: espaco(0.75) },
  rotuloComDica: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  leitura: { gap: espaco(0.5) },
  empilhado: { gap: espaco(2) },
  acaoDoAlerta: { marginTop: espaco(1), alignItems: 'flex-start' },
  listaProntos: { gap: espaco(2), borderRadius: RAIO },
});
