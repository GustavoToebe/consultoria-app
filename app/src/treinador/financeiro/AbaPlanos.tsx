import { Archive, ArchiveRestore, Ellipsis, Link2, Pencil, Plus, ReceiptText, Scale, TrendingUp, UserRoundCheck, WalletCards } from 'lucide-react-native';
import { useFocusEffect } from 'expo-router';
import { useCallback, useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { PlanoResponse } from '../../api/financeiroTipos';
import { arquivarPlanoComercial, desarquivarPlanoComercial, listarAlunosAtivosPorPlano, listarPlanosComerciais } from '../../api/rotas';
import { TEXTO_DO_PLANO_KIWIFY } from '../../dominio/kiwify';
import {
  chipsDoQueInclui, fraseCorrida, ordenarPlanos, SOBRE_OS_PLANOS, textoDoEquivalenteMensal, textoDoMinimoNaLista, textoDoValorDoPlano,
} from '../../dominio/planosComerciais';
import { textoDoQueInclui } from '../../dominio/planosAtivos';
import { seloDoPlanoNaInscricao } from '../../dominio/planosDaInscricao';
import { podeReajustar } from '../../dominio/reajusteERepasse';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { Cabecalho } from '../../ui/Cabecalho';
import { Interruptor } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { DicaDeTexto } from '../../ui/DicaDeTexto';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { comIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Selo } from '../../ui/Selo';
import type { ColunaDaTabela } from '../../ui/Tabela';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { FolhaDeAcoes } from '../FolhaDeAcoes';
import { avisoDeConflito, ehConflito } from './comum';
import { FolhaReajustarPlano } from './FolhaReajustarPlano';
import { ListaOuTabela } from './ListaOuTabela';
import { depoisDoMenu } from './MenuDaCobranca';
import { ModalDoPlano } from './ModalDoPlano';

const ITENS_SOBRE_OS_PLANOS = comIcones(SOBRE_OS_PLANOS, [WalletCards, UserRoundCheck, Link2, Scale, Archive, ReceiptText]);
/** Abaixo disto a tabela vira cartões (a área do item em Configurações, no PC, cabe as seis colunas). */
const LARGURA_DA_TABELA = 680;

/**
 * Planos comerciais da consultoria (o que o aluno contrata do treinador; não confundir com a assinatura da consultoria
 * em Assinatura e faturas). Redesenho de 15/12 (`docs/planos/planos-comerciais-redesenho-15-12.md`): uma tabela, um plano por
 * linha (Plano, Valor com o equivalente mensal embaixo, Alunos ativos, Tempo mínimo, Inscrição, Link de pagamento e o ⋯),
 * na ordem de `ordenarPlanos`; a linha abre o modal. Sem `ALUNO_LER` a contagem de alunos não é pedida nem aparece. Criar, editar e arquivar exigem `FINANCEIRO_ALTERAR`; arquivar não apaga as contratações.
 * Com `titulo` (Configurações), o cabeçalho da tela é daqui (título, ⓘ e as ações); sem ele (aba do Financeiro), uma barra.
 */
export function AbaPlanos({ podeAlterar, titulo }: { podeAlterar: boolean; titulo?: string }) {
  const { kiwifyHabilitada, pode, soAlunosProprios } = useSessao();
  const { avisar } = useAviso();
  const { cores } = useTema();
  const [arquivados, setArquivados] = useState(false);
  const [aberto, setAberto] = useState<PlanoResponse | 'novo' | null>(null);
  const [arquivar, setArquivar] = useState<PlanoResponse | null>(null);
  const [reajustar, setReajustar] = useState<PlanoResponse | null>(null);
  const [arquivando, setArquivando] = useState(false);
  const [erroAoArquivar, setErroAoArquivar] = useState<unknown>(null);
  const lista = useCarregar(`planos-comerciais|${arquivados}`, () => listarPlanosComerciais(arquivados));
  // Pedido à parte: se a contagem falha, os planos continuam na tela e ela fica "—".
  const podeVerAlunos = pode('ALUNO_LER');
  const ativos = useCarregar(podeVerAlunos ? 'planos-comerciais|alunos-ativos' : null, listarAlunosAtivosPorPlano);
  const { recarregar: recarregarLista } = lista;
  const { recarregar: recarregarAtivos } = ativos;
  const recarregar = useCallback(() => { recarregarLista(); recarregarAtivos(); }, [recarregarLista, recarregarAtivos]);
  /** Plano fora da resposta não tem ninguém ativo; `null` = não se sabe (carregando ou falhou). */
  const ativosDo = (p: PlanoResponse) => (ativos.dados && !ativos.erro ? ativos.dados.find((a) => a.planoId === p.id)?.alunosAtivos ?? 0 : null);
  useFocusEffect(useCallback(() => { recarregar(); }, [recarregar]));
  const dados = lista.dados ? ordenarPlanos(lista.dados) : null;

  const confirmarArquivar = () => {
    if (!arquivar) return;
    setArquivando(true);
    setErroAoArquivar(null);
    arquivarPlanoComercial(arquivar.id, arquivar.versao).then(() => {
      setArquivando(false);
      setArquivar(null);
      avisar('Plano arquivado.', 'sucesso');
      recarregar();
    }, (e: unknown) => {
      setArquivando(false);
      if (ehConflito(e)) {
        setArquivar(null);
        avisar(avisoDeConflito('O plano foi alterado'), 'neutro');
        recarregar();
        return;
      }
      setErroAoArquivar(e);
    });
  };

  // Sem confirmação: desfaz-se arquivando de novo e não mexe em cobrança.
  const desarquivar = (p: PlanoResponse) => {
    desarquivarPlanoComercial(p.id, p.versao).then(() => {
      avisar('Plano desarquivado.', 'sucesso');
      recarregar();
    }, (e: unknown) => {
      if (!ehConflito(e)) {
        avisar(textoDoErro(e), 'perigo');
        return;
      }
      avisar(avisoDeConflito('O plano foi alterado'), 'neutro');
      recarregar();
    });
  };

  // O balão desce por cima da tabela: o topo sobe de camada enquanto ele está aberto (na web toda `View` empilha).
  const [dicaAberta, setDicaAberta] = useState(false);
  const dica = <DicaDeTexto rotulo="Sobre os planos comerciais" texto={fraseCorrida(SOBRE_OS_PLANOS)} itens={ITENS_SOBRE_OS_PLANOS} aoMudar={setDicaAberta} />;
  const controles = (
    <LinhaDeAcoes alinhar="fim">
      <Interruptor rotulo="Mostrar arquivados" valor={arquivados} aoMudar={setArquivados} />
      {/* Sem planos, o "Novo plano" fica só no estado vazio (um botão por área). */}
      {podeAlterar && dados?.length !== 0 ? <Botao rotulo="Novo plano" Icone={Plus} aoTocar={() => setAberto('novo')} /> : null}
    </LinhaDeAcoes>
  );

  const colunas: ColunaDaTabela<PlanoResponse>[] = [
    { chave: 'plano', titulo: 'Plano', flex: 1.6, minimo: 140, principal: true, render: (p) => <CelulaDoPlano plano={p} /> },
    { chave: 'valor', titulo: 'Valor', flex: 1.5, minimo: 130, render: (p) => <CelulaDoValor plano={p} /> },
    ...(podeVerAlunos ? [{ chave: 'ativos', titulo: 'Alunos ativos', flex: 0.7, minimo: 64, render: (p: PlanoResponse) => <Numero apagado={p.arquivado || !ativosDo(p)}>{String(ativosDo(p) ?? '—')}</Numero> }] : []),
    { chave: 'minimo', titulo: 'Tempo mínimo', flex: 1.1, minimo: 92, render: (p) => <Texto cor={p.arquivado ? cores.textoSuave : undefined}>{semQuebra(textoDoMinimoNaLista(p))}</Texto> },
    { chave: 'inscricao', titulo: 'Inscrição', flex: 1, minimo: 100, render: (p) => <SeloDaInscricao plano={p} /> },
    { chave: 'link', titulo: 'Link de pagamento', flex: 1.1, minimo: 90, render: (p) => <SelosDoPagamento plano={p} kiwify={kiwifyHabilitada} /> },
  ];

  return (
    <View style={estilos.coluna}>
      {titulo ? <View style={dicaAberta ? estilos.porCima : null}><Cabecalho titulo={titulo} depoisDaAjuda={dica} acoes={controles} /></View> : (
        <View style={[estilos.barra, dicaAberta ? estilos.porCima : null]}>
          <View style={estilos.contagem}>
            {dados ? <Texto variante="suave">{`${dados.length} ${dados.length === 1 ? 'plano' : 'planos'}`}</Texto> : null}
            {dica}
          </View>
          {controles}
        </View>
      )}
      {lista.erro ? <MensagemErro texto={textoDoErro(lista.erro)} erro={lista.erro} tentarDeNovo={recarregar} /> : null}
      {!dados && lista.carregando ? <Esqueleto /> : null}
      {dados && dados.length === 0 ? <SemPlanos podeAlterar={podeAlterar} aoCriar={() => setAberto('novo')} /> : null}
      {dados && dados.length > 0 ? (
        <ListaOuTabela rotulo="Planos comerciais" linhas={dados} chave={(p) => p.id} colunas={colunas} larguraMinima={LARGURA_DA_TABELA}
          item={(p) => ({
            titulo: p.nome,
            detalhe: [textoDoValorDoPlano(p.valorCentavos, p.periodicidade), semQuebra(textoDoEquivalenteMensal(p.valorCentavos, p.periodicidade)), textoDosAtivos(ativosDo(p)), textoDoMinimoNaLista(p),
              textoDoQueInclui(p), p.linkDePagamento ? 'Com link' : null, kiwifyHabilitada && p.kiwifyAssinatura ? TEXTO_DO_PLANO_KIWIFY : null]
              .filter((t): t is string => !!t && t !== '—').join(' · '),
            selo: p.arquivado ? { texto: 'Arquivado', tipo: 'neutro' } : seloDoPlanoNaInscricao(p),
          })}
          aoTocar={(p) => setAberto(p)} rotuloDaLinha={(p) => `Abrir plano ${p.nome}`}
          fim={podeAlterar ? (p) => <MenuDoPlano plano={p} aoReajustar={podeVerAlunos && !soAlunosProprios && podeReajustar(p) ? () => setReajustar(p) : undefined} aoEditar={() => setAberto(p)} aoArquivar={() => { setErroAoArquivar(null); setArquivar(p); }} aoDesarquivar={() => desarquivar(p)} /> : undefined} />
      ) : null}
      {aberto ? <ModalDoPlano key={aberto === 'novo' ? 'novo' : `${aberto.id}:${aberto.versao}`} plano={aberto === 'novo' ? null : aberto}
        podeAlterar={podeAlterar} aoFechar={() => setAberto(null)} aoMudar={recarregar} /> : null}
      {reajustar ? <FolhaReajustarPlano plano={reajustar} aoFechar={() => setReajustar(null)} /> : null}
      <PainelConfirmacao visivel={!!arquivar} titulo="Arquivar este plano?"
        mensagem="O plano deixa de aparecer para novas contratações. Quem já contratou continua com as cobranças que já existem."
        rotuloConfirmar="Arquivar plano" rotuloCancelar="Voltar" perigo carregando={arquivando}
        aoConfirmar={confirmarArquivar} aoCancelar={() => setArquivar(null)}>
        {erroAoArquivar ? <MensagemErro texto={textoDoErro(erroAoArquivar)} erro={erroAoArquivar} /> : null}
      </PainelConfirmacao>
    </View>
  );
}

/** Nenhum plano: o que é um plano, onde se contrata e onde aparece (o resto está no ⓘ ao lado, sempre na tela) e o "Novo plano". */
function SemPlanos({ podeAlterar, aoCriar }: { podeAlterar: boolean; aoCriar: () => void }) {
  return (
    <Cartao>
      <Vazio Icone={WalletCards} titulo="Nenhum plano comercial ainda" nivel={2} itens={ITENS_SOBRE_OS_PLANOS.slice(0, 3)}
        texto={podeAlterar ? undefined : 'Peça a quem gerencia o financeiro para criar os planos.'}
        acao={podeAlterar ? { rotulo: 'Novo plano', tipo: 'primario', Icone: Plus, aoTocar: aoCriar } : undefined} />
    </Cartao>
  );
}

/** Nome e, embaixo, os chips do que inclui; arquivado com o selo "Arquivado" e o nome em texto secundário. */
function CelulaDoPlano({ plano: p }: { plano: PlanoResponse }) {
  const { cores } = useTema();
  return (
    <View style={estilos.celula}>
      <Texto variante="rotulo" cor={p.arquivado ? cores.textoSuave : cores.texto}>{p.nome}</Texto>
      <View style={estilos.selos}>
        {chipsDoQueInclui(p).map((c) => <Selo key={c} texto={c} tipo="neutro" />)}
        {p.arquivado ? <Selo texto="Arquivado" tipo="neutro" /> : null}
      </View>
    </View>
  );
}

/** Espaços sem quebra: na tabela apertada (Configurações em 1280) "≈ R$ 18,75/mês" e "Sem mínimo" não partem no meio. */
const semQuebra = (t: string) => t.replace(/ /g, '\u00A0');
/** No valor, o dinheiro ("R$ 225,00", "≈ R$ 18,75") fica inteiro; a linha pode quebrar antes do período ("/ ano", "/mês"). */
const semQuebrarValor = (t: string) => t.replace(/^(≈ )?R\$\s/, (m) => m.replace(/ /g, '\u00A0')).replace(/\/mês$/, '\u200B/mês');

/** O que se cobra e, embaixo, quanto dá por mês (só quando a periodicidade não é mensal). */
function CelulaDoValor({ plano: p }: { plano: PlanoResponse }) {
  const equivalente = textoDoEquivalenteMensal(p.valorCentavos, p.periodicidade);
  return (
    <View>
      <Numero apagado={p.arquivado}>{semQuebrarValor(textoDoValorDoPlano(p.valorCentavos, p.periodicidade))}</Numero>
      {equivalente !== '—' ? <Texto variante="suave" style={estilos.tabular}>{semQuebrarValor(equivalente)}</Texto> : null}
    </View>
  );
}

const textoDosAtivos = (n: number | null) => (n === null ? null : semQuebra(n === 0 ? 'Nenhum aluno ativo' : n === 1 ? '1 aluno ativo' : `${n} alunos ativos`));

/** Valor em reais: a fonte do app com algarismos tabulares (nunca a mono). */
function Numero({ apagado, children }: { apagado: boolean; children: string }) {
  const { cores } = useTema();
  return <Texto cor={apagado ? cores.textoSuave : undefined} style={estilos.tabular}>{children}</Texto>;
}

function SeloDaInscricao({ plano }: { plano: PlanoResponse }) {
  const s = seloDoPlanoNaInscricao(plano);
  return <View style={estilos.inicio}><Selo texto={s.texto} tipo={plano.arquivado ? 'neutro' : s.tipo} ponto={!plano.arquivado && s.tipo === 'sucesso'} /></View>;
}

/** "Com link" e, com a Kiwify ligada, a assinatura por ela; nenhum dos dois, "—". */
function SelosDoPagamento({ plano: p, kiwify }: { plano: PlanoResponse; kiwify: boolean }) {
  const selos: ReactNode[] = [];
  if (p.linkDePagamento) selos.push(<Selo key="link" texto="Com link" tipo="neutro" Icone={Link2} />);
  if (kiwify && p.kiwifyAssinatura) selos.push(<Selo key="kiwify" texto={TEXTO_DO_PLANO_KIWIFY} tipo="neutro" />);
  return selos.length ? <View style={estilos.selos}>{selos}</View> : <Texto variante="suave">—</Texto>;
}

/** O ⋯ da linha: Editar, Reajustar alunos (no recorrente) e Arquivar; no arquivado, Desarquivar. */
function MenuDoPlano({ plano, aoEditar, aoReajustar, aoArquivar, aoDesarquivar }: {
  plano: PlanoResponse; aoEditar: () => void; aoReajustar?: () => void; aoArquivar: () => void; aoDesarquivar: () => void;
}) {
  const [aberto, setAberto] = useState(false);
  return (
    <>
      <IconeBotao Icone={Ellipsis} rotulo={`Ações do plano ${plano.nome}`} aoTocar={() => setAberto(true)} />
      {aberto ? (
        <FolhaDeAcoes titulo={plano.nome} aoFechar={() => setAberto(false)} acoes={plano.arquivado ? [
          { rotulo: 'Desarquivar', detalhe: 'Volta a aparecer nas novas contratações.', Icone: ArchiveRestore, aoTocar: () => depoisDoMenu(aoDesarquivar) },
        ] : [
          { rotulo: 'Editar', Icone: Pencil, aoTocar: () => depoisDoMenu(aoEditar) },
          ...(aoReajustar ? [{ rotulo: 'Reajustar alunos', detalhe: 'Leva o preço atual a quem já contratou.', Icone: TrendingUp, aoTocar: () => depoisDoMenu(aoReajustar) }] : []),
          { rotulo: 'Arquivar', detalhe: 'Sai das novas contratações; quem já contratou continua.', Icone: Archive, perigo: true, aoTocar: () => depoisDoMenu(aoArquivar) },
        ]} />
      ) : null}
    </>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  barra: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1) },
  contagem: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  celula: { gap: espaco(0.5) },
  selos: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(0.5) },
  tabular: { fontVariant: ['tabular-nums'] },
  inicio: { alignItems: 'flex-start' },
  porCima: { zIndex: 10 },
});
