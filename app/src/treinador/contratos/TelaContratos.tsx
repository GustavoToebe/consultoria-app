import { router } from 'expo-router';
import { Ellipsis, ExternalLink, FileSignature, Plus, Sparkles } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import {
  arquivarModeloDeContrato, listarContratosDaConsultoria, listarModelosDeContrato,
  type ContratoDaConsultoriaResumo, type ModeloDeContrato, type SituacaoDoContrato,
} from '../../api/contratos';
import { LARGURA_DO_PRAZO, prazoAoLado, VAO_DOS_CONTRATOS } from '../../dominio/arranjoDosContratos';
import { dataEmBrasilia } from '../../dominio/agendaPresencial';
import { rotuloDoSignatario, seloDoContrato } from '../../dominio/contratos';
import { dataParaTela } from '../../dominio/formatos';
import {
  MODELOS_DE_CONTRATO_PRONTOS, ROTULO_MODALIDADE_CONTRATO, type ModeloDeContratoPronto,
} from '../../dominio/modelosDeContratoProntos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { codigoApi, erroDeConexao, textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { EditorModeloDeContrato } from './EditorModeloDeContrato';
import { CartaoPrazoParaAssinar, usePrazoParaAssinar } from './PrazoParaAssinar';

export const CONTRATOS_INDISPONIVEL = 'CONTRATOS_INDISPONIVEL';
export const TEXTO_SEM_INTERNET = 'Confira a internet e tente de novo.';
const DESCRICAO = 'Acompanhe os contratos enviados aos alunos e personalize os modelos e o prazo para assinatura.';

type AbaTelaContratos = 'enviados' | 'modelos';
type FiltroSituacao = 'TODOS' | SituacaoDoContrato;
type EditorAberto = { modelo: ModeloDeContrato | null; pronto?: ModeloDeContratoPronto | null };

const atualizadoEm = (m: ModeloDeContrato) => `Atualizado em ${dataParaTela(dataEmBrasilia(m.atualizadoEm))}`;
const porNome = (a: ModeloDeContrato, b: ModeloDeContrato) => a.nome.localeCompare(b.nome, 'pt-BR');
const dia = (iso: string) => dataParaTela(dataEmBrasilia(iso));

const metadadosDoEnviado = (c: ContratoDaConsultoriaResumo) => [
  c.titulo,
  ...(c.signatario === 'RESPONSAVEL' ? [rotuloDoSignatario(c.signatario)] : []),
  `Gerado em ${dia(c.geradoEm)}`,
  ...(c.situacao === 'PENDENTE' && c.prazoAte ? [`Prazo até ${dia(c.prazoAte)}`] : []),
  ...(c.assinadoEm ? [`Assinado em ${dia(c.assinadoEm)}`] : []),
].join(' · ');

/**
 * Gestão › Contratos (`/treinador/contratos`).
 * Duas abas:
 * - "Contratos enviados": visão geral da consultoria com busca, filtro de situação e atalho direto para a aba Contratos do aluno.
 * - "Modelos e regras": modelos da consultoria (com atalhos de 1 clique para os 3 modelos prontos) + Prazo para assinar.
 * Ao criar/editar um modelo, abre o `EditorModeloDeContrato` em tela ampla (3 colunas no desktop).
 */
