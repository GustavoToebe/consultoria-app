import { Ellipsis, FileSignature, Plus } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { Platform, StyleSheet, useWindowDimensions, View, type TextInput, type ViewStyle } from 'react-native';

import { arquivarModeloDeContrato, listarModelosDeContrato, type ModeloDeContrato } from '../../api/contratos';
import {
  LARGURA_DO_BLOCO_DOS_CONTRATOS, LARGURA_DO_PRAZO, LARGURA_MAXIMA_DOS_MODELOS, prazoAoLado, VAO_DOS_CONTRATOS,
} from '../../dominio/arranjoDosContratos';
import { apoioGruda } from '../../dominio/arranjoPrincipalComApoio';
import { dataEmBrasilia } from '../../dominio/agendaPresencial';
import { dataParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { CabecalhoDeGrupo } from '../../ui/CabecalhoDeGrupo';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { codigoApi, erroDeConexao, textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { CartaoCamposDoContrato } from './ComoFuncionaOContrato';
import { FolhaModeloDeContrato, type AbaDoModelo } from './FolhaModeloDeContrato';
import { CartaoPrazoParaAssinar, usePrazoParaAssinar } from './PrazoParaAssinar';

export const CONTRATOS_INDISPONIVEL = 'CONTRATOS_INDISPONIVEL';
export const TEXTO_SEM_INTERNET = 'Confira a internet e tente de novo.';
const DESCRICAO = 'Modelos de contrato que você gera para o aluno assinar no app. Os campos entre chaves são preenchidos com os dados de cada aluno.';

const PASSOS_DO_VAZIO = [
  'Escreva o seu texto.',
  'Use os campos que o app preenche, como nome, CPF, plano e valor.',
  'O aluno lê e assina no app.',
] as const;

const atualizadoEm = (m: ModeloDeContrato) => `Atualizado em ${dataParaTela(dataEmBrasilia(m.atualizadoEm))}`;
const porNome = (a: ModeloDeContrato, b: ModeloDeContrato) => a.nome.localeCompare(b.nome, 'pt-BR');

type Aberta = { modelo: ModeloDeContrato | null; aba: AbaDoModelo };

/**
 * Configurações › Contratos (`docs/planos/contrato-digital-telas.md`, tela A). Lê com `CONTRATO_LER`; cria, edita, vê a
 * prévia e arquiva com `CONTRATO_ALTERAR`. Com a chave da plataforma desligada (ou o 503 `CONTRATOS_INDISPONIVEL`) a tela
 * diz que o recurso não está ativo e não chama a API. Desenho das telas largas (28/11, `dominio/arranjoDosContratos`): a
 * partir de 1280 de área, linha 1 com "Modelos de contrato" (flexível, até 1400) e "Prazo para assinar" (400); linha 2, na
 * largura toda, "Campos que o app preenche" em grade. Abaixo de 1280, uma coluna: modelos, prazo, campos. Cabeçalho e corpo
 * no mesmo bloco (até 1832), centralizado quando sobra largura. O salvar do prazo é o `RodapeDeSalvar`, logo abaixo do
 * cartão do prazo, na coluna dele. `embutida`: aberta dentro de Configurações, sem seta nem trilha.
 */
export function TelaContratos({ embutida = false }: { embutida?: boolean }) {
  const { pode, contratosHabilitados } = useSessao();
  const podeAlterar = pode('CONTRATO_ALTERAR');
  const lista = useCarregar(contratosHabilitados ? 'contratos-modelos' : null, () => listarModelosDeContrato());
  const desligado = !contratosHabilitados || codigoApi(lista.erro) === CONTRATOS_INDISPONIVEL;
  const campoDoPrazo = useRef<TextInput>(null);
  const prazo = usePrazoParaAssinar(contratosHabilitados, campoDoPrazo);

  return (
    <Tela bordas={['top']}>
      {/* Cabeçalho e corpo irmãos no mesmo bloco: mesma largura, e o ⓘ do cabeçalho (zIndex) passa por cima do corpo. */}
      <View testID="bloco-dos-contratos" style={estilos.bloco}>
        <Cabecalho titulo="Contratos" descricao={DESCRICAO}
          {...(embutida ? null : { voltar: '/treinador/configuracoes' as const, trilha: [{ rotulo: 'Configurações', href: '/treinador/configuracoes' as const }, { rotulo: 'Contratos' }] })} />
        {desligado ? (
          <Vazio Icone={FileSignature} titulo="Contratos não estão ativos" texto="O contrato digital não está ativo nesta instalação do app." />
        ) : (
          <>
            <Colunas principal={<CartaoModelos lista={lista} podeAlterar={podeAlterar} />}
              apoio={(
                <>
                  <CartaoPrazoParaAssinar prazo={prazo} campo={campoDoPrazo} podeAlterar={podeAlterar} />
                  {podeAlterar ? (
                    <RodapeDeSalvar alterado={prazo.mudou} rotulo="Salvar prazo" salvando={prazo.enviando} motivo={null}
                      aoSalvar={prazo.salvar} aoCancelar={prazo.descartar} />
                  ) : null}
                </>
              )} />
            <CartaoCamposDoContrato />
          </>
        )}
      </View>
    </Tela>
  );
}

/** `position: sticky` existe no react-native-web (CSS), mas não no tipo do React Native (o mesmo de `FormMarca`). */
const GRUDADA = (Platform.OS === 'web' ? { position: 'sticky', top: espaco(2), zIndex: 1 } : {}) as unknown as ViewStyle;

/**
 * Linha 1: modelos + prazo. No DOM os modelos vêm primeiro (leitor de tela e Tab). Não é a `PrincipalComApoio` porque ela
 * abre lado a lado em 972 e põe `overflow: auto` no apoio, que cortaria o balão do ⓘ do prazo; o prazo só gruda se couber
 * na janela (`apoioGruda`), senão rola com a página. `zIndex` 1 nos dois arranjos: o balão do ⓘ que passar da base da linha
 * fica por cima do cartão dos campos (toda `View` da web é contexto de empilhamento).
 */
function Colunas({ principal, apoio }: { principal: ReactNode; apoio: ReactNode }) {
  const { largura } = useAreaDaTela();
  const janela = useWindowDimensions();
  const [alturaDoApoio, setAlturaDoApoio] = useState(0);
  const lado = prazoAoLado(largura);
  const gruda = lado && apoioGruda(alturaDoApoio, janela.height - espaco(4));
  return (
    <View style={[lado ? estilos.ladoALado : estilos.empilhado, estilos.porCima]}>
      <View style={lado ? estilos.principal : estilos.empilhado}>{principal}</View>
      <View onLayout={(e) => setAlturaDoApoio(e.nativeEvent.layout.height)}
        style={[lado ? estilos.apoio : estilos.empilhado, gruda ? GRUDADA : null]}>
        {apoio}
      </View>
    </View>
  );
}

function CartaoModelos({ lista, podeAlterar }: { lista: ReturnType<typeof useCarregar<ModeloDeContrato[]>>; podeAlterar: boolean }) {
  const { avisar } = useAviso();
  const modelos = lista.dados ?? [];
  const ativos = modelos.filter((m) => !m.arquivadoEm).sort(porNome);
  const arquivados = modelos.filter((m) => m.arquivadoEm).sort(porNome);
  const temModelos = modelos.length > 0;
  // Os ativos ficam sempre à vista; só a seção dos arquivados abre e fecha (nasce fechada).
  const secoes = useSecoesAbertas(['ativos', 'arquivados'], ['ativos']);
  const [aberta, setAberta] = useState<Aberta | null>(null);
  const [menu, setMenu] = useState<ModeloDeContrato | null>(null);
  const [arquivar, setArquivar] = useState<ModeloDeContrato | null>(null);
  const [arquivando, setArquivando] = useState(false);
  const [alerta, setAlerta] = useState<string | null>(null);

  const trocar = (m: ModeloDeContrato) => lista.definir([...modelos.filter((x) => x.id !== m.id), m]);
  const novo = () => setAberta({ modelo: null, aba: 'texto' });

  const confirmarArquivar = () => {
    const m = arquivar;
    if (!m || arquivando) return;
    setArquivando(true);
    setAlerta(null);
    arquivarModeloDeContrato(m.id, m.versao).then(
      (r) => { setArquivando(false); setArquivar(null); trocar(r); avisar('Modelo arquivado.', 'sucesso'); },
      (e: unknown) => {
        setArquivando(false);
        setArquivar(null);
        setAlerta(erroDeConexao(e) ? TEXTO_SEM_INTERNET : textoDoErro(e));
        lista.recarregar();
      },
    );
  };

  const linha = (m: ModeloDeContrato) => {
    const editavel = podeAlterar && !m.arquivadoEm;
    return (
      <LinhaDaLista key={m.id} titulo={m.nome} metadados={atualizadoEm(m)} selos={m.arquivadoEm ? [{ texto: 'Arquivado', tipo: 'neutro' }] : undefined}
        acoes={(
          <View style={estilos.acoes}>
            <Botao rotulo={editavel ? 'Editar' : 'Ver'} rotuloAcessivel={`${editavel ? 'Editar' : 'Ver'} modelo ${m.nome}`} tipo="secundario"
              aoTocar={() => setAberta({ modelo: m, aba: 'texto' })} />
            {editavel ? <IconeBotao Icone={Ellipsis} moldura rotulo={`Mais ações do modelo ${m.nome}`} aoTocar={() => setMenu(m)} /> : null}
          </View>
        )} />
    );
  };

  const corpo = () => {
    if (lista.erro && !lista.dados) return <MensagemErro texto={erroDeConexao(lista.erro) ? TEXTO_SEM_INTERNET : textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />;
    if (!lista.dados) return <Esqueleto texto="Carregando os modelos de contrato" cartoes={2} />;
    if (!temModelos) {
      return podeAlterar
        ? <VazioDosModelos aoCriar={novo} />
        : <Vazio Icone={FileSignature} texto="Ainda não há modelo de contrato. Peça a quem administra a consultoria." />;
    }
    return (
      <>
        {alerta ? <Alerta tom="perigo" texto={alerta} /> : null}
        {ativos.length ? <ListaDeLinhas>{ativos.map(linha)}</ListaDeLinhas> : <Vazio texto="Nenhum modelo ativo. Os arquivados estão abaixo." />}
        {arquivados.length ? (
          <View style={estilos.arquivados}>
            <CabecalhoDeGrupo titulo={`Arquivados (${arquivados.length})`} linha="fina" aberto={secoes.estaAberta('arquivados')} aoAlternar={() => secoes.alternar('arquivados')} />
            {secoes.estaAberta('arquivados') ? <ListaDeLinhas>{arquivados.map(linha)}</ListaDeLinhas> : null}
          </View>
        ) : null}
      </>
    );
  };

  return (
    <Cartao titulo={ativos.length ? `Modelos de contrato (${ativos.length})` : 'Modelos de contrato'}
      // Sem modelo, o "Novo modelo" fica só no vazio (um botão só na tela).
      acoes={podeAlterar && temModelos ? <Botao rotulo="Novo modelo" tipo="acao" Icone={Plus} aoTocar={novo} /> : undefined}>
      {corpo()}
      {aberta ? (
        <FolhaModeloDeContrato modelo={aberta.modelo} abaInicial={aberta.aba} podeAlterar={podeAlterar} aoSalvar={trocar} aoFechar={() => setAberta(null)} />
      ) : null}
      {menu ? (
        <FolhaDeAcoes titulo={menu.nome} aoFechar={() => setMenu(null)} acoes={[
          { rotulo: 'Ver prévia', aoTocar: () => setAberta({ modelo: menu, aba: 'previa' }) },
          { rotulo: 'Arquivar modelo', perigo: true, aoTocar: () => setArquivar(menu) },
        ]} />
      ) : null}
      <PainelConfirmacao visivel={!!arquivar} perigo titulo="Arquivar o modelo?" carregando={arquivando}
        mensagem="Ele sai da escolha ao gerar contrato. Os contratos já gerados com ele não mudam. Não há como desarquivar."
        rotuloConfirmar="Arquivar" aoConfirmar={confirmarArquivar} aoCancelar={() => setArquivar(null)} />
    </Cartao>
  );
}

/** Vazio útil: o que é um modelo em três passos e a ação de criar o primeiro. */
function VazioDosModelos({ aoCriar }: { aoCriar: () => void }) {
  const { cores } = useTema();
  return (
    <View style={estilos.vazio}>
      <FileSignature size={32} color={cores.textoSuave} aria-hidden />
      <Texto variante="subtitulo" nivel={3}>Nenhum modelo de contrato</Texto>
      <View role="list" style={estilos.passos}>
        {PASSOS_DO_VAZIO.map((p, i) => (
          <View key={p} role="listitem" style={estilos.passo}>
            <View aria-hidden style={[estilos.numero, { borderColor: cores.bordaCampo }]}>
              <Texto variante="rotulo" numerico cor={cores.texto}>{String(i + 1)}</Texto>
            </View>
            <Texto style={estilos.textoDoPasso}>{p}</Texto>
          </View>
        ))}
      </View>
      <Botao rotulo="Novo modelo" tipo="acao" Icone={Plus} aoTocar={aoCriar} style={estilos.inicio} />
    </View>
  );
}

const estilos = StyleSheet.create({
  // Cabeçalho, linha 1 e campos até 1400 + 32 + 400; passado isso, centralizado (a sobra vira margem igual dos dois lados).
  bloco: { width: '100%', maxWidth: LARGURA_DO_BLOCO_DOS_CONTRATOS, alignSelf: 'center', gap: espaco(3) },
  porCima: { zIndex: 1 },
  // `flex-start`: sem ele o prazo estica até a altura dos modelos e o `sticky` não tem para onde andar.
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DOS_CONTRATOS },
  principal: { flex: 1, minWidth: 0, maxWidth: LARGURA_MAXIMA_DOS_MODELOS, gap: espaco(3) },
  apoio: { width: LARGURA_DO_PRAZO, flexShrink: 0, alignSelf: 'flex-start', gap: espaco(3) },
  empilhado: { gap: espaco(3) },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  arquivados: { gap: espaco(1.5), marginTop: espaco(1) },
  vazio: { gap: espaco(2), alignItems: 'flex-start', paddingVertical: espaco(1) },
  passos: { gap: espaco(1.5) },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  numero: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  textoDoPasso: { flex: 1 },
  inicio: { alignSelf: 'flex-start' },
});
