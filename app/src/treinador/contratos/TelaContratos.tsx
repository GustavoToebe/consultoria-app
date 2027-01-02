import { router } from 'expo-router';
import { Banknote, CircleAlert, Ellipsis, ExternalLink, FilePlus, FilePlus2, FileSignature, FileUp, Layers, Plus, Repeat, type LucideIcon } from 'lucide-react-native';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import {
  arquivarModeloDeContrato, listarContratosDaConsultoria, listarModelosDeContrato,
  type ContratoDaConsultoriaResumo, type ModeloDeContrato, type SituacaoDoContrato,
} from '../../api/contratos';
import { LARGURA_DO_PRAZO, minimoDaColunaDosModelos, prazoAoLado, VAO_DOS_CONTRATOS } from '../../dominio/arranjoDosContratos';
import { dataEmBrasilia } from '../../dominio/agendaPresencial';
import { rotuloDoSignatario, temTagDesconhecida, textoDoUso } from '../../dominio/contratos';
import { diaCurtoEmBrasilia } from '../../dominio/datasRelativas';
import { dataParaTela } from '../../dominio/formatos';
import { paginar, TAMANHO_DA_PAGINA, textoDaPagina } from '../../dominio/paginacao';
import {
  MODELOS_DE_CONTRATO_PRONTOS, ROTULO_MODALIDADE_CONTRATO, type ModeloDeContratoPronto,
} from '../../dominio/modelosDeContratoProntos';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { Abas } from '../../ui/Abas';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { Esqueleto } from '../../ui/Esqueleto';
import { Folha } from '../../ui/Folha';
import { Grade } from '../../ui/Grade';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { codigoApi, erroDeConexao, textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { LinhaDaLista, ListaDeLinhas } from '../../ui/LinhaDaLista';
import { InicioDaPaginacao, Paginacao } from '../../ui/Paginacao';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SecaoRecolhivel } from '../../ui/SecaoRecolhivel';
import { Selo } from '../../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAreaDaTela } from '../../ui/useAreaDaTela';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { useSecoesAbertas } from '../../ui/useSecoesAbertas';
import { EscolhaDoAluno } from '../EscolhaDoAluno';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { ListaEmColunas } from '../ListaEmColunas';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { EditorModeloDeContrato } from './EditorModeloDeContrato';
import { CartaoPrazoParaAssinar, usePrazoParaAssinar } from './PrazoParaAssinar';

export const CONTRATOS_INDISPONIVEL = 'CONTRATOS_INDISPONIVEL';
export const TEXTO_SEM_INTERNET = 'Confira a internet e tente de novo.';
const DESCRICAO = 'Acompanhe os contratos enviados aos alunos e personalize os modelos e o prazo para assinatura.';

type AbaTelaContratos = 'enviados' | 'modelos';
type FiltroSituacao = 'TODOS' | SituacaoDoContrato;
const ALVO_DOS_ENVIADOS = 'contratos-enviados';
type EditorAberto = { modelo: ModeloDeContrato | null; pronto?: ModeloDeContratoPronto | null; importar?: boolean };

const atualizadoEm = (m: ModeloDeContrato) => `Atualizado em ${dataParaTela(dataEmBrasilia(m.atualizadoEm))}`;
const porNome = (a: ModeloDeContrato, b: ModeloDeContrato) => a.nome.localeCompare(b.nome, 'pt-BR');
const dia = (iso: string) => dataParaTela(dataEmBrasilia(iso));

