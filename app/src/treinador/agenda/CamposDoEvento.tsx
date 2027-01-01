import { AlignLeft, Bell, Clock, MapPin, Repeat } from 'lucide-react-native';
import { View } from 'react-native';

import type { AgendaPessoal } from '../../api/agendaTipos';
import {
  COR_DA_AGENDA_PADRAO, type ErrosDaRepeticaoDoEvento, type ErrosDoEvento, type FormularioDaRepeticaoDoEvento, type FormularioDoEvento, LIMITES_DO_EVENTO,
  NOME_DA_AGENDA_PADRAO, PRIVACIDADE_DO_EVENTO,
} from '../../dominio/agendaEvento';
import { horarioAoSairDoDiaInteiro } from '../../dominio/agendaHorario';
import { resumoDasNotificacoes, resumoDoHorario } from '../../dominio/agendaLinhas';
import { previaDasOcorrencias, textoDaPrevia } from '../../dominio/agendaRepeticao';
import type { LinhaDeLembrete } from '../../dominio/antecedenciaDoLembrete';
import { dataDaTela } from '../../dominio/formatos';
import { AVISO_NO_EVENTO } from '../../dominio/googleAgenda';
import { Campo } from '../../ui/Campo';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { EscolhaDaAgenda } from './EscolhaDaAgenda';
import { MarcadorDaAgenda } from './itemDaAgenda';
import type { DaJanela, LinhaDoFormulario, PartesDoFormulario } from './LinhasDoFormulario';
import { ListaDeNotificacoes } from './ListaDeNotificacoes';
import { CampoDeNotas, CamposDoHorario, DetalhesDaRepeticao, erroDoHorario, MotivoDaTrava, SeletorDaRepeticao, textoDaRepeticaoDoFormulario } from './PecasDoFormulario';

/** Quantas datas a prévia da repetição do evento mostra sem fim ("Próximas: …"). */
const DATAS_DA_PREVIA_SEM_FIM = 3;

interface Props {
  form: FormularioDoEvento;
  erros: ErrosDoEvento;
  errosDaRepeticao: ErrosDaRepeticaoDoEvento;
  errosDosLembretes: Readonly<Record<string, string>>;
  mudar: <K extends keyof FormularioDoEvento>(campo: K, valor: FormularioDoEvento[K]) => void;
  mudarRepeticao: (r: FormularioDaRepeticaoDoEvento) => void;
  mudarLembretes: (lembretes: LinhaDeLembrete[]) => void;
  /** As agendas pessoais: vazia = a "Pessoal" é criada ao salvar; `null` = carregando ou com erro. */
  agendas: readonly AgendaPessoal[] | null;
  erroDasAgendas?: unknown;
  recarregarAgendas: () => void;
  hoje: string;
  /** Aviso de outro evento no mesmo horário: só informa, nunca impede salvar. */
  aviso: string | null;
  /** O que deste evento vai para o Google da pessoa (o aviso fica embaixo do campo). */
  noGoogle: { titulo: boolean; local: boolean };
}

/**
 * As partes do evento pessoal na janela "Criar" (29/12): o título grande no topo, o horário com dia inteiro e repetição, e as
 * linhas (local, descrição com o aviso de privacidade, notificações e a agenda com a cor). Numa série, o escopo trava o que a API não
 * deixa mudar, com o motivo; a repetição só aparece no evento novo e na série fora de "Só este".
 */
