import { Check, Lock, Pencil, Plus, TriangleAlert } from 'lucide-react-native';
import { type ReactNode, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { AgendaPessoal, CorDaAgenda } from '../../api/agendaTipos';
import { alterarAgendaPessoal, apagarAgendaPessoal, contarEventosDaAgenda, criarAgendaPessoal } from '../../api/rotas';
import type { AgendaDoPainel } from '../../dominio/agendaCalendario';
import {
  avisoDeNomeRepetido, contadorDoNomeDaAgenda, corInicialDaAgenda, CORES_PRONTAS_DA_AGENDA, type ErrosDaAgenda, LIMITES_DA_AGENDA, nomeDaCorDaAgenda, pedidoDaAgenda,
  podeCriarAgenda, textoDeApagarAgenda,
  textoDoErroDoCalendario,
} from '../../dominio/agendaEvento';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, contraste, corDaAgenda, espaco, RAIO, textoSobre } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { IconeBotao } from '../../ui/IconeBotao';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { SeletorDeCor } from '../../ui/SeletorDeCor';
import { sobre } from '../../ui/sobre';
import { Interruptor } from '../../ui/Campos';
import { Texto } from '../../ui/Texto';
import { ErroDoCampo } from './CamposDoCompromisso';
import { EventoDeExemplo, useCorDaAgenda } from './itemDaAgenda';

interface Props {
  agendas: readonly AgendaDoPainel[];
  /** As pessoais como vieram da API (nome e limite para a validação); `null` = a leitura falhou ou não terminou. */
  pessoais: readonly AgendaPessoal[] | null;
  carregando: boolean;
  podeAlterar: boolean;
  aoAlternar: (chave: string) => void;
  /** Depois de criar, renomear, recolorir ou apagar: a tela relê as agendas e os eventos. */
  aoMudar: () => void;
}

const REGRAS_DA_AGENDA = [{ icone: Lock, texto: 'Só você vê esta agenda e os eventos dela.' }];

type Edicao = { tipo: 'nova' } | { tipo: 'editar'; agenda: AgendaPessoal };

/**
 * "Minhas agendas" (seção leve da lateral): as fixas (compromissos com alunos, atualizações e retornos de interessados) e as pessoais, cada uma com a
 * caixa de mostrar ou esconder na cor dela (a escolha fica no aparelho, `agendasOcultas`). Com `AGENDA_ALTERAR`, o "+" da
 * faixa ("Nova agenda") e o lápis de cada pessoal abrem a folha de nome e cor, onde também se apaga (com a contagem de
 * eventos na confirmação). No limite de agendas o "+" fica desabilitado e o motivo aparece embaixo da lista.
 */
export function PainelDeAgendas({ agendas, pessoais, carregando, podeAlterar, aoAlternar, aoMudar }: Props) {
  const [edicao, setEdicao] = useState<Edicao | null>(null);
  const quantas = pessoais?.length ?? 0;
  const podeCriar = podeCriarAgenda(quantas);
  const comNova = podeAlterar && !!pessoais;
  const motivo = `Você já tem ${LIMITES_DA_AGENDA.agendas} agendas. Apague uma para criar outra.`;
  return (
    <SecaoDaLateral titulo="Minhas agendas"
      acoes={comNova ? <IconeBotao Icone={Plus} rotulo={podeCriar ? 'Nova agenda' : `Nova agenda. ${motivo}`} aoTocar={() => setEdicao({ tipo: 'nova' })} desabilitado={!podeCriar} /> : undefined}>
      <View style={estilos.lista} role="group" aria-label="Agendas visíveis">
        {agendas.map((a) => <LinhaDaAgenda key={a.chave} agenda={a} aoAlternar={() => aoAlternar(a.chave)}
          aoEditar={podeAlterar && !a.fixa ? () => {
            const pessoal = pessoais?.find((p) => p.id === a.chave);
            if (pessoal) setEdicao({ tipo: 'editar', agenda: pessoal });
          } : undefined} />)}
        {carregando ? <Texto variante="suave">Carregando as agendas…</Texto> : null}
      </View>
      {comNova && !podeCriar ? (
        <Texto variante="pequeno">{motivo}</Texto>
      ) : null}
      <FolhaDaAgenda key={edicao?.tipo === 'editar' ? edicao.agenda.id : edicao?.tipo ?? 'fechada'} edicao={edicao} agendas={agendas} pessoais={pessoais ?? []}
        aoFechar={() => setEdicao(null)} aoMudar={() => { setEdicao(null); aoMudar(); }} />
    </SecaoDaLateral>
  );
}

/**
 * Seção da lateral da agenda (como no Google Agenda): título pequeno em tom secundário (h2) com as ações à direita, sem
 * cartão em volta, para a grade ficar com o destaque. `divisoria` põe o filete `divisor` em cima (da segunda seção em diante).
 */