/**
 * Gestão › Contratos (`/treinador/contratos`).
 * Duas abas:
 * - "Contratos enviados": visão geral da consultoria com busca, filtro de situação e atalho direto para a aba Contratos do aluno.
 * - "Modelos e regras": modelos da consultoria (sem nenhum, os pontos de partida em cartões; com modelos, no menu do
 *   "+ Novo modelo") + Prazo para assinar, os dois com a mesma altura lado a lado.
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

  // `key` própria: o editor abre no topo, não na rolagem em que a lista estava (no celular, o "Usar" fica lá embaixo).
  if (editorAberto) {
    return (
      <Tela key="editor" bordas={['top']}>
        <EditorModeloDeContrato
          modelo={editorAberto.modelo}
          modeloProntoInicial={editorAberto.pronto}
          abrirImportar={editorAberto.importar}
          podeAlterar={podeAlterar}
          aoSalvar={trocarModelo}
          aoFechar={() => setEditorAberto(null)}
        />
      </Tela>
    );
  }

  return (
    <Tela key="lista" bordas={['top']}>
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
              <AbaContratosEnviados podeGerar={podeAlterar} />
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

const ROTULO_DA_SITUACAO: Record<SituacaoDoContrato, string> = { PENDENTE: 'Pendente', ASSINADO: 'Assinado', CANCELADO: 'Cancelado' };
const TOM_DA_SITUACAO = { PENDENTE: 'atencao', ASSINADO: 'sucesso', CANCELADO: 'neutro' } as const;
const caminhoDoContrato = (c: ContratoDaConsultoriaResumo) =>
  `/treinador/alunos/${encodeURIComponent(c.alunoId)}?aba=contratos&contrato=${encodeURIComponent(c.id)}`;
/** Pendente com o prazo já passado (a lista da API não traz `vencido`: o prazo é o fim do dia em Brasília, gravado como instante). */
const vencido = (c: ContratoDaConsultoriaResumo, agora: number) =>
  c.situacao === 'PENDENTE' && (c.vencido ?? (!!c.prazoAte && Date.parse(c.prazoAte) < agora));

/**
 * "Contratos enviados" (14/12): tabela no padrão das listas do Financeiro (Aluno com as iniciais, Contrato, Gerado em,
 * Situação, a data que fecha (assinado ou cancelado em; pendente: o prazo, em vermelho se venceu, ou "Sem prazo") e as
 * ações "Abrir na ficha" e ⋯); a linha inteira abre a ficha na aba Contratos, com este contrato aberto.
 * Filtro de situação com a contagem de cada uma (`porSituacao`, da mesma busca) e a busca na mesma linha.
 * Filtro, busca e página (20 por vez) vão ao servidor; trocar o filtro ou a busca volta à primeira página.
 * "Gerar contrato" (`CONTRATO_ALTERAR`, 01/01) escolhe o aluno aqui e abre a geração na ficha dele, onde se completam o
 * cadastro e o responsável e aparece o link de assinatura.
 */