export function partesDoEvento(p: Props, j: DaJanela): PartesDoFormulario {
  const { form, erros, mudar } = p;
  const largo = j.arranjo === 'largo';
  const r = form.repeticao;
  const dataIso = dataDaTela(form.data) || null;
  const previa = dataIso ? textoDaPrevia(previaDasOcorrencias(dataIso, { ...r, ate: dataDaTela(r.ate) || '' }, r.fim === 'NUNCA' ? DATAS_DA_PREVIA_SEM_FIM : LIMITES_DO_EVENTO.vezesMaximo),
    r, p.hoje) : null;
  const mudarDiaInteiro = (v: boolean) => {
    mudar('diaInteiro', v);
    if (!v) {
      const h = horarioAoSairDoDiaInteiro(form.hora, form.duracao);
      mudar('hora', h.hora);
      mudar('duracao', h.duracao);
    }
  };
  const { personalizando } = j.digitacao;
  const mudaRepeticao = j.comRepeticao && !j.travas.repeticao;
  const horario = <>
    <CamposDoHorario tipo="evento" arranjo={j.arranjo} data={form.data} hora={form.hora} duracao={form.duracao} nomeDaData="Data do evento"
      erros={{ data: erros.data, hora: erros.hora, duracao: erros.duracao }} aoMudarData={(t) => mudar('data', t)}
      aoMudarHora={(h) => mudar('hora', h)} aoMudarDuracao={(d) => mudar('duracao', d)} dataTravada={j.travas.data}
      diaInteiro={{ valor: form.diaInteiro, aoMudar: mudarDiaInteiro }} aoEnviar={j.aoEnviar}
      fimDigitado={j.digitacao.fim} aoMudarFimDigitado={(fim) => j.aoDigitar({ fim })}
      repeticao={mudaRepeticao ? <SeletorDaRepeticao repeticao={r} data={form.data} aoMudar={p.mudarRepeticao} personalizando={personalizando} aoPersonalizar={(v) => j.aoDigitar({ personalizando: v })} /> : null} />
    {j.comRepeticao ? <MotivoDaTrava texto={j.travas.repeticao} /> : null}
  </>;
  const detalhes = mudaRepeticao && (r.tipo !== 'NENHUMA' || p.errosDaRepeticao.tipo) ? <DetalhesDaRepeticao tipoDoItem="evento" repeticao={r} data={form.data} hoje={p.hoje} erros={p.errosDaRepeticao} previa={previa}
    aoMudar={p.mudarRepeticao} personalizando={personalizando} /> : null;

  const agenda = p.agendas?.find((a) => a.id === form.agendaId);
  const local: LinhaDoFormulario = { chave: 'local', Icone: MapPin, nome: 'Local', valor: form.local.trim() || null, vazio: 'Adicionar local', erro: erros.local,
    campos: <Campo rotulo="Local (opcional)" rotuloOculto valor={form.local} aoMudar={(t) => mudar('local', t)} erro={erros.local}
      maxLength={LIMITES_DO_EVENTO.local} placeholder="Adicionar local" ajuda={p.noGoogle.local ? AVISO_NO_EVENTO : undefined} onSubmitEditing={j.aoEnviar} /> };
  const notas: LinhaDoFormulario = { chave: 'notas', Icone: AlignLeft, nome: 'Descrição', valor: form.descricao.trim() || null, vazio: 'Adicionar descrição', erro: erros.descricao,
    campos: <CampoDeNotas rotulo="Descrição (opcional)" rotuloOculto placeholder="Descrição" valor={form.descricao} aoMudar={(t) => mudar('descricao', t)}
      erro={erros.descricao} maxLength={LIMITES_DO_EVENTO.descricao} nota={PRIVACIDADE_DO_EVENTO} /> };
  const notificacoes: LinhaDoFormulario = { chave: 'notificacoes', Icone: Bell, nome: 'Notificações', valor: resumoDasNotificacoes(form.lembretes), detalhe: 'Só para você', vazio: 'Adicionar notificação',
    erro: erros.lembretes ?? Object.values(p.errosDosLembretes)[0],
    campos: <ListaDeNotificacoes lembretes={form.lembretes} erros={p.errosDosLembretes} erroDaLista={erros.lembretes} aoMudar={p.mudarLembretes}
      ajuda="No app do celular, antes do início, só para você." textoVazio="Sem notificação: você não recebe lembrete deste evento." travada={j.travas.notificacoes} /> };
  const pessoa: LinhaDoFormulario = { chave: 'pessoa', marca: <MarcadorDaAgenda cor={agenda?.cor ?? COR_DA_AGENDA_PADRAO} />, nome: 'Agenda',
    valor: p.agendas === null ? null : p.agendas.length ? agenda?.nome ?? null : NOME_DA_AGENDA_PADRAO, detalhe: p.agendas?.length === 0 ? 'Criada ao salvar' : 'Só você vê',
    vazio: p.agendas === null && !p.erroDasAgendas ? 'Carregando as suas agendas' : 'Escolher a agenda',
    erro: erros.agendaId ?? (p.agendas === null && p.erroDasAgendas ? 'Não deu para carregar as suas agendas.' : null),
    campos: p.agendas === null ? (p.erroDasAgendas
      ? <MensagemErro texto={`Não deu para carregar as suas agendas. ${textoDoErro(p.erroDasAgendas)}`} erro={p.erroDasAgendas} tentarDeNovo={p.recarregarAgendas} />
      : <Texto variante="suave">Carregando as suas agendas</Texto>) : <>
      <EscolhaDaAgenda agendas={p.agendas} valor={form.agendaId} aoMudar={(id) => mudar('agendaId', id)} erro={erros.agendaId} travada={j.travas.agenda} />
      <MotivoDaTrava texto={j.travas.agenda} />
    </> };

  return {
    topo: <View testID="primeiro-bloco" {...({ dataSet: { primeiroCampo: 'sim' } } as object)}>
      <Campo rotulo="Título" rotuloOculto grande sublinhado valor={form.titulo} aoMudar={(t) => mudar('titulo', t)} erro={erros.titulo}
        maxLength={LIMITES_DO_EVENTO.titulo} placeholder="Adicionar título" ajuda={p.noGoogle.titulo ? AVISO_NO_EVENTO : undefined} onSubmitEditing={j.aoEnviar} />
    </View>,
    tipo: null, horario,
    avisos: p.aviso ? <View accessibilityLiveRegion="polite" aria-live="polite"><Texto variante="suave">{p.aviso}</Texto></View> : null,
    linhas: largo ? [
      ...(detalhes ? [{ chave: 'horario' as const, Icone: Repeat, nome: 'Repetição', valor: null, vazio: '', campos: detalhes }] : []),
      local, notificacoes, pessoa, notas,
    ] : [
      { chave: 'horario', Icone: Clock, nome: 'Horário', valor: resumoDoHorario(form, p.hoje, j.arranjo === 'celular'), detalhe: j.comRepeticao ? textoDaRepeticaoDoFormulario(r, form.data, p.hoje) : null, vazio: '',
        erro: erroDoHorario('evento', form, j.digitacao.fim, [erros.data, erros.hora, erros.duracao, ...Object.values(p.errosDaRepeticao)]), campos: <>{horario}{detalhes}</> },
      local, notas, notificacoes, pessoa,
    ],
  };
}
