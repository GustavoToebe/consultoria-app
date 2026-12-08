import { Ellipsis, FileSignature, Plus } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { arquivarModeloDeContrato, listarModelosDeContrato, type ModeloDeContrato } from '../../api/contratos';
import { LARGURA_DO_PRAZO, minimoDaColunaDosModelos, prazoAoLado, VAO_DOS_CONTRATOS } from '../../dominio/arranjoDosContratos';
import { dataEmBrasilia } from '../../dominio/agendaPresencial';
import { dataParaTela } from '../../dominio/formatos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Cartao } from '../../ui/Cartao';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { codigoApi, erroDeConexao, textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDaLista } from '../../ui/LinhaDaLista';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useCarregar } from '../../ui/useCarregar';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { ListaEmColunas } from '../ListaEmColunas';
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
 * diz que o recurso não está ativo e não chama a API. Desenho das telas largas (`dominio/arranjoDosContratos`, refeito em 08/12,
 * sem faixa vazia): a partir de 1280 de área, em cima "Modelos de contrato" na largura toda, com os modelos em até três colunas;
 * embaixo, uma linha com "Prazo para assinar" (440) e, ao lado, "Campos que o app preenche" em grade, os dois da mesma altura
 * (antes o prazo ficava numa coluna própria, curta, com ~480 px vazios embaixo). Abaixo de 1280, uma coluna: modelos, prazo,
 * campos. Sem teto próprio (30/11): na largura "Automática" o bloco enche a área; na "Limitada", para nos 1800 da `Tela`. O
 * salvar do prazo é o `RodapeDeSalvar`, logo abaixo do cartão do prazo, na coluna dele. `embutida`: aberta dentro de
 * Configurações, sem seta nem trilha.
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
              )}
              fim={<CartaoCamposDoContrato />} />
          </>
        )}
      </View>
    </Tela>
  );
}

/**
 * Modelos, prazo e campos, nesta ordem no DOM (leitor de tela e Tab) e na tela. Lado a lado (a partir de 1280 de área): os
 * modelos em cima, na largura toda; embaixo, o prazo (440, com o salvar) e os campos (`fim`) na mesma linha, que estica os dois
 * até a mesma altura (`stretch`: o último cartão de cada coluna cresce, `PREENCHER`). Empilhado: os três, um embaixo do outro.
 * A mesma árvore nos dois arranjos (só o estilo muda): cruzar os 1280 não remonta a folha aberta nem o campo dos dias. Não é a
 * `PrincipalComApoio` porque ela põe `overflow: auto` no apoio, que cortaria o balão do ⓘ do prazo. `zIndex` 1 na coluna do
 * prazo: o balão do ⓘ que passar da base dela fica por cima do que vier depois (toda `View` da web é contexto de empilhamento).
 */
function Colunas({ principal, apoio, fim }: { principal: ReactNode; apoio: ReactNode; fim: ReactNode }) {
  const lado = prazoAoLado(useAreaDaTela().largura);
  return (
    <View style={estilos.empilhado}>
      {principal}
      <View style={lado ? estilos.ladoALado : estilos.empilhado}>
        <View style={[lado ? estilos.apoio : estilos.empilhado, estilos.porCima]}>{apoio}</View>
        <View style={lado ? estilos.campos : null}>{fim}</View>
      </View>
    </View>
  );
}

function CartaoModelos({ lista, podeAlterar }: { lista: ReturnType<typeof useCarregar<ModeloDeContrato[]>>; podeAlterar: boolean }) {
  const { avisar } = useAviso();
  // Nas telas largas os modelos ganham colunas (a linha com o nome numa ponta e o botão na outra, a 2000 px, vira item compacto).
  const minimoDaColuna = minimoDaColunaDosModelos(useAreaDaTela().largura);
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
        {ativos.length ? <ListaEmColunas minimo={minimoDaColuna}>{ativos.map(linha)}</ListaEmColunas> : <Vazio texto="Nenhum modelo ativo. Os arquivados estão abaixo." />}
        {arquivados.length ? (
          // Sem faixa pintada (30/11): o `superficie3` do `CabecalhoDeGrupo` saía oliva no escuro; a seção recolhível é neutra.
          <View style={estilos.arquivados}>
            <SecaoRecolhivel titulo={`Arquivados (${arquivados.length})`} aberta={secoes.estaAberta('arquivados')} aoMudar={() => secoes.alternar('arquivados')}>
              <ListaEmColunas minimo={minimoDaColuna}>{arquivados.map(linha)}</ListaEmColunas>
            </SecaoRecolhivel>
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
  // Sem teto próprio: a largura vem da `Tela` (Automática enche a área; Limitada, 1800).
  bloco: { width: '100%', gap: espaco(3) },
  porCima: { zIndex: 1 },
  // `stretch`: prazo e campos, de alturas parecidas, terminam juntos (nenhuma faixa vazia embaixo do mais curto).
  ladoALado: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DOS_CONTRATOS },
  apoio: { width: LARGURA_DO_PRAZO, flexShrink: 0, gap: espaco(3) },
  campos: { flex: 1, minWidth: 0 },
  empilhado: { gap: espaco(3) },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  arquivados: { marginTop: espaco(1) },
  vazio: { gap: espaco(2), alignItems: 'flex-start', paddingVertical: espaco(1) },
  passos: { gap: espaco(1.5) },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  numero: { width: 28, height: 28, borderRadius: 14, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  textoDoPasso: { flex: 1 },
  inicio: { alignSelf: 'flex-start' },
});