export function SecaoDaLateral({ titulo, acoes, divisoria, children }: { titulo: string; acoes?: ReactNode; divisoria?: boolean; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={divisoria ? [estilos.divisoria, { borderTopColor: cores.divisor }] : undefined}>
      <View style={estilos.topoDaSecao}>
        <Texto variante="rotulo" nivel={2} style={estilos.tituloDaSecao}>{titulo}</Texto>
        {acoes}
      </View>
      {children}
    </View>
  );
}

function LinhaDaAgenda({ agenda: a, aoAlternar, aoEditar }: { agenda: AgendaDoPainel; aoAlternar: () => void; aoEditar?: () => void }) {
  const { cores } = useTema();
  const corDe = useCorDaAgenda();
  const cor = corDe(a.cor);
  return (
    <View style={estilos.linha}>
      <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: a.visivel }} aria-checked={a.visivel}
        accessibilityLabel={`${a.nome}, cor ${nomeDaCorDaAgenda(a.cor)}. Mostrar na agenda`} onPress={aoAlternar}
        style={(e) => [estilos.caixaELinha, sobre(e) && { backgroundColor: cores.sobre }]}>
        <View style={[estilos.caixa, { borderColor: cor, backgroundColor: a.visivel ? cor : 'transparent' }]}>
          {a.visivel ? <Check size={14} color={textoSobre(cor)} strokeWidth={3} /> : null}
        </View>
        {/* Uma linha com reticências (F20); o nome inteiro está no nome acessível da caixa e na folha do lápis. */}
        <Texto numberOfLines={1} style={estilos.nome}>{a.nome}</Texto>
      </Pressable>
      {aoEditar ? <IconeBotao Icone={Pencil} rotulo={`Editar a agenda ${a.nome}`} aoTocar={aoEditar} /> : null}
    </View>
  );
}

/**
 * Agenda da equipe (só com `EQUIPE_LER`): "Cor por responsável" pinta cada compromisso com a cor da pessoa e lista a equipe
 * como legenda, cada uma com a caixa de mostrar ou esconder. A escolha fica no aparelho.
 */
export function AgendaDaEquipe({ pessoas, porCor, aoLigar, aoAlternar }: {
  pessoas: readonly AgendaDoPainel[]; porCor: boolean; aoLigar: (v: boolean) => void; aoAlternar: (chave: string) => void;
}) {
  return (
    <SecaoDaLateral titulo="Agenda da equipe" divisoria>
      <Interruptor rotulo="Cor por responsável" valor={porCor} aoMudar={aoLigar} />
      {porCor ? <View style={estilos.lista} role="group" aria-label="Responsáveis visíveis">
        {pessoas.map((p) => <LinhaDaAgenda key={p.chave} agenda={p} aoAlternar={() => aoAlternar(p.chave)} />)}
      </View> : null}
    </SecaoDaLateral>
  );
}

/**
 * Folha de criar ou editar a agenda: nome (até 40), a cor no seletor compartilhado (`ui/SeletorDeCor`: as 8 prontas ou uma
 * personalizada) e um evento de exemplo com o nome e a cor; editar também apaga. Nome repetido só avisa.
 */
