import { X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { AgendaPessoal, Compromisso } from '../../api/agendaTipos';
import type { ResponsavelEquipe } from '../../api/equipeTipos';
import { useFecharComAviso } from '../../comunidade/useFecharComAviso';
import type { FaixaDaGrade } from '../../dominio/agendaArraste';
import type { RetanguloNaJanela } from '../../dominio/agendaCalendario';
import { faltaParaSalvar, type RascunhoDaCriacao, textoDasPerdas, type TipoDaCriacao, trocarTipoDaCriacao } from '../../dominio/agendaCriacao';
import { formularioDeEventoNovo, LIMITES_DO_EVENTO } from '../../dominio/agendaEvento';
import { formularioNovo, horaDosMinutos, minutosDaHora } from '../../dominio/agendaPresencial';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Escolha } from '../../ui/Escolha';
import { IconeBotao } from '../../ui/IconeBotao';
import { RodapeDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { CartaoAncorado } from './BalaoDoItem';
import { Participantes, TipoDoCompromisso } from './CamposDoCompromisso';
import { tituloDoDia } from './ListaDoCalendario';
import { CamposDoHorario } from './PecasDoFormulario';
import { useFormularioDoCompromisso } from './useFormularioDoCompromisso';
import { useFormularioDoEvento } from './useFormularioDoEvento';

interface Props {
  /** O horário clicado ou arrastado na grade. */
  faixa: FaixaDaGrade;
  ancora: RetanguloNaJanela;
  hoje: string;
  responsaveis: readonly ResponsavelEquipe[];
  agendas: readonly AgendaPessoal[] | null;
  carregados: readonly Compromisso[];
  aoFechar: () => void;
  /** O horário mudou no cartão: a marca da grade acompanha. */
  aoMudarFaixa: (faixa: FaixaDaGrade) => void;
  /** Abre a janela "Criar" com o que já foi preenchido. */
  aoMaisOpcoes: (rascunho: RascunhoDaCriacao) => void;
  aoSalvar: () => void;
}

const OPCOES: { valor: TipoDaCriacao; rotulo: string }[] = [{ valor: 'compromisso', rotulo: 'Compromisso' }, { valor: 'evento', rotulo: 'Evento pessoal' }];

/**
 * Criação rápida (22/12): o cartão ao lado do horário clicado ou arrastado na grade do PC, só com o tipo, o aluno (ou o título) e
 * a hora. O resto (responsável, local, repetição, notificações) nasce com o padrão do editor e se muda em "Mais opções", que
 * leva tudo. Os formulários e o envio são os mesmos do `EditorDaAgenda`.
 */
export function CriacaoRapida({ faixa, ancora, hoje, responsaveis, agendas, carregados, aoFechar, aoMudarFaixa, aoMaisOpcoes, aoSalvar }: Props) {
  const { usuario } = useSessao();
  const { cores } = useTema();
  const { data } = faixa;
  const [tipo, setTipo] = useState<TipoDaCriacao>('compromisso');
  const [iniciais] = useState(() => {
    // Com a equipe ainda carregando, vale quem está criando (a API confere).
    const eu = !responsaveis.length || responsaveis.some((r) => r.id === usuario?.id) ? usuario?.id ?? '' : '';
    const [hora, duracao] = [horaDosMinutos(faixa.inicio), String(faixa.fim - faixa.inicio)];
    return { compromisso: { ...formularioNovo(eu, data, hora), duracao }, evento: { ...formularioDeEventoNovo('', data, hora), duracao } };
  });
  const c = useFormularioDoCompromisso({ compromisso: null, inicial: () => iniciais.compromisso, ativo: tipo === 'compromisso', hoje, responsaveis, carregados });
  const ev = useFormularioDoEvento({ evento: null, inicial: () => iniciais.evento, agendas, ativo: tipo === 'evento', hoje });
  const [perdas, setPerdas] = useState<string | null>(null);
  const alterado = c.form.alunoIds.length > 0 || ev.form.titulo.trim() !== '';
  const { fechar, aviso } = useFecharComAviso(true, alterado, aoFechar);

  const doTipo = tipo === 'compromisso' ? c.form : ev.form;
  const inicio = minutosDaHora(doTipo.hora);
  const duracao = Number(doTipo.duracao);
  useEffect(() => {
    if (inicio !== null && duracao > 0) aoMudarFaixa({ data, inicio, fim: Math.min(24 * 60, inicio + duracao) });
  }, [data, inicio, duracao, aoMudarFaixa]);

  const trocar = (para: TipoDaCriacao) => {
    if (para === tipo) return;
    const r = trocarTipoDaCriacao(para, c.form, ev.form, c.comObservacao);
    if (para === 'evento') ev.substituir(r.evento); else c.substituir(r.compromisso);
    setPerdas(textoDasPerdas(para, r.perdas));
    setTipo(para);
  };
  const salvando = c.salvando || ev.salvando;
  const falta = tipo === 'evento' && agendas === null ? 'Carregando as suas agendas' : faltaParaSalvar(tipo, c.form, ev.form);
  const salvar = async () => {
    if (salvando || falta) return;
    let gravou: boolean;
    if (tipo === 'compromisso') {
      const pedido = c.conferirPedido();
      gravou = !!pedido && !!await c.enviar(pedido, 'ESTA');
    } else {
      const r = await ev.enviar({});
      gravou = r.ok;
      if (r.erro) ev.mostrarErro(r.erro);
    }
    if (gravou) { aoSalvar(); aoFechar(); }
  };
  const enviar = () => void salvar();
  const titulo = `Criar · ${tituloDoDia(data, hoje)}`;
  const horario = { data: doTipo.data, hora: doTipo.hora, duracao: doTipo.duracao, soAsHoras: true, nomeDaData: '', aoMudarData: () => undefined, aoEnviar: enviar } as const;

  return (
    <CartaoAncorado ancora={ancora} titulo={titulo} aoFechar={fechar} testID="criacao-rapida"
      topo={<View style={[estilos.topo, { borderBottomColor: cores.divisor }]}>
        <Texto variante="bloco" nivel={2} style={estilos.cresce}>{titulo}</Texto>
        <IconeBotao Icone={X} rotulo="Fechar" aoTocar={fechar} />
      </View>}
      rodape={<View style={[estilos.rodape, { borderTopColor: cores.divisor }]}>
        <RodapeDeAcoes empilhar={false} status={(tipo === 'compromisso' ? c.mensagem : ev.mensagem) ?? undefined}>
          <Botao rotulo="Mais opções" tipo="secundario" desabilitado={salvando} motivo="Salvando."
            aoTocar={() => aoMaisOpcoes({ tipo, compromisso: c.form, evento: ev.form, nomes: c.nomes, alterado })} />
          <Botao rotulo={tipo === 'compromisso' ? c.rotuloDoSalvar : 'Salvar'} aoTocar={enviar} carregando={salvando} desabilitado={salvando || !!falta}
            motivo={salvando ? 'Salvando.' : falta ?? undefined} />
        </RodapeDeAcoes>
      </View>}>
      <Escolha<TipoDaCriacao> descricao="O que criar" valor={tipo} opcoes={OPCOES} aoMudar={trocar} />
      {perdas ? <Texto variante="pequeno" accessibilityLiveRegion="polite">{perdas}</Texto> : null}
      {tipo === 'compromisso' ? <>
        <Participantes alunoIds={c.form.alunoIds} nomes={c.nomes} erro={c.erros.alunoIds} aoAdicionar={c.adicionarAluno} aoRemover={c.removerAluno} />
        <TipoDoCompromisso valor={c.form.tipo} aoMudar={(t) => c.mudar('tipo', t)} />
        <CamposDoHorario {...horario} tipo="compromisso" erros={{ hora: c.erros.hora, duracao: c.erros.duracao }} aoMudarHora={(h) => c.mudar('hora', h)} aoMudarDuracao={(d) => c.mudar('duracao', d)} />
        {c.avisos}
      </> : <>
        <Campo rotulo="Título" valor={ev.form.titulo} aoMudar={(t) => ev.mudar('titulo', t)} erro={ev.erros.titulo} maxLength={LIMITES_DO_EVENTO.titulo}
          placeholder="Adicionar título" onSubmitEditing={enviar} autoFocus />
        <CamposDoHorario {...horario} tipo="evento" erros={{ hora: ev.erros.hora, duracao: ev.erros.duracao }} aoMudarHora={(h) => ev.mudar('hora', h)} aoMudarDuracao={(d) => ev.mudar('duracao', d)} />
        {ev.avisoDeCruzamento ? <Texto variante="suave" accessibilityLiveRegion="polite">{ev.avisoDeCruzamento}</Texto> : null}
      </>}
      {aviso}
    </CartaoAncorado>
  );
}

const estilos = StyleSheet.create({
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingLeft: espaco(2), paddingRight: espaco(1), paddingVertical: espaco(0.5), borderBottomWidth: 1 },
  cresce: { flex: 1, minWidth: 0 },
  rodape: { paddingHorizontal: espaco(2), paddingVertical: espaco(1.5), borderTopWidth: 1 },
});