export function TelaContratos({ embutida = false }: { embutida?: boolean }) {
  const { pode, contratosHabilitados } = useSessao();
  const podeAlterar = pode('CONTRATO_ALTERAR');
  const [aba, setAba] = useState<AbaTelaContratos>('enviados');
  const [editorAberto, setEditorAberto] = useState<EditorAberto | null>(null);

  const listaModelos = useCarregar(contratosHabilitados ? 'contratos-modelos' : null, () => listarModelosDeContrato());
  const desligado = !contratosHabilitados || codigoApi(listaModelos.erro) === CONTRATOS_INDISPONIVEL;
  const campoDoPrazo = useRef<TextInput>(null);
  const prazo = usePrazoParaAssinar(contratosHabilitados, campoDoPrazo);

  const trocarModelo = (m: ModeloDeContrato) => {
    const atuais = listaModelos.dados ?? [];
    listaModelos.definir([...atuais.filter((x) => x.id !== m.id), m]);
  };

  if (editorAberto) {
    return (
      <Tela bordas={['top']}>
        <EditorModeloDeContrato
          modelo={editorAberto.modelo}
          modeloProntoInicial={editorAberto.pronto}
          podeAlterar={podeAlterar}
          aoSalvar={trocarModelo}
          aoFechar={() => setEditorAberto(null)}
        />
      </Tela>
    );
  }

  return (
    <Tela bordas={['top']}>
      <View testID="bloco-dos-contratos" style={estilos.bloco}>
        <Cabecalho
          titulo="Contratos"
          descricao={DESCRICAO}
          {...(embutida ? null : { trilha: [{ rotulo: 'Gestão' }, { rotulo: 'Contratos' }] })}
        />
        {desligado ? (
          <Vazio Icone={FileSignature} titulo="Contratos não estão ativos" texto="O contrato digital não está ativo nesta instalação do app." />
        ) : (
          <>
            <Abas
              abas={[
                { valor: 'enviados' as const, rotulo: 'Contratos enviados' },
                { valor: 'modelos' as const, rotulo: 'Modelos e regras' },
              ]}
              ativa={aba}
              aoMudar={setAba}
              ativacao="manual"
            />
            {aba === 'enviados' ? (
              <AbaContratosEnviados />
            ) : (
              <Colunas
                principal={(
                  <CartaoModelos
                    lista={listaModelos}
                    podeAlterar={podeAlterar}
                    aoAbrirEditor={setEditorAberto}
                    aoTrocarModelo={trocarModelo}
                  />
                )}
                apoio={(
                  <>
                    <CartaoPrazoParaAssinar prazo={prazo} campo={campoDoPrazo} podeAlterar={podeAlterar} />
                    {podeAlterar ? (
                      <RodapeDeSalvar
                        alterado={prazo.mudou}
                        rotulo="Salvar prazo"
                        salvando={prazo.enviando}
                        motivo={null}
                        aoSalvar={prazo.salvar}
                        aoCancelar={prazo.descartar}
                      />
                    ) : null}
                  </>
                )}
              />
            )}
          </>
        )}
      </View>
    </Tela>
  );
}

function AbaContratosEnviados() {
  const [situacao, setSituacao] = useState<FiltroSituacao>('TODOS');
  const [busca, setBusca] = useState('');
  const buscaAtrasada = useAtrasado(busca.trim(), 300);
  const situacaoFiltro: SituacaoDoContrato | null = situacao === 'TODOS' ? null : situacao;
  const chave = `contratos-consultoria:${situacao}:${buscaAtrasada}`;
  const carga = useCarregar(chave, () => listarContratosDaConsultoria({ situacao: situacaoFiltro, busca: buscaAtrasada || undefined }));
  const contratos = carga.dados ?? [];

  return (
    <Cartao titulo="Contratos enviados">
      <View style={estilos.filtros}>
        <View style={estilos.campoBusca}>
          <Campo
            rotulo="Buscar por aluno ou título"
            valor={busca}
            aoMudar={setBusca}
            placeholder="Digite o nome do aluno ou título do contrato"
          />
        </View>
        <Escolha
          rotulo="Situação"
          valor={situacao}
          aoMudar={setSituacao}
          opcoes={[
            { valor: 'TODOS' as const, rotulo: 'Todos' },
            { valor: 'PENDENTE' as const, rotulo: 'Pendentes' },
            { valor: 'ASSINADO' as const, rotulo: 'Assinados' },
            { valor: 'CANCELADO' as const, rotulo: 'Cancelados' },
          ]}
        />
      </View>

      {carga.erro && !carga.dados ? (
        <MensagemErro texto={erroDeConexao(carga.erro) ? TEXTO_SEM_INTERNET : textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} />
      ) : !carga.dados ? (
        <Esqueleto texto="Carregando contratos enviados" cartoes={2} />
      ) : contratos.length === 0 ? (
        <Vazio
          Icone={FileSignature}
          texto={busca.trim() || situacao !== 'TODOS'
            ? 'Nenhum contrato encontrado com estes filtros.'
            : 'Nenhum contrato enviado ainda. Gere um contrato pela ficha do aluno.'}
        />
      ) : (
        <ListaDeLinhas>
          {contratos.map((c) => {
            const selo = seloDoContrato(c);
            return (
              <LinhaDaLista
                key={c.id}
                titulo={c.alunoNome}
                metadados={metadadosDoEnviado(c)}
                selos={[selo]}
                acoes={(
                  <Botao
                    rotulo="Abrir na ficha"
                    rotuloAcessivel={`Abrir contratos de ${c.alunoNome}`}
                    tipo="secundario"
                    Icone={ExternalLink}
                    aoTocar={() => router.push(`/treinador/alunos/${encodeURIComponent(c.alunoId)}?aba=contratos` as never)}
                  />
                )}
              />
            );
          })}
        </ListaDeLinhas>
      )}
    </Cartao>
  );
}

