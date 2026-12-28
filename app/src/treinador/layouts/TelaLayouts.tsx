import { useLocalSearchParams } from 'expo-router';
import { Pencil, Plus, Star, Trash2, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  definirLayoutPadrao,
  excluirLayout,
  listarLayouts,
  type LayoutDeEnvio,
} from '../../api/layouts';
import {
  ROTULO_TIPO_ENVIO,
  ROTULO_TIPO_LAYOUT,
  type TipoEnvio,
  type TipoLayout,
} from '../../dominio/tagsDeLayout';
import { semAcento } from '../../dominio/telas';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco, LARGURA_LISTA } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { esquecerDaSessao } from '../../ui/cacheDaSessao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { EscolhaEmFolha, type OpcaoDaFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { Alerta, MensagemErro, Vazio } from '../../ui/Estados';
import { erroDeConexao, textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useAtrasado, useCarregar } from '../../ui/useCarregar';
import { EditorDeLayout } from './EditorDeLayout';

type FiltroStatus = 'ATIVOS' | 'INATIVOS' | 'TODOS';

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

const OPCOES_STATUS: readonly OpcaoDaFolha<FiltroStatus>[] = [
  { valor: 'ATIVOS', rotulo: 'Ativos' },
  { valor: 'INATIVOS', rotulo: 'Inativos' },
  { valor: 'TODOS', rotulo: 'Todos' },
];