function FolhaDaAgenda({ edicao, agendas, pessoais, aoFechar, aoMudar }: {
  edicao: Edicao | null;
  /** Todas as do painel, com as fixas: a cor inicial de uma nova é a que nenhuma delas usa. */
  agendas: readonly AgendaDoPainel[]; pessoais: readonly AgendaPessoal[]; aoFechar: () => void; aoMudar: () => void;
}) {
  const { cores, variante } = useTema();
  const editando = edicao?.tipo === 'editar' ? edicao.agenda : null;
  const [nome, setNome] = useState(editando?.nome ?? '');
  const [cor, setCor] = useState<CorDaAgenda>(editando?.cor ?? corInicialDaAgenda(agendas));
  // A cor em edição no seletor da "Personalizada": o evento de exemplo acompanha; `null` com ele fechado.
  const [corEmPrevia, setCorEmPrevia] = useState<CorDaAgenda | null>(null);
  const [erros, setErros] = useState<ErrosDaAgenda>({});
  const [erro, setErro] = useState<unknown>(null);
  const [salvando, setSalvando] = useState(false);
  const [apagar, setApagar] = useState<{ eventos: number } | null>(null);
  const [contando, setContando] = useState(false);

  const salvar = async () => {
    const r = pedidoDaAgenda(nome, cor, pessoais, editando ? { id: editando.id, versao: editando.versao } : undefined);
    setErros(r.erros);
    setErro(null);
    if (!r.pedido) return;
    setSalvando(true);
    try {
      if (editando) await alterarAgendaPessoal(editando.id, r.pedido);
      else await criarAgendaPessoal(r.pedido);
      aoMudar();
    } catch (e) {
      setErro(e);
    } finally {
      setSalvando(false);
    }
  };
  const pedirApagar = async () => {
    if (!editando) return;
    setContando(true);
    setErro(null);
    try {
      setApagar({ eventos: (await contarEventosDaAgenda(editando.id)).eventos });
    } catch (e) {
      setErro(e);
    } finally {
      setContando(false);
    }
  };
  const confirmarApagar = async () => {
    if (!editando) return;
    setSalvando(true);
    try {
      await apagarAgendaPessoal(editando.id, editando.versao);
      setApagar(null);
      aoMudar();
    } catch (e) {
      setApagar(null);
      setErro(e);
    } finally {
      setSalvando(false);
    }
  };

  const aviso = avisoDeNomeRepetido(nome, pessoais, editando?.id);
  const semNome = !nome.trim();
  const mensagem = erro ? textoDoErroDoCalendario(erro, 'agenda') ?? textoDoErro(erro) : erros.geral ?? null;
  return (
    <Folha visivel={edicao !== null} titulo={editando ? 'Editar agenda' : 'Nova agenda'} aoFechar={aoFechar}
      statusDoRodape={mensagem ? <MensagemErro texto={mensagem} erro={erro ?? undefined} />
        : semNome ? <Texto variante="suave">Dê um nome à agenda.</Texto> : undefined}
      rodape={<>
        {editando ? <Botao rotulo="Apagar agenda" tipo="perigoTexto" aoTocar={() => void pedirApagar()} carregando={contando}
          desabilitado={salvando || contando} motivo="Aguarde." /> : null}
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
        <Botao rotulo={editando ? 'Salvar agenda' : 'Criar agenda'} aoTocar={() => void salvar()} carregando={salvando && !apagar}
          // Sem nome, o motivo está escrito na mesma linha (`statusDoRodape`).
          desabilitado={salvando || semNome} motivo={salvando ? 'Salvando.' : undefined} />
      </>}>
      <View style={estilos.campos}>
        <Campo rotulo="Nome da agenda" valor={nome} aoMudar={(t) => { setNome(t); setErros((e) => ({ ...e, nome: undefined })); setErro(null); }}
          erro={erros.nome} maxLength={LIMITES_DA_AGENDA.nome} ajuda={aviso ? undefined : 'Ex.: Pessoal, Estudos.'} sufixo={contadorDoNomeDaAgenda(nome)} />
        {/* Sempre na árvore: a região viva anuncia o aviso quando ele aparece. */}
        <View aria-live="polite" accessibilityLiveRegion="polite" style={aviso ? estilos.aviso : estilos.semAviso}>
          {aviso ? <TriangleAlert size={16} color={cores.atencao} strokeWidth={2.25} aria-hidden /> : null}
          {aviso ? <Texto variante="pequeno" cor={cores.atencao} style={estilos.nome}>{aviso}</Texto> : null}
        </View>
        <View style={estilos.grupo}>
          <Texto variante="rotulo" cor={cores.texto}>Cor</Texto>
          <SeletorDeCor rotulo="Cor da agenda" prontas={CORES_PRONTAS_DA_AGENDA} valor={cor} hex={corDaAgenda(cor, variante)} alvo={ALVO_TOQUE}
            pintar={(c) => {
              const fundo = corDaAgenda(c, variante);
              return { fundo, texto: textoSobre(fundo), borda: contraste(fundo, cores.superficie) < 3 ? cores.bordaCampo : null };
            }}
            aoEscolher={(c) => { setCor(c); setErros((e) => ({ ...e, cor: undefined })); }} aoPrever={setCorEmPrevia}
            previa={(hex) => <EventoDeExemplo cor={hex} nome={nome} />} />
          {erros.cor ? <ErroDoCampo texto={erros.cor} /> : null}
          <EventoDeExemplo cor={corEmPrevia ?? cor} nome={nome} />
        </View>
        <ListaComIcones compacta itens={REGRAS_DA_AGENDA} />
      </View>
      {apagar ? <PainelConfirmacao visivel titulo="Apagar a agenda?" mensagem={textoDeApagarAgenda(apagar.eventos)} perigo
        rotuloConfirmar="Apagar agenda" rotuloCancelar="Voltar" carregando={salvando} aoConfirmar={() => void confirmarApagar()} aoCancelar={() => setApagar(null)} /> : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  divisoria: { borderTopWidth: 1, paddingTop: espaco(2) },
  topoDaSecao: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: espaco(1), minHeight: ALVO_TOQUE },
  tituloDaSecao: { flexShrink: 1 },
  // Título e linhas encostados: cada um já tem 44 de alvo, e as agendas cabem em 720 px de altura (F20).
  lista: { marginHorizontal: -espaco(1) },
  linha: { flexDirection: 'row', alignItems: 'center' },
  caixaELinha: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), borderRadius: RAIO },
  caixa: { width: 20, height: 20, borderRadius: 4, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  nome: { flexShrink: 1 },
  campos: { gap: espaco(2) },
  grupo: { gap: espaco(1) },
  aviso: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), marginTop: -espaco(1) },
  // Vazio, não abre um vão a mais entre o nome e a cor.
  semAviso: { marginTop: -espaco(2) },
});