function AbaContratosEnviados({ podeGerar }: { podeGerar: boolean }) {
  const { cores } = useTema();
  const [situacao, setSituacao] = useState<FiltroSituacao>('TODOS');
  const [busca, setBusca] = useState('');
  const buscaAtrasada = useAtrasado(busca.trim(), 300);
  const [pagina, setPagina] = useState(1);
  const carga = useCarregar(`contratos-consultoria:${situacao}:${pagina}:${buscaAtrasada}`, () => listarContratosDaConsultoria({
    situacao: situacao === 'TODOS' ? null : situacao, busca: buscaAtrasada || undefined, pagina: pagina - 1, tamanho: TAMANHO_DA_PAGINA,
  }));
  const dados = carga.dados;
  const velha = carga.dadosDeOutraChave;
  const contratos = dados?.itens ?? [];
  const conta = dados?.porSituacao;
  const p = paginar(dados?.total ?? 0, pagina);
  // O "agora" da tela aberta basta para dizer o vencido (a lista recarrega a cada busca e a cada filtro).
  const [agora] = useState(() => Date.now());
  const abrir = (c: ContratoDaConsultoriaResumo) => router.push(caminhoDoContrato(c) as never);
  const [acoesDe, setAcoesDe] = useState<ContratoDaConsultoriaResumo | null>(null);
  const [escolhendo, setEscolhendo] = useState(false);

  const colunas: ColunaDaTabela<ContratoDaConsultoriaResumo>[] = [
    {
      chave: 'aluno', titulo: 'Aluno', principal: true, flex: 1.4, minimo: 180,
      render: (c) => (
        <View style={estilos.aluno}>
          <IniciaisDePerfil nome={c.alunoNome} tamanho={32} />
          {/* O nome é o texto principal da linha (15/12): peso médio, na cor do texto; o título do contrato em texto normal. */}
          <Texto numberOfLines={1} cor={cores.texto} style={estilos.nomeDoAluno}>{c.alunoNome}</Texto>
        </View>
      ),
    },
    {
      chave: 'contrato', titulo: 'Contrato', flex: 1.6, minimo: 160,
      render: (c) => (
        <View>
          <Texto numberOfLines={2}>{c.titulo}</Texto>
          {c.signatario === 'RESPONSAVEL' ? <Texto variante="pequeno">{rotuloDoSignatario(c.signatario)}</Texto> : null}
        </View>
      ),
    },
    { chave: 'gerado', titulo: 'Gerado em', flex: 0.8, minimo: 96, render: (c) => <Texto style={estilos.data}>{dia(c.geradoEm)}</Texto> },
    {
      chave: 'situacao', titulo: 'Situação', flex: 0.8, minimo: 104,
      render: (c) => <Selo texto={ROTULO_DA_SITUACAO[c.situacao]} tipo={TOM_DA_SITUACAO[c.situacao]} />,
    },
    {
      chave: 'fechamento', titulo: 'Assinado/Cancelado em', flex: 1, minimo: 140,
      // Datas na fonte do app com algarismos tabulares (15/12), não na mono do `numerico`; "dd/mm" no ano corrente e
      // "dd/mm/aa" em outro (ano de Brasília). Pendente sem prazo: "Sem prazo" suave.
      render: (c) => c.assinadoEm ? <Texto style={estilos.data}>{diaCurtoEmBrasilia(c.assinadoEm)}</Texto>
        : c.canceladoEm ? <Texto style={estilos.data}>{diaCurtoEmBrasilia(c.canceladoEm)}</Texto>
        : c.situacao === 'PENDENTE' && c.prazoAte ? (
          vencido(c, agora) ? (
            // Vencido: vermelho e com o ícone (a cor não é o único sinal); o leitor de tela ouve "Prazo vencido".
            <View style={estilos.prazo} aria-label={`Prazo vencido: ${diaCurtoEmBrasilia(c.prazoAte)}`}>
              <CircleAlert size={16} color={cores.perigo} aria-hidden />
              <Texto cor={cores.perigo} style={estilos.data} aria-hidden>{`Prazo: ${diaCurtoEmBrasilia(c.prazoAte)}`}</Texto>
            </View>
          ) : <Texto style={estilos.data}>{`Prazo: ${diaCurtoEmBrasilia(c.prazoAte)}`}</Texto>
        ) : c.situacao === 'PENDENTE' ? <Texto variante="suave">Sem prazo</Texto> : <Texto variante="suave">—</Texto>,
    },
  ];

  return (
    <Cartao titulo="Contratos enviados" acoes={podeGerar ? <Botao rotulo="Gerar contrato" tipo="acao" Icone={FilePlus} aoTocar={() => setEscolhendo(true)} /> : undefined}>
      <View style={estilos.filtros}>
        <View style={estilos.campoBusca}>
          <Campo
            rotulo="Buscar por aluno ou título"
            valor={busca}
            aoMudar={(v) => { setBusca(v); setPagina(1); }}
            placeholder="Digite o nome do aluno ou título do contrato"
          />
        </View>
        <ChipsDeUmaOpcao<FiltroSituacao>
          rotulo="Situação"
          valor={situacao}
          aoMudar={(v) => { setSituacao(v); setPagina(1); }}
          opcoes={[
            { valor: 'TODOS', rotulo: 'Todos', contagem: conta && conta.PENDENTE + conta.ASSINADO + conta.CANCELADO },
            { valor: 'PENDENTE', rotulo: 'Pendentes', contagem: conta?.PENDENTE },
            { valor: 'ASSINADO', rotulo: 'Assinados', contagem: conta?.ASSINADO },
            { valor: 'CANCELADO', rotulo: 'Cancelados', contagem: conta?.CANCELADO },
          ]}
        />
      </View>

      {carga.erro ? (
        <MensagemErro texto={erroDeConexao(carga.erro) ? TEXTO_SEM_INTERNET : textoDoErro(carga.erro)} erro={carga.erro} tentarDeNovo={carga.recarregar} />
      ) : !dados || (velha && contratos.length === 0) ? (
        <Esqueleto texto="Carregando contratos enviados" cartoes={2} />
      ) : contratos.length === 0 ? (
        pagina > 1 && dados.total > 0 ? (
          <Vazio titulo="Esta página ficou vazia" texto="Os contratos mudaram desde que você abriu a lista." acao={{ rotulo: 'Ir para a primeira página', aoTocar: () => setPagina(1) }} nivel={3} />
        ) : (
          <Vazio
            Icone={FileSignature}
            texto={busca.trim() || situacao !== 'TODOS'
              ? 'Nenhum contrato encontrado com estes filtros.'
              : podeGerar ? 'Nenhum contrato enviado ainda. Toque em Gerar contrato e escolha o aluno.' : 'Nenhum contrato enviado ainda.'}
          />
        )
      ) : (
        <View style={velha ? estilos.esmaecido : null} pointerEvents={velha ? 'none' : 'auto'}>
          <InicioDaPaginacao chave={ALVO_DOS_ENVIADOS} texto={p.totalDePaginas > 1 ? `Contratos enviados, ${textoDaPagina(p).toLowerCase()}` : null}>
            <Tabela
              rotulo="Contratos enviados"
              colunas={colunas}
              linhas={contratos}
              chave={(c) => c.id}
              vao={16}
              // Soma dos mínimos das colunas, vãos e ações: abaixo disso os botões cobriam a data, então vira cartão.
              larguraMinima={860}
              aoTocarLinha={abrir}
              rotuloDaLinha={(c) => `Abrir ${c.titulo} de ${c.alunoNome}`}
              rotuloDoFim="Ações"
              larguraDoFim={ALVO_TOQUE * 2 + espaco(0.5)}
              fim={(c) => (
                <View style={estilos.acoesDaLinha}>
                  <IconeBotao Icone={ExternalLink} rotulo={`Abrir na ficha: ${c.titulo} de ${c.alunoNome}`} aoTocar={() => abrir(c)} />
                  <IconeBotao Icone={Ellipsis} rotulo={`Mais ações de ${c.titulo} de ${c.alunoNome}`} aoTocar={() => setAcoesDe(c)} />
                </View>
              )}
            />
          </InicioDaPaginacao>
        </View>
      )}
      {dados && !velha && !carga.erro ? (
        <Paginacao total={dados.total} pagina={pagina} aoMudar={setPagina} rotulo="Paginação dos contratos enviados" alvo={ALVO_DOS_ENVIADOS} />
      ) : null}
      {escolhendo ? (
        <Folha visivel titulo="Gerar contrato" subtitulo="Escolha o aluno" aoFechar={() => setEscolhendo(false)}>
          <EscolhaDoAluno semAlunos="Cadastre ou reative um aluno em Alunos para gerar o contrato dele." aoEscolher={(a) => {
            setEscolhendo(false);
            depoisDeFecharAsFolhas(() => router.push(`/treinador/alunos/${encodeURIComponent(a.id)}?aba=contratos&gerarContrato=1` as never));
          }} />
        </Folha>
      ) : null}
      {acoesDe ? (
        // As ações de contrato (cancelar, prorrogar, link, comprovante) moram no detalhe, que tem a versão: daqui, os caminhos até ele.
        <FolhaDeAcoes
          titulo={`${acoesDe.titulo} · ${acoesDe.alunoNome}`}
          aoFechar={() => setAcoesDe(null)}
          acoes={[
            { rotulo: 'Abrir contrato na ficha', Icone: ExternalLink, aoTocar: () => { const c = acoesDe; depoisDeFecharAsFolhas(() => abrir(c)); } },
            { rotulo: 'Abrir ficha do aluno', aoTocar: () => { const c = acoesDe; depoisDeFecharAsFolhas(() => router.push(`/treinador/alunos/${encodeURIComponent(c.alunoId)}` as never)); } },
          ]}
        />
      ) : null}
    </Cartao>
  );
}

