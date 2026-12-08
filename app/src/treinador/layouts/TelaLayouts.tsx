import { Pencil, Plus, Star, Trash2, X } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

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
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_LISTA, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Campo } from '../../ui/Campo';
import { EscolhaEmFolha, type OpcaoDaFolha } from '../../ui/EscolhaEmFolha';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import { Tabela, type ColunaDaTabela } from '../../ui/Tabela';
import { Tela } from '../../ui/Tela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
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
  const { cores } = useTema();
  const { avisar } = useAviso();
  const podeAlterar = pode('LAYOUT_ALTERAR');

  const [busca, setBusca] = useState('');
  const [tipoLayout, setTipoLayout] = useState<TipoLayout | null>(null);
  const [tipoEnvio, setTipoEnvio] = useState<TipoEnvio | null>(null);
  const [status, setStatus] = useState<FiltroStatus>('ATIVOS');
  const [buscaTipoLayout, setBuscaTipoLayout] = useState('');
  const [buscaTipoEnvio, setBuscaTipoEnvio] = useState('');

  const [editando, setEditando] = useState<LayoutDeEnvio | 'novo' | null>(null);
  const [paraExcluir, setParaExcluir] = useState<LayoutDeEnvio | null>(null);
  const [excluindo, setExcluindo] = useState(false);
  const [marcandoPadraoId, setMarcandoPadraoId] = useState<string | null>(null);

  const ativoParam = status === 'ATIVOS' ? true : status === 'INATIVOS' ? false : null;
  const chave = JSON.stringify({ tipoLayout, tipoEnvio, ativoParam, busca: busca.trim() });
  const carga = useCarregar(chave, () =>
    listarLayouts({
      tipoLayout,
      tipoEnvio,
      ativo: ativoParam,
      busca: busca.trim() || undefined,
    }),
  );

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
      lista.push({ id: 'status', rotulo: `Status: ${rotuloStatus}`, remover: () => setStatus('ATIVOS') });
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
        setMarcandoPadraoId(null);
        avisar(`"${layout.nome}" definido como padrão.`, 'sucesso');
        carga.recarregar();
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
        setExcluindo(false);
        setParaExcluir(null);
        avisar('Layout excluído.', 'sucesso');
        carga.recarregar();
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
          {l.padrao ? <Selo texto="Padrão" tipo="sucesso" /> : null}
        </View>
      ),
    },
    {
      chave: 'tipoLayout',
      titulo: 'TIPO LAYOUT',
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
      titulo: 'STATUS',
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
        carga.recarregar();
      }}
    />
  ) : (
    <View style={estilos.corpo}>
      <Cabecalho
        titulo="Layouts"
        subtitulo="Modelos de e-mail, WhatsApp e impressão com tags trocadas pelos dados de cada pessoa."
        acoes={
          podeAlterar ? (
            <Botao rotulo="+ Novo layout" Icone={Plus} aoTocar={() => setEditando('novo')} />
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
          rotulo="Tipo Layout"
          valor={tipoLayout}
          opcoes={opcoesTipoLayout}
          aoMudar={setTipoLayout}
          busca={{ valor: buscaTipoLayout, aoMudar: setBuscaTipoLayout, rotulo: 'Buscar tipo de layout' }}
        />
        <EscolhaEmFolha<TipoEnvio | null>
          rotulo="Tipo de Envio"
          valor={tipoEnvio}
          opcoes={opcoesTipoEnvio}
          aoMudar={setTipoEnvio}
          busca={{ valor: buscaTipoEnvio, aoMudar: setBuscaTipoEnvio, rotulo: 'Buscar tipo de envio' }}
        />
        <EscolhaEmFolha<FiltroStatus>
          rotulo="Status"
          valor={status}
          opcoes={OPCOES_STATUS}
          aoMudar={setStatus}
        />
      </View>

      {chipsAtivos.length > 0 ? (
        <View style={estilos.chips}>
          {chipsAtivos.map((chip) => (
            <Pressable
              key={chip.id}
              accessibilityRole="button"
              accessibilityLabel={`Remover filtro ${chip.rotulo}`}
              onPress={chip.remover}
              style={[estilos.chip, { backgroundColor: cores.superficie2, borderColor: cores.bordaCampo }]}
            >
              <Texto variante="pequeno" cor={cores.texto}>{chip.rotulo}</Texto>
              <X size={14} color={cores.textoSuave} />
            </Pressable>
          ))}
          <Botao rotulo="Limpar filtros" tipo="fantasma" tamanho="pequeno" aoTocar={limparFiltros} />
        </View>
      ) : null}

      {carga.erro ? (
        <MensagemErro
          texto={`Não foi possível carregar os layouts. ${textoDoErro(carga.erro)}`}
          erro={carga.erro}
          tentarDeNovo={carga.recarregar}
        />
      ) : !carga.dados ? (
        <Esqueleto texto="Carregando layouts" cartoes={3} />
      ) : carga.dados.length === 0 ? (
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
                ? { rotulo: '+ Novo layout', aoTocar: () => setEditando('novo') }
                : undefined
          }
        />
      ) : (
        <Tabela
          rotulo="Layouts de comunicação"
          colunas={colunas}
          linhas={carga.dados}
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
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: espaco(0.5),
    paddingHorizontal: espaco(1.25),
    paddingVertical: espaco(0.5),
    borderWidth: 1,
    borderRadius: RAIO_CONTROLE,
  },
  celulaNome: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(0.75) },
});