export function TelaLayouts({ embutida = false }: { embutida?: boolean }) {
  const { pode } = useSessao();
  const { avisar } = useAviso();
  const podeAlterar = pode('LAYOUT_ALTERAR');

  const [busca, setBusca] = useState('');
  // Quem chega por atalho (`?tipo=INTERESSADO`) já abre filtrado; valor desconhecido é ignorado.
  const { tipo } = useLocalSearchParams<{ tipo?: string }>();
  const [tipoLayout, setTipoLayout] = useState<TipoLayout | null>(() => TIPOS_LAYOUT.find((t) => t === tipo) ?? null);
  const [tipoEnvio, setTipoEnvio] = useState<TipoEnvio | null>(null);
  const [status, setStatus] = useState<FiltroStatus>('ATIVOS');
  const [buscaTipoLayout, setBuscaTipoLayout] = useState('');
  const [buscaTipoEnvio, setBuscaTipoEnvio] = useState('');

  const [editando, setEditando] = useState<LayoutDeEnvio | 'novo' | null>(null);
  const [paraExcluir, setParaExcluir] = useState<LayoutDeEnvio | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [marcandoPadraoId, setMarcandoPadraoId] = useState<string | null>(null);

  const ativoParam = status === 'ATIVOS' ? true : status === 'INATIVOS' ? false : null;
  // A busca só vai à API depois de uma pausa na digitação.
  const buscaAtrasada = useAtrasado(busca.trim());
  const chave = JSON.stringify({ tipoLayout, tipoEnvio, ativoParam, busca: buscaAtrasada });
  const carga = useCarregar(chave, () =>
    listarLayouts({
      tipoLayout,
      tipoEnvio,
      ativo: ativoParam,
      busca: buscaAtrasada || undefined,
    }),
  );
  // O `useCarregar` perde os dados quando a recarga falha: a última lista boa (com a chave dela) fica aqui, para um erro
  // de recarga não trocar a lista pela tela de erro. Ajuste de estado no render, sem efeito.
  const [ultima, setUltima] = useState<{ chave: string; dados: readonly LayoutDeEnvio[] } | null>(null);
  if (carga.dados && carga.dados !== ultima?.dados && !carga.dadosDeOutraChave) setUltima({ chave, dados: carga.dados });
  // Erro depois de trocar filtro ou busca é tela de erro: a lista do filtro anterior, com os chips novos, mentiria.
  // Também vale no "Tentar de novo": a lista fica enquanto a nova tentativa carrega.
  const lista = carga.dados ?? (ultima?.chave === chave ? ultima.dados : undefined);
  const recarregar = carga.recarregar;

  const opcoesTipoLayout = useMemo<OpcaoDaFolha<TipoLayout | null>[]>(() => {
    const termo = semAcento(buscaTipoLayout);
    const todas: OpcaoDaFolha<TipoLayout | null>[] = [
      { valor: null, rotulo: 'Todos' },
      ...TIPOS_LAYOUT.map((v) => ({ valor: v as TipoLayout | null, rotulo: ROTULO_TIPO_LAYOUT[v] })),
    ];
    return termo ? todas.filter((o) => semAcento(o.rotulo).includes(termo)) : todas;
  }, [buscaTipoLayout]);

  const opcoesTipoEnvio = useMemo<OpcaoDaFolha<TipoEnvio | null>[]>(() => {
    const termo = semAcento(buscaTipoEnvio);
    const todas: OpcaoDaFolha<TipoEnvio | null>[] = [
      { valor: null, rotulo: 'Todos' },
      ...TIPOS_ENVIO.map((v) => ({ valor: v as TipoEnvio | null, rotulo: ROTULO_TIPO_ENVIO[v] })),
    ];
    return termo ? todas.filter((o) => semAcento(o.rotulo).includes(termo)) : todas;
  }, [buscaTipoEnvio]);

  const chipsAtivos = useMemo(() => {
    const lista: { id: string; rotulo: string; remover: () => void }[] = [];
    if (busca.trim()) lista.push({ id: 'busca', rotulo: `Busca: "${busca.trim()}"`, remover: () => setBusca('') });
    if (tipoLayout) lista.push({ id: 'tipoLayout', rotulo: `Tipo: ${ROTULO_TIPO_LAYOUT[tipoLayout]}`, remover: () => setTipoLayout(null) });
    if (tipoEnvio) lista.push({ id: 'tipoEnvio', rotulo: `Envio: ${ROTULO_TIPO_ENVIO[tipoEnvio]}`, remover: () => setTipoEnvio(null) });
    if (status !== 'ATIVOS') {
      const rotuloStatus = OPCOES_STATUS.find((s) => s.valor === status)?.rotulo ?? status;
      lista.push({ id: 'status', rotulo: `Situação: ${rotuloStatus}`, remover: () => setStatus('ATIVOS') });
    }
    return lista;
  }, [busca, tipoLayout, tipoEnvio, status]);

  const limparFiltros = () => {
    setBusca('');
    setTipoLayout(null);
    setTipoEnvio(null);
    setStatus('ATIVOS');
  };

  const tornarPadrao = (layout: LayoutDeEnvio) => {
    if (!podeAlterar || !layout.ativo || layout.padrao) return;
    setMarcandoPadraoId(layout.id);
    definirLayoutPadrao(layout.id).then(
      () => {
        esquecerDaSessao('layouts-ativos:');
        setMarcandoPadraoId(null);
        avisar(`"${layout.nome}" definido como padrão.`, 'sucesso');
        recarregar();
      },
      (err: unknown) => {
        setMarcandoPadraoId(null);
        avisar(textoDoErro(err), 'perigo');
      },
    );
  };

  const confirmarExclusao = () => {
    if (!paraExcluir) return;
    setExcluindo(true);
    excluirLayout(paraExcluir.id).then(
      () => {
        esquecerDaSessao('layouts-ativos:');
        setExcluindo(false);
        setParaExcluir(null);
        avisar('Layout excluído.', 'sucesso');
        recarregar();
      },
      (err: unknown) => {
        setExcluindo(false);
        setParaExcluir(null);
        avisar(textoDoErro(err), 'perigo');
      },
    );
  };

  const colunas: ColunaDaTabela<LayoutDeEnvio>[] = [
    {
      chave: 'nome',
      titulo: 'NOME',
      principal: true,
      flex: 2,
      minimo: 180,
      render: (l) => (
        <View style={estilos.celulaNome}>
          <Texto variante="bloco" numberOfLines={1}>{l.nome}</Texto>
          {l.padrao ? <Selo texto="Padrão" /> : null}
        </View>
      ),
    },
    {
      chave: 'tipoLayout',
      titulo: 'TIPO DE LAYOUT',
      flex: 1.2,
      render: (l) => <Texto>{ROTULO_TIPO_LAYOUT[l.tipoLayout]}</Texto>,
    },
    {
      chave: 'tipoEnvio',
      titulo: 'TIPO DE ENVIO',
      flex: 1,
      render: (l) => <Texto>{ROTULO_TIPO_ENVIO[l.tipoEnvio]}</Texto>,
    },
    {
      chave: 'status',
      titulo: 'SITUAÇÃO',
      largura: 110,
      render: (l) => <Selo texto={l.ativo ? 'Ativo' : 'Inativo'} tipo={l.ativo ? 'sucesso' : 'neutro'} />,
    },
    {
      chave: 'acoes',
      titulo: 'AÇÕES',
      acao: true,
      largura: 148,
      alinhar: 'direita',
      render: (l) => (
        <LinhaDeAcoes alinhar="fim">
          <IconeBotao
            Icone={Pencil}
            rotulo={`Editar ${l.nome}`}
            aoTocar={() => setEditando(l)}
          />
          {podeAlterar && l.ativo && !l.padrao ? (
            <IconeBotao
              Icone={Star}
              rotulo={`Tornar padrão ${l.nome}`}
              desabilitado={marcandoPadraoId === l.id}
              aoTocar={() => tornarPadrao(l)}
            />
          ) : null}
          {podeAlterar ? (
            <IconeBotao
              Icone={Trash2}
              rotulo={`Excluir ${l.nome}`}
              aoTocar={() => setParaExcluir(l)}
            />
          ) : null}
        </LinhaDeAcoes>
      ),
    },
  ];

  const conteudo = editando ? (
    <EditorDeLayout
      inicial={editando === 'novo' ? null : editando}
      aoVoltar={() => setEditando(null)}
      aoSalvo={() => {
        setEditando(null);
        recarregar();
      }}
    />
  ) : (
    <View style={estilos.corpo}>
      <Cabecalho
        titulo="Layouts"
        descricao="Modelos de e-mail, WhatsApp e impressão com tags trocadas pelos dados de cada pessoa."
        acoes={
          podeAlterar ? (
            <Botao rotulo="Novo layout" Icone={Plus} aoTocar={() => setEditando('novo')} />
          ) : undefined
        }
      />

      <View style={estilos.filtros}>
        <View style={estilos.campoBusca}>
          <Campo
            rotulo="Buscar por nome"
            rotuloOculto
            rotuloAcessivel="Buscar por nome"
            placeholder="Buscar por nome"
            valor={busca}
            aoMudar={setBusca}
          />
        </View>
        <EscolhaEmFolha<TipoLayout | null>
          rotulo="Tipo de layout"
          valor={tipoLayout}
          opcoes={opcoesTipoLayout}
          aoMudar={setTipoLayout}
          busca={{ valor: buscaTipoLayout, aoMudar: setBuscaTipoLayout, rotulo: 'Buscar tipo de layout' }}
        />
        <EscolhaEmFolha<TipoEnvio | null>
          rotulo="Tipo de envio"
          valor={tipoEnvio}
          opcoes={opcoesTipoEnvio}
          aoMudar={setTipoEnvio}
          busca={{ valor: buscaTipoEnvio, aoMudar: setBuscaTipoEnvio, rotulo: 'Buscar tipo de envio' }}
        />
        <EscolhaEmFolha<FiltroStatus>
          rotulo="Situação"
          valor={status}
          opcoes={OPCOES_STATUS}
          aoMudar={setStatus}
        />
      </View>

      {chipsAtivos.length > 0 ? (
        <View style={estilos.chips}>
          {chipsAtivos.map((chip) => (
            <Botao
              key={chip.id}
              rotulo={chip.rotulo}
              rotuloAcessivel={`Remover filtro ${chip.rotulo}`}
              Icone={X}
              tipo="secundario"
              tamanho="pequeno"
              aoTocar={chip.remover}
            />
          ))}
          <Botao rotulo="Limpar filtros" tipo="fantasma" tamanho="pequeno" aoTocar={limparFiltros} />
        </View>
      ) : null}

      {carga.erro && lista ? (
        <Alerta
          tom="atencao"
          texto={`Não foi possível atualizar a lista; ela mostra o último resultado carregado. ${
            erroDeConexao(carga.erro) ? 'Confira a internet e tente de novo.' : textoDoErro(carga.erro)
          }`}
        >
          <View style={estilos.acaoDoAlerta}>
            <Botao rotulo="Tentar de novo" tipo="secundario" aoTocar={recarregar} />
          </View>
        </Alerta>
      ) : null}

      {carga.erro && !lista ? (
        <MensagemErro
          texto={`Não foi possível carregar os layouts. ${textoDoErro(carga.erro)}`}
          erro={carga.erro}
          tentarDeNovo={recarregar}
        />
      ) : !lista ? (
        <Esqueleto texto="Carregando layouts" cartoes={3} />
      ) : lista.length === 0 ? (
        <Vazio
          titulo="Nenhum layout encontrado"
          texto={
            chipsAtivos.length > 0
              ? 'Nenhum layout corresponde aos filtros escolhidos.'
              : 'Crie seu primeiro layout de mensagem para usar no dia a dia.'
          }
          acao={
            chipsAtivos.length > 0
              ? { rotulo: 'Limpar filtros', aoTocar: limparFiltros }
              : podeAlterar
                ? { rotulo: 'Novo layout', aoTocar: () => setEditando('novo') }
                : undefined
          }
        />
      ) : (
        <Tabela
          rotulo="Layouts de comunicação"
          colunas={colunas}
          linhas={lista}
          chave={(l) => l.id}
          larguraMinima={640}
          aoTocarLinha={(l) => setEditando(l)}
          rotuloDaLinha={(l) => `Abrir layout ${l.nome}`}
        />
      )}

      <PainelConfirmacao
        visivel={!!paraExcluir}
        titulo="Excluir layout?"
        mensagem={`"${paraExcluir?.nome ?? ''}" será removido permanentemente.`}
        rotuloConfirmar="Excluir"
        perigo
        carregando={excluindo}
        aoConfirmar={confirmarExclusao}
        aoCancelar={() => setParaExcluir(null)}
      />
    </View>
  );

  return (
    <Tela largura={LARGURA_LISTA} bordas={embutida ? ['top'] : undefined}>
      {conteudo}
    </Tela>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(2) },
  filtros: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  campoBusca: { flexGrow: 1, minWidth: 200, maxWidth: 320 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.75) },
  acaoDoAlerta: { marginTop: espaco(1), alignItems: 'flex-start' },
  celulaNome: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(0.75) },
});