interface PontoDePartida {
  chave: string;
  titulo: string;
  descricao: string;
  Icone: LucideIcon;
  rotuloAcessivel: string;
  aoUsar: () => void;
}

const ICONE_DO_PRONTO: Record<ModeloDeContratoPronto['chave'], LucideIcon> = { RECORRENTE: Repeat, ENTRADA_PARCELADO: Layers, AVISTA: Banknote };
/** Cartões de ~180 px: os cinco numa linha quando cabem (1920), senão a última linha estica (`Grade`). */
const colunasDosPontos = (largura: number) => Math.max(1, Math.min(5, Math.floor((largura + espaco(2)) / (180 + espaco(2)))));

/** Um ponto de partida no vazio dos modelos: ícone, para que serve numa linha e "Usar" (a mesma ação de antes). */
function CartaoDePartida({ ponto: p }: { ponto: PontoDePartida }) {
  const { cores } = useTema();
  return (
    <View role="group" aria-label={p.titulo} style={[estilos.ponto, { backgroundColor: cores.superficie2, borderColor: cores.divisor }]}>
      <p.Icone size={24} color={cores.textoSuave} aria-hidden />
      <Texto variante="rotulo">{p.titulo}</Texto>
      <Texto variante="pequeno" style={estilos.descricaoDoPonto}>{p.descricao}</Texto>
      <Botao rotulo="Usar" rotuloAcessivel={p.rotuloAcessivel} tipo="secundario" tamanho="pequeno" style={estilos.inicio} aoTocar={p.aoUsar} />
    </View>
  );
}

