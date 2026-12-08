import * as DocumentPicker from 'expo-document-picker';
import { ArrowLeft, FileText, FileUp, Sparkles } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextInput } from 'react-native';

import {
  alterarModeloDeContrato, criarModeloDeContrato, importarDocxDeModelo, LIMITES_DO_CONTRATO, listarModelosDeContrato,
  type ModeloDeContrato,
} from '../../api/contratos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import { erroDosCamposDesconhecidos, TEXTO_DE_EXEMPLO_DO_MODELO } from '../../dominio/contratos';
import {
  MODELOS_DE_CONTRATO_PRONTOS, renderizarPreviaContratoDeExemplo, ROTULO_MODALIDADE_CONTRATO, TAGS_DE_CONTRATO,
  type ModalidadeSugeridaContrato, type ModeloDeContratoPronto,
} from '../../dominio/modelosDeContratoProntos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { EditorDocumentoRico, PreviaFolhaDocumento, type EditorInserivelHandle } from '../../ui/editor/EditorDocumentoRico';
import { PainelDeTags } from '../../ui/editor/PainelDeTags';
import { Alerta } from '../../ui/Estados';
import { codigoApi, erroDeConexao, errosPorCampo, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { Texto } from '../../ui/Texto';

const SEM_INTERNET = 'Confira a internet e tente de novo.';
const LARGURA_TRES_COLUNAS = 1100;

type OpcaoModalidade = ModalidadeSugeridaContrato | 'NENHUMA';
type AbaEstreita = 'editar' | 'previa';
interface AlertaDoEditor { tom: 'perigo' | 'atencao'; texto: string; recarregar?: boolean }

const OPCOES_MODALIDADE: readonly { valor: OpcaoModalidade; rotulo: string }[] = [
  { valor: 'NENHUMA', rotulo: 'Nenhuma' },
  { valor: 'RECORRENTE', rotulo: ROTULO_MODALIDADE_CONTRATO.RECORRENTE },
  { valor: 'PARCELADO_FIXO', rotulo: ROTULO_MODALIDADE_CONTRATO.PARCELADO_FIXO },
  { valor: 'SALDO_ABERTO', rotulo: ROTULO_MODALIDADE_CONTRATO.SALDO_ABERTO },
  { valor: 'AVISTA', rotulo: ROTULO_MODALIDADE_CONTRATO.AVISTA },
];

/**
 * Editor de modelo de contrato em tela ampla:
 * - Cabeçalho com nome do modelo, modalidade sugerida, "Importar Word (.docx)", "Começar de um modelo pronto" e salvar/descartar.
 * - Desktop (`>= 1100px`): 3 colunas (EditorDocumentoRico | PreviaFolhaDocumento A4 ao vivo | PainelDeTags buscável).
 * - Celular (`< 1100px`): abas `Editar | Prévia`.
 */
export function EditorModeloDeContrato({
  modelo,
  modeloProntoInicial,
  podeAlterar,
  aoSalvar,
  aoFechar,
}: {
  modelo: ModeloDeContrato | null;
  modeloProntoInicial?: ModeloDeContratoPronto | null;
  podeAlterar: boolean;
  aoSalvar: (m: ModeloDeContrato) => void;
  aoFechar: () => void;
}) {
  const { marca } = useSessao();
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { width } = useWindowDimensions();
  const tresColunas = width >= LARGURA_TRES_COLUNAS;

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
  const [abaEstreita, setAbaEstreita] = useState<AbaEstreita>('editar');
  const [escolhendoPronto, setEscolhendoPronto] = useState(false);
  const [importandoDocx, setImportandoDocx] = useState(false);
  const [erros, setErros] = useState<{ nome?: string; texto?: string }>({});
  const [alerta, setAlerta] = useState<AlertaDoEditor | null>(null);
  const [salvando, setSalvando] = useState(false);

  const nomeRef = useRef<TextInput>(null);
  const editorRef = useRef<EditorInserivelHandle>(null);

  const mudou = nome !== base.nome || texto !== base.texto || modalidade !== base.modalidade || (!atual && !!modeloProntoInicial);
  const { fechar, aviso } = useFecharComAviso(true, editavel && mudou, aoFechar);

  const descartar = () => {
    setNome(base.nome);
    setTexto(base.texto);
    setModalidade(base.modalidade);
    setErros({});
    setAlerta(null);
  };

  const aplicarModeloPronto = (pronto: ModeloDeContratoPronto) => {
    setTexto(pronto.html);
    setModalidade(pronto.modalidadeSugerida);
    if (!nome.trim()) setNome(pronto.nome);
    setErros((e) => ({ ...e, texto: undefined }));
    setEscolhendoPronto(false);
    avisar(`Modelo "${pronto.nome}" aplicado.`, 'sucesso');
  };

  const importarDocx = async () => {
    if (importandoDocx || !editavel) return;
    setAlerta(null);
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: [
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          '.docx',
        ],
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets?.[0]) return;
      const asset = res.assets[0];
      setImportandoDocx(true);
      const importado = await importarDocxDeModelo({
        uri: asset.uri,
        nome: asset.name,
        mimeType: asset.mimeType ?? undefined,
        file: Platform.OS === 'web' ? asset.file : undefined,
      });
      setTexto(importado.html);
      if (!nome.trim() && importado.nomeSugerido?.trim()) setNome(importado.nomeSugerido.trim().slice(0, LIMITES_DO_CONTRATO.nomeDoModelo));
      setErros((e) => ({ ...e, texto: undefined }));
      avisar('Documento Word importado.', 'sucesso');
    } catch (e: unknown) {
      setAlerta({ tom: 'perigo', texto: erroDeConexao(e) ? SEM_INTERNET : textoDoErro(e) });
    } finally {
      setImportandoDocx(false);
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

  const salvar = () => {
    if (salvando || !editavel) return;
    const locais = {
      nome: nome.trim() ? undefined : 'Informe o nome do modelo.',
      texto: !texto.trim() ? 'Escreva o texto do contrato.' : erroDosCamposDesconhecidos(texto) ?? undefined,
    };
    setErros(locais);
    setAlerta(null);
    if (locais.nome || locais.texto) {
      focarPrimeiroComErro(locais as Record<string, string>, [['nome', nomeRef]]);
      return;
    }
    setSalvando(true);
    const modalidadeSugerida: ModalidadeSugeridaContrato | null = modalidade === 'NENHUMA' ? null : modalidade;
    const corpo = { nome: nome.trim(), texto, modalidadeSugerida };
    (atual ? alterarModeloDeContrato(atual.id, { ...corpo, versao: atual.versao }) : criarModeloDeContrato(corpo)).then(
      (salvo) => {
        setSalvando(false);
        setAtual(salvo);
        setNome(salvo.nome);
        setTexto(salvo.texto);
        setModalidade((salvo.modalidadeSugerida ?? 'NENHUMA') as OpcaoModalidade);
        aoSalvar(salvo);
        avisar('Modelo salvo.', 'sucesso');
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
      },
    );
  };

  const titulo = !atual ? 'Novo modelo de contrato' : editavel ? 'Editar modelo de contrato' : 'Modelo de contrato';
  const previaHtml = renderizarPreviaContratoDeExemplo(texto, marca?.nome);

  const blocoEditor = (
    <EditorDocumentoRico
      ref={editorRef}
      rotulo="Texto do contrato"
      valor={texto}
      aoMudar={(t) => { setTexto(t); setErros((e) => ({ ...e, texto: undefined })); }}
      erro={erros.texto}
      limite={LIMITES_DO_CONTRATO.textoDoModelo}
      placeholder="Formate o contrato visualmente e insira tags pelo painel ao lado."
      desabilitado={!editavel}
    />
  );

  const blocoPrevia = (
    <View style={estilos.blocoPrevia}>
      <Texto variante="rotulo">Prévia com dados de exemplo</Texto>
      <PreviaFolhaDocumento
        conteudo={previaHtml}
        titulo={nome.trim() || 'Prévia do contrato'}
        consultoriaNome={marca?.nome}
        selecionavel
      />
      <Texto variante="pequeno">Dados fictícios apenas para visualização; nenhum dado real de aluno é exibido aqui.</Texto>
    </View>
  );

  const blocoTags = (
    <PainelDeTags
      tags={TAGS_DE_CONTRATO}
      aoEscolher={(codigo) => {
        editorRef.current?.inserirNoCursor(codigo);
        setErros((e) => ({ ...e, texto: undefined }));
      }}
      titulo="Tags disponíveis"
      dica="Toque numa tag para inserir no cursor."
      desabilitado={!editavel}
    />
  );

  return (
    <View style={estilos.raiz}>
      <View style={[estilos.barraTopo, { borderBottomColor: cores.divisor }]}>
        <View style={estilos.tituloBarra}>
          <Botao rotulo="Voltar" tipo="secundario" Icone={ArrowLeft} aoTocar={fechar} />
          <Texto variante="subtitulo" nivel={1} style={estilos.tituloTexto}>{titulo}</Texto>
        </View>
        {editavel ? (
          <View style={estilos.acoesBarra}>
            <Botao rotulo="Importar Word (.docx)" tipo="secundario" Icone={FileUp} carregando={importandoDocx} aoTocar={() => { void importarDocx(); }} />
            <Botao rotulo="Começar de um modelo pronto" tipo="secundario" Icone={Sparkles} aoTocar={() => setEscolhendoPronto(true)} />
            {mudou ? <Botao rotulo="Descartar" tipo="secundario" desabilitado={salvando} aoTocar={descartar} /> : null}
            <Botao rotulo="Salvar modelo" tipo="acao" carregando={salvando} desabilitado={!mudou && !!atual} motivo={!mudou && !!atual ? 'Nenhuma alteração pendente.' : undefined} aoTocar={salvar} />
          </View>
        ) : null}
      </View>

      {alerta ? (
        <Alerta tom={alerta.tom} texto={alerta.texto}>
          {alerta.recarregar ? <View style={estilos.acaoDoAlerta}><Botao rotulo="Recarregar" tipo="secundario" aoTocar={recarregar} /></View> : null}
        </Alerta>
      ) : null}

      <Cartao>
        <View style={estilos.metadados}>
          {editavel ? (
            <>
              <View style={estilos.campoNome}>
                <Campo
                  ref={nomeRef}
                  rotulo="Nome do modelo"
                  valor={nome}
                  aoMudar={(t) => { setNome(t); setErros((e) => ({ ...e, nome: undefined })); }}
                  erro={erros.nome}
                  maxLength={LIMITES_DO_CONTRATO.nomeDoModelo}
                />
              </View>
              <View style={estilos.campoModalidade}>
                <Escolha
                  rotulo="Sugerir automaticamente para (opcional)"
                  valor={modalidade}
                  opcoes={[...OPCOES_MODALIDADE]}
                  aoMudar={setModalidade}
                />
              </View>
            </>
          ) : (
            <View style={estilos.leitura}>
              <Texto variante="rotulo">Nome do modelo</Texto>
              <Texto>{atual?.nome}</Texto>
              {atual?.modalidadeSugerida ? (
                <Texto variante="pequeno">{`Sugerido para: ${ROTULO_MODALIDADE_CONTRATO[atual.modalidadeSugerida]}`}</Texto>
              ) : null}
            </View>
          )}
        </View>
      </Cartao>

      {!editavel ? (
        <Cartao titulo="Documento">
          <PreviaFolhaDocumento conteudo={atual?.texto ?? ''} titulo={atual?.nome} consultoriaNome={marca?.nome} selecionavel />
        </Cartao>
      ) : tresColunas ? (
        <View style={estilos.tresColunas}>
          <View style={estilos.colunaEditor}>
            <Cartao>{blocoEditor}</Cartao>
          </View>
          <View style={estilos.colunaPrevia}>
            <Cartao>{blocoPrevia}</Cartao>
          </View>
          <View style={estilos.colunaTags}>
            <Cartao>{blocoTags}</Cartao>
          </View>
        </View>
      ) : (
        <View style={estilos.empilhado}>
          <Abas
            abas={[{ valor: 'editar' as const, rotulo: 'Editar' }, { valor: 'previa' as const, rotulo: 'Prévia' }]}
            ativa={abaEstreita}
            aoMudar={setAbaEstreita}
            ativacao="manual"
          />
          {abaEstreita === 'editar' ? (
            <>
              <Cartao>{blocoEditor}</Cartao>
              <Cartao>{blocoTags}</Cartao>
            </>
          ) : (
            <Cartao>{blocoPrevia}</Cartao>
          )}
        </View>
      )}

      {escolhendoPronto ? (
        <Folha visivel titulo="Começar de um modelo pronto" aoFechar={() => setEscolhendoPronto(false)}>
          <View style={estilos.listaProntos}>
            <Texto variante="suave">Escolha um modelo pronto para preencher o editor e ajustar como preferir:</Texto>
            <ListaDeLinhas>
              {MODELOS_DE_CONTRATO_PRONTOS.map((m) => (
                <LinhaDaLista
                  key={m.chave}
                  titulo={m.nome}
                  metadados={m.descricao}
                  selos={[{ texto: ROTULO_MODALIDADE_CONTRATO[m.modalidadeSugerida], tipo: 'neutro' }]}
                  acoes={<Botao rotulo="Usar modelo" tipo="secundario" Icone={FileText} aoTocar={() => aplicarModeloPronto(m)} />}
                />
              ))}
            </ListaDeLinhas>
          </View>
        </Folha>
      ) : null}

      {aviso}
    </View>
  );
}

const estilos = StyleSheet.create({
  raiz: { width: '100%', gap: espaco(2.5) },
  barraTopo: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1.5), paddingBottom: espaco(2), borderBottomWidth: 1 },
  tituloBarra: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), flexShrink: 1 },
  tituloTexto: { flexShrink: 1 },
  acoesBarra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  metadados: { gap: espaco(2) },
  campoNome: { maxWidth: 520 },
  campoModalidade: { gap: espaco(0.5) },
  leitura: { gap: espaco(0.5) },
  tresColunas: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(2.5) },
  colunaEditor: { flex: 1.2, minWidth: 0 },
  colunaPrevia: { flex: 1, minWidth: 0 },
  colunaTags: { width: 300, flexShrink: 0 },
  empilhado: { gap: espaco(2) },
  blocoPrevia: { gap: espaco(1.5) },
  acaoDoAlerta: { marginTop: espaco(1), alignItems: 'flex-start' },
  listaProntos: { gap: espaco(2), borderRadius: RAIO },
});