function Colunas({ principal, apoio }: { principal: ReactNode; apoio: ReactNode }) {
  const lado = prazoAoLado(useAreaDaTela().largura);
  return (
    <View style={lado ? estilos.ladoALado : estilos.empilhado}>
      <View style={lado ? estilos.principal : estilos.empilhado}>{principal}</View>
      <View style={[lado ? estilos.apoio : estilos.empilhado, estilos.porCima]}>{apoio}</View>
    </View>
  );
}

function CartaoModelos({
  lista,
  podeAlterar,
  aoAbrirEditor,
  aoTrocarModelo,
}: {
  lista: ReturnType<typeof useCarregar<ModeloDeContrato[]>>;
  podeAlterar: boolean;
  aoAbrirEditor: (a: EditorAberto) => void;
  aoTrocarModelo: (m: ModeloDeContrato) => void;
}) {
  const { avisar } = useAviso();
  const { cores } = useTema();
  const modelos = lista.dados ?? [];
  const ativos = modelos.filter((m) => !m.arquivadoEm).sort(porNome);
  const arquivados = modelos.filter((m) => m.arquivadoEm).sort(porNome);
  const temModelos = modelos.length > 0;
  const secoes = useSecoesAbertas(['ativos', 'arquivados'], ['ativos']);
  const [menu, setMenu] = useState<ModeloDeContrato | null>(null);
  const [arquivar, setArquivar] = useState<ModeloDeContrato | null>(null);
  const [arquivando, setArquivando] = useState(false);
  const [alerta, setAlerta] = useState<string | null>(null);

  const novo = () => aoAbrirEditor({ modelo: null });
  const novoPronto = (pronto: ModeloDeContratoPronto) => aoAbrirEditor({ modelo: null, pronto });

  const confirmarArquivar = () => {
    const m = arquivar;
    if (!m || arquivando) return;
    setArquivando(true);
    setAlerta(null);
    arquivarModeloDeContrato(m.id, m.versao).then(
      (r) => { setArquivando(false); setArquivar(null); aoTrocarModelo(r); avisar('Modelo arquivado.', 'sucesso'); },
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
    const selos = [
      ...(m.modalidadeSugerida ? [{ texto: ROTULO_MODALIDADE_CONTRATO[m.modalidadeSugerida], tipo: 'neutro' as const }] : []),
      ...(m.arquivadoEm ? [{ texto: 'Arquivado', tipo: 'neutro' as const }] : []),
    ];
    return (
      <LinhaDaLista
        key={m.id}
        titulo={m.nome}
        metadados={atualizadoEm(m)}
        selos={selos.length ? selos : undefined}
        acoes={(
          <View style={estilos.acoes}>
            <Botao
              rotulo={editavel ? 'Editar' : 'Ver'}
              rotuloAcessivel={`${editavel ? 'Editar' : 'Ver'} modelo ${m.nome}`}
              tipo="secundario"
              aoTocar={() => aoAbrirEditor({ modelo: m })}
            />
            {editavel ? <IconeBotao Icone={Ellipsis} moldura rotulo={`Mais ações do modelo ${m.nome}`} aoTocar={() => setMenu(m)} /> : null}
          </View>
        )}
      />
    );
  };

  const atalhosProntos = podeAlterar ? (
    <View style={[estilos.caixaProntos, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <View style={estilos.topoProntos}>
        <Sparkles size={16} color={cores.acao} />
        <Texto variante="rotulo">Começar de um modelo pronto</Texto>
      </View>
      <View style={estilos.botoesProntos}>
        {MODELOS_DE_CONTRATO_PRONTOS.map((p) => (
          <Botao
            key={p.chave}
            rotulo={ROTULO_MODALIDADE_CONTRATO[p.modalidadeSugerida]}
            rotuloAcessivel={`Começar do modelo pronto ${p.nome}`}
            tipo="secundario"
            tamanho="pequeno"
            aoTocar={() => novoPronto(p)}
          />
        ))}
      </View>
    </View>
  ) : null;

  const corpo = () => {
    if (lista.erro && !lista.dados) return <MensagemErro texto={erroDeConexao(lista.erro) ? TEXTO_SEM_INTERNET : textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />;
    if (!lista.dados) return <Esqueleto texto="Carregando os modelos de contrato" cartoes={2} />;
    if (!temModelos) {
      return podeAlterar ? (
        <View style={estilos.vazio}>
          <FileSignature size={32} color={cores.textoSuave} aria-hidden />
          <Texto variante="subtitulo" nivel={3}>Nenhum modelo de contrato</Texto>
          <Texto variante="suave">Comece em 1 clique a partir de um modelo pronto ou crie o seu do zero (ou importando de Word, PDF ou texto colado).</Texto>
          {atalhosProntos}
          <Botao rotulo="Novo modelo em branco" tipo="acao" Icone={Plus} aoTocar={novo} style={estilos.inicio} />
        </View>
      ) : (
        <Vazio Icone={FileSignature} texto="Ainda não há modelo de contrato. Peça a quem administra a consultoria." />
      );
    }
    return (
      <View style={estilos.conteudoModelos}>
        {alerta ? <Alerta tom="perigo" texto={alerta} /> : null}
        {atalhosProntos}
        {ativos.length ? <ListaDeLinhas>{ativos.map(linha)}</ListaDeLinhas> : <Vazio texto="Nenhum modelo ativo. Os arquivados estão abaixo." />}
        {arquivados.length ? (
          <View style={estilos.arquivados}>
            <SecaoRecolhivel titulo={`Arquivados (${arquivados.length})`} aberta={secoes.estaAberta('arquivados')} aoMudar={() => secoes.alternar('arquivados')}>
              <ListaDeLinhas>{arquivados.map(linha)}</ListaDeLinhas>
            </SecaoRecolhivel>
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <Cartao
      titulo={ativos.length ? `Modelos de contrato (${ativos.length})` : 'Modelos de contrato'}
      acoes={podeAlterar && temModelos ? <Botao rotulo="Novo modelo" tipo="acao" Icone={Plus} aoTocar={novo} /> : undefined}
    >
      {corpo()}
      {menu ? (
        <FolhaDeAcoes
          titulo={menu.nome}
          aoFechar={() => setMenu(null)}
          acoes={[
            { rotulo: 'Editar modelo', aoTocar: () => aoAbrirEditor({ modelo: menu }) },
            { rotulo: 'Arquivar modelo', perigo: true, aoTocar: () => setArquivar(menu) },
          ]}
        />
      ) : null}
      <PainelConfirmacao
        visivel={!!arquivar}
        perigo
        titulo="Arquivar o modelo?"
        carregando={arquivando}
        mensagem="Ele sai da escolha ao gerar contrato. Os contratos já gerados com ele não mudam. Não há como desarquivar."
        rotuloConfirmar="Arquivar"
        aoConfirmar={confirmarArquivar}
        aoCancelar={() => setArquivar(null)}
      />
    </Cartao>
  );
}

const estilos = StyleSheet.create({
  bloco: { width: '100%', gap: espaco(3) },
  porCima: { zIndex: 1 },
  ladoALado: { flexDirection: 'row', alignItems: 'flex-start', gap: VAO_DOS_CONTRATOS },
  principal: { flex: 1, minWidth: 0, gap: espaco(3) },
  apoio: { width: LARGURA_DO_PRAZO, flexShrink: 0, gap: espaco(3) },
  empilhado: { gap: espaco(3) },
  filtros: { gap: espaco(1.5), marginBottom: espaco(2) },
  campoBusca: { maxWidth: 480 },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  arquivados: { marginTop: espaco(1) },
  conteudoModelos: { gap: espaco(2) },
  caixaProntos: { borderWidth: 1, borderRadius: RAIO, padding: espaco(1.5), gap: espaco(1) },
  topoProntos: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  botoesProntos: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
  vazio: { gap: espaco(2), alignItems: 'flex-start', paddingVertical: espaco(1) },
  inicio: { alignSelf: 'flex-start' },
});
