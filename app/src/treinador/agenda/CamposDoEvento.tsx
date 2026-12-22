import { StyleSheet, View } from 'react-native';

import type { AgendaPessoal } from '../../api/agendaTipos';
import {
  type ErrosDaRepeticaoDoEvento, type ErrosDoEvento, type FormularioDaRepeticaoDoEvento, type FormularioDoEvento, LIMITES_DO_EVENTO,
  PRIVACIDADE_DO_EVENTO,
} from '../../dominio/agendaEvento';
import { horarioAoSairDoDiaInteiro } from '../../dominio/agendaHorario';
import { previaDasOcorrencias, textoDaPrevia, type TravasDoEscopo } from '../../dominio/agendaRepeticao';
import type { LinhaDeLembrete } from '../../dominio/antecedenciaDoLembrete';
import { dataDaTela } from '../../dominio/formatos';
import { espaco } from '../../tema/tokens';
import { Campo } from '../../ui/Campo';
import { Grade } from '../../ui/Grade';
import { Texto } from '../../ui/Texto';
import { EscolhaDaAgenda } from './EscolhaDaAgenda';
import { ListaDeNotificacoes } from './ListaDeNotificacoes';
import { CampoDeNotas, CamposDoHorario, MotivoDaTrava, RepeticaoDoFormulario, TituloDaParte } from './PecasDoFormulario';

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
  /** As agendas pessoais; vazia = a "Pessoal" é criada ao salvar o primeiro evento. */
  agendas: readonly AgendaPessoal[];
  /** Repetição à vista (evento novo, ou série fora de "Só este"; avulso em edição não ganha, a API só aceita `ESTA` nele). */
  comRepeticao: boolean;
  hoje: string;
  /** Aviso de outro evento no mesmo horário: só informa, nunca impede salvar. */
  aviso?: string | null;
  travas: TravasDoEscopo;
  aoEnviar: () => void;
}

/**
 * Campos do evento pessoal no editor unificado (30/11): o título grande no topo; "Quando" (data, dia inteiro, início e fim
 * digitáveis com atalhos, repetição) à esquerda; "Detalhes" (agenda com a cor, local, descrição, notificações e o aviso fixo
 * de privacidade) à direita, uma coluna só abaixo de 760 px. Numa série, o escopo trava o que a API não deixa mudar.
 */
export function CamposDoEvento(p: Props) {
  const { form, erros, mudar } = p;
  const r = form.repeticao;
  const dataIso = dataDaTela(form.data) || null;
  const ateIso = dataDaTela(r.ate) || '';
  const previa = dataIso ? textoDaPrevia(previaDasOcorrencias(dataIso, { ...r, ate: ateIso }, r.fim === 'NUNCA' ? DATAS_DA_PREVIA_SEM_FIM : LIMITES_DO_EVENTO.vezesMaximo),
    r, p.hoje) : null;
  const mudarDiaInteiro = (v: boolean) => {
    mudar('diaInteiro', v);
    if (!v) {
      const h = horarioAoSairDoDiaInteiro(form.hora, form.duracao);
      mudar('hora', h.hora);
      mudar('duracao', h.duracao);
    }
  };
  return (
    <View style={estilos.coluna}>
      <View testID="primeiro-bloco"><Campo rotulo="Título" grande valor={form.titulo} aoMudar={(t) => mudar('titulo', t)} erro={erros.titulo}
        maxLength={LIMITES_DO_EVENTO.titulo} placeholder="Adicionar título" onSubmitEditing={p.aoEnviar} /></View>
      <Grade gap={espaco(3)} alinhar="inicio">
        <View style={estilos.parte}>
          <TituloDaParte texto="Quando" />
          <CamposDoHorario tipo="evento" data={form.data} hora={form.hora} duracao={form.duracao} nomeDaData="Data do evento"
            erros={{ data: erros.data, hora: erros.hora, duracao: erros.duracao }} aoMudarData={(t) => mudar('data', t)}
            aoMudarHora={(h) => mudar('hora', h)} aoMudarDuracao={(d) => mudar('duracao', d)} dataTravada={p.travas.data}
            diaInteiro={{ valor: form.diaInteiro, aoMudar: mudarDiaInteiro }} aoEnviar={p.aoEnviar} />
          {p.aviso ? <View accessibilityLiveRegion="polite" aria-live="polite"><Texto variante="suave">{p.aviso}</Texto></View> : null}
          {p.comRepeticao && !p.travas.repeticao ? <RepeticaoDoFormulario tipoDoItem="evento" repeticao={r} data={form.data} hoje={p.hoje}
            erros={p.errosDaRepeticao} previa={previa} aoMudar={p.mudarRepeticao} /> : null}
          {p.comRepeticao ? <MotivoDaTrava texto={p.travas.repeticao} /> : null}
        </View>
        <View style={estilos.parte}>
          <TituloDaParte texto="Detalhes" />
          <View style={estilos.grupo}>
            <EscolhaDaAgenda agendas={p.agendas} valor={form.agendaId} aoMudar={(id) => mudar('agendaId', id)} erro={erros.agendaId}
              travada={p.travas.agenda} />
            <MotivoDaTrava texto={p.travas.agenda} />
          </View>
          <Campo rotulo="Local (opcional)" valor={form.local} aoMudar={(t) => mudar('local', t)} erro={erros.local}
            maxLength={LIMITES_DO_EVENTO.local} onSubmitEditing={p.aoEnviar} />
          <CampoDeNotas rotulo="Descrição (opcional)" valor={form.descricao} aoMudar={(t) => mudar('descricao', t)}
            erro={erros.descricao} maxLength={LIMITES_DO_EVENTO.descricao} nota={PRIVACIDADE_DO_EVENTO} />
          <ListaDeNotificacoes lembretes={form.lembretes} erros={p.errosDosLembretes} erroDaLista={erros.lembretes} aoMudar={p.mudarLembretes}
            ajuda="No app do celular, antes do início, só para você." textoVazio="Sem notificação: você não recebe lembrete deste evento."
            travada={p.travas.notificacoes} />
        </View>
      </Grade>
    </View>
  );
}

const estilos = StyleSheet.create({
  coluna: { gap: espaco(2) },
  parte: { gap: espaco(2) },
  grupo: { gap: espaco(1) },
});