function Colunas({ principal, apoio }: { principal: ReactNode; apoio: ReactNode }) {
  const lado = prazoAoLado(useAreaDaTela().largura);
  return (
    <View style={lado ? estilos.ladoALado : estilos.empilhado}>
      <View testID="coluna-dos-modelos" style={lado ? estilos.principal : estilos.empilhado}>{principal}</View>
      <View testID="coluna-do-prazo" style={[lado ? estilos.apoio : estilos.empilhado, estilos.porCima]}>{apoio}</View>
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
  const area = useAreaDaTela().largura;
  const modelos = lista.dados ?? [];
  const ativos = modelos.filter((m) => !m.arquivadoEm).sort(porNome);
  const arquivados = modelos.filter((m) => m.arquivadoEm).sort(porNome);
  const temModelos = modelos.length > 0;
  const secoes = useSecoesAbertas(['ativos', 'arquivados'], ['ativos']);
  const [menu, setMenu] = useState<ModeloDeContrato | null>(null);
  const [arquivar, setArquivar] = useState<ModeloDeContrato | null>(null);
  const [arquivando, setArquivando] = useState(false);
  const [alerta, setAlerta] = useState<string | null>(null);
  const [novoMenu, setNovoMenu] = useState(false);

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
      ...(temTagDesconhecida(m) ? [{ texto: 'Com tag desconhecida', tipo: 'atencao' as const }] : []),
    ];
    return (
      <LinhaDaLista
        key={m.id}
        titulo={m.nome}
        metadados={[textoDoUso(m.usadoEm), atualizadoEm(m)].filter(Boolean).join(' · ')}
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

  // Os pontos de partida (14/12): os três modelos prontos, em branco e importar. Os mesmos no vazio (cartões) e no menu.
  const pontos: PontoDePartida[] = [
    ...MODELOS_DE_CONTRATO_PRONTOS.map((p): PontoDePartida => ({
      chave: p.chave, titulo: ROTULO_MODALIDADE_CONTRATO[p.modalidadeSugerida], descricao: p.descricao,
      Icone: ICONE_DO_PRONTO[p.chave], rotuloAcessivel: `Começar do modelo pronto ${p.nome}`, aoUsar: () => novoPronto(p),
    })),
    { chave: 'BRANCO', titulo: 'Em branco', descricao: 'Escreva o seu do zero, com as tags do app.', Icone: FilePlus2,
      rotuloAcessivel: 'Novo modelo em branco', aoUsar: novo },
    { chave: 'IMPORTAR', titulo: 'Importar', descricao: 'Traga o texto de um Word, de um PDF ou cole o texto.', Icone: FileUp,
      rotuloAcessivel: 'Importar modelo de Word, PDF ou texto colado', aoUsar: () => aoAbrirEditor({ modelo: null, importar: true }) },
  ];

  const corpo = () => {
    if (lista.erro && !lista.dados) return <MensagemErro texto={erroDeConexao(lista.erro) ? TEXTO_SEM_INTERNET : textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={lista.recarregar} />;
    if (!lista.dados) return <Esqueleto texto="Carregando os modelos de contrato" cartoes={2} />;
    if (!temModelos) {
      return podeAlterar ? (
        <View style={estilos.conteudoModelos}>
          <Texto variante="suave">Nenhum modelo de contrato ainda. Escolha por onde começar:</Texto>
          <Grade gap={espaco(2)} colunas={colunasDosPontos} ultimaLinha="esticar">
            {pontos.map((p) => <CartaoDePartida key={p.chave} ponto={p} />)}
          </Grade>
        </View>
      ) : (
        <Vazio Icone={FileSignature} texto="Ainda não há modelo de contrato. Peça a quem administra a consultoria." />
      );
    }
    return (
      <View style={estilos.conteudoModelos}>
        {alerta ? <Alerta tom="perigo" texto={alerta} /> : null}
        {/* Em colunas na tela larga (`minimoDaColunaDosModelos`): a lista fica baixa e o prazo ao lado não sobra vazio. */}
        {ativos.length ? <ListaEmColunas minimo={minimoDaColunaDosModelos(area)} esticarUltima>{ativos.map(linha)}</ListaEmColunas> : <Vazio texto="Nenhum modelo ativo. Os arquivados estão abaixo." />}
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
      acoes={podeAlterar && temModelos ? <Botao rotulo="Novo modelo" tipo="acao" Icone={Plus} aoTocar={() => setNovoMenu(true)} /> : undefined}
      style={estilos.esticar}
    >
      {corpo()}
      {novoMenu ? (
        <FolhaDeAcoes
          titulo="Novo modelo"
          aoFechar={() => setNovoMenu(false)}
          acoes={pontos.map((p) => ({ rotulo: p.titulo, detalhe: p.descricao, Icone: p.Icone, aoTocar: p.aoUsar }))}
        />
      ) : null}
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
  // As duas colunas com a mesma altura (14/12): o prazo estica até a base dos modelos e o contrário.
  ladoALado: { flexDirection: 'row', alignItems: 'stretch', gap: VAO_DOS_CONTRATOS },
  esticar: { flexGrow: 1 },
  ponto: { flexGrow: 1, borderWidth: 1, borderRadius: RAIO, padding: espaco(2), gap: espaco(1) },
  descricaoDoPonto: { flexGrow: 1 },
  principal: { flex: 1, minWidth: 0, gap: espaco(3) },
  apoio: { width: LARGURA_DO_PRAZO, flexShrink: 0, gap: espaco(3) },
  empilhado: { gap: espaco(3) },
  // Busca e situação na mesma linha; no estreito, a situação desce.
  filtros: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', columnGap: espaco(3), rowGap: espaco(1.5), marginBottom: espaco(2) },
  campoBusca: { flexGrow: 1, flexBasis: 280, maxWidth: 480 },
  aluno: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minWidth: 0 },
  nomeDoAluno: { flexShrink: 1, fontFamily: fontes.medio },
  data: { fontVariant: ['tabular-nums'] },
  prazo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  acoesDaLinha: { flexDirection: 'row', alignItems: 'center' },
  esmaecido: { opacity: 0.6 },
  acoes: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  arquivados: { marginTop: espaco(1) },
  conteudoModelos: { gap: espaco(2) },
  inicio: { alignSelf: 'flex-start' },
});
