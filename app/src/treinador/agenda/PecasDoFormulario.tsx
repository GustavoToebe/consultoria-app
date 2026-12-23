import { Check } from 'lucide-react-native';
import { type ComponentProps, useId, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DiaDaSemana, TipoDeRepeticaoDeEvento } from '../../api/agendaTipos';
import type { TipoDaCriacao } from '../../dominio/agendaCriacao';
import { textoDaDuracaoDoHorario } from '../../dominio/agendaCriacao';
import { type ErrosDaRepeticaoDoEvento, type FormularioDaRepeticaoDoEvento, trocarTipoDaRepeticaoDoEvento } from '../../dominio/agendaEvento';
import { ATALHOS_DE_DURACAO, duracaoDoFim, erroDoHorarioGuardado, opcoesDoFimDoTipo } from '../../dominio/agendaHorario';
import {
  AJUDA_DIAS_UTEIS, alternarDiaDaRepeticao, fimDaHora, horaValida, OPCOES_DE_DIA_DA_SEMANA, opcoesDoInicio, PERSONALIZAR_REPETICAO,
} from '../../dominio/agendaPresencial';
import {
  OPCOES_DA_REPETICAO, OPCOES_DO_PERSONALIZAR, type OpcaoDaRepeticao, opcaoDaRepeticao, opcoesDeTermino, resumoDaRepeticao, VEZES_MINIMAS,
  vezesMaximas,
} from '../../dominio/agendaRepeticao';
import { dataDaTela } from '../../dominio/formatos';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO } from '../../tema/tokens';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoData, Interruptor } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { coresDaSelecao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { ESTILOS_TEXTO } from '../../ui/tipografia';
import { CampoDeHora } from './CampoDeHora';
import { TABULAR } from './NumeroDoDia';

/** Título de uma parte do editor ("Quem", "Quando", "Detalhes"): `secao`, h3, na cor do texto. */
export function TituloDaParte({ texto }: { texto: string }) {
  const { cores } = useTema();
  return <Texto variante="secao" nivel={3} cor={cores.texto}>{texto}</Texto>;
}

/** Erro de um campo que não é `Campo` (alunos, responsável, repetição): ícone e texto, como o `MensagemDeErro` dos campos. */
export function ErroDoCampo({ texto }: { texto: string }) {
  return <MensagemDeErro erro={texto} />;
}

/** O porquê de um campo travado (data fora de "Só este", agenda fora de "Todos"), logo abaixo dele. */
export function MotivoDaTrava({ texto }: { texto: string | null }) {
  return texto ? <Texto variante="pequeno">{texto}</Texto> : null;
}

/**
 * Observação do compromisso e descrição do evento: o mesmo campo, com a nota de quem vê sempre na altura de duas linhas. É o
 * que deixa a janela "Criar" com a mesma altura nos dois tipos (21/12).
 */
export function CampoDeNotas({ nota, ...campo }: { nota: string } & ComponentProps<typeof Campo>) {
  const { fatorTexto } = useTema();
  const id = useId();
  return (
    <View style={{ gap: espaco(0.5) }}>
      <Campo linhas={3} {...campo} ajudaForaDoCampo={{ id, texto: nota }} />
      <Texto variante="pequeno" nativeID={id} style={{ minHeight: escalar((ESTILOS_TEXTO.pequeno.lineHeight ?? 18) * 2, fatorTexto) }}>{nota}</Texto>
    </View>
  );
}

interface PropsDoHorario {
  tipo: TipoDaCriacao;
  /** DD/MM/AAAA. */
  data: string;
  /** HH:MM (ou o que está sendo digitado). */
  hora: string;
  /** Minutos, como texto (o que o formulário e a API guardam); o fim é derivado dele. */
  duracao: string;
  erros: { data?: string; hora?: string; duracao?: string };
  aoMudarData: (data: string) => void;
  /** Mudar o início mantém a duração: o fim acompanha. */
  aoMudarHora: (hora: string) => void;
  aoMudarDuracao: (duracao: string) => void;
  /** O nome da data na mensagem da faixa ("Data do compromisso"). */
  nomeDaData: string;
  /** Motivo de a data estar travada (escopo da série). */
  dataTravada?: string | null;
  /** O "Dia inteiro" do evento (sem ele, não aparece). */
  diaInteiro?: { valor: boolean; aoMudar: (v: boolean) => void };
  aoEnviar?: () => void;
  /** Criação rápida: só o início e o fim (o dia já foi escolhido na grade). */
  soAsHoras?: boolean;
}

/**
 * Data, início e fim digitáveis (HH:MM, com a lista de 15 em 15 min como apoio), a duração escrita ao lado e os atalhos
 * (30 min, 45 min, 1 h, 1h30). O formulário guarda `hora` + `duracao`: o fim digitado vira duração por `duracaoDoFim`
 * (`dominio/agendaHorario`). Enquanto o fim digitado não vale, a duração fica vazia (salvar nunca grava o fim antigo) e o
 * erro aparece no próprio campo quando o texto está completo ou ao sair dele. No compromisso o fim não passa da meia-noite
 * ("O compromisso precisa terminar no mesmo dia", também no gravado assim: o erro aparece ao abrir, antes de salvar).
 */
export function CamposDoHorario(p: PropsDoHorario) {
  const { fatorTexto } = useTema();
  const [fimDigitado, setFimDigitado] = useState<string | null>(null);
  const [saiuDoFim, setSaiuDoFim] = useState(false);
  const [saiuDoInicio, setSaiuDoInicio] = useState(false);

  const fimDoFormulario = fimDaHora(p.hora, p.duracao) ?? '';
  const conversao = fimDigitado === null ? null : duracaoDoFim(p.tipo, p.hora, fimDigitado);
  const erroDoFimDigitado = conversao && 'erro' in conversao && (saiuDoFim || fimDigitado?.length === 5) ? conversao.erro : null;
  const erroDoFim = erroDoFimDigitado ?? (fimDigitado === null ? erroDoHorarioGuardado(p.tipo, p.hora, p.duracao) : null) ?? p.erros.duracao ?? null;
  const erroDoInicio = saiuDoInicio && p.hora && !horaValida(p.hora) ? 'Use HH:MM, de 00:00 a 23:59.' : p.erros.hora ?? null;

  const digitarFim = (texto: string, inicio = p.hora) => {
    const r = duracaoDoFim(p.tipo, inicio, texto);
    if (r && 'duracao' in r) { setFimDigitado(null); p.aoMudarDuracao(String(r.duracao)); return; }
    setFimDigitado(texto);
    if (p.duracao !== '') p.aoMudarDuracao('');
  };
  const mudarInicio = (h: string) => {
    p.aoMudarHora(h);
    if (fimDigitado !== null && horaValida(h)) digitarFim(fimDigitado, h);
  };
  const escolherDuracao = (d: string) => { setFimDigitado(null); setSaiuDoFim(false); p.aoMudarDuracao(d); };

  const inicios = opcoesDoInicio(horaValida(p.hora) ? p.hora : undefined).map((o) => ({ valor: o.valor, hora: o.valor }));
  const fins = opcoesDoFimDoTipo(p.tipo, p.hora, p.duracao)
    .map((o) => ({ valor: o.valor, hora: o.fim, detalhe: textoDaDuracaoDoHorario(p.hora, o.valor) ?? undefined }));
  // Com erro no fim, a duração ("1 h, dia seguinte") contradiria a mensagem: só o erro fala.
  const duracao = fimDigitado === null && !erroDoFim ? textoDaDuracaoDoHorario(p.hora, p.duracao) : null;
  const semHoras = !!p.diaInteiro?.valor;
  const atalho = ATALHOS_DE_DURACAO.some((a) => String(a.minutos) === p.duracao.trim()) ? p.duracao.trim() : null;

  return (
    <View style={estilos.horario}>
      {p.soAsHoras ? null : <View style={estilos.linha}>
        <View style={[estilos.data, { width: escalar(190, fatorTexto) }]}>
          <CampoData rotulo="Data" nome={p.nomeDaData} regra="PLANEJAMENTO" valor={p.data} aoMudar={p.aoMudarData} erro={p.erros.data}
            desabilitado={!!p.dataTravada} />
        </View>
        {p.diaInteiro ? <View style={estilos.naBase}><Interruptor rotulo="Dia inteiro" valor={p.diaInteiro.valor} aoMudar={p.diaInteiro.aoMudar} /></View> : null}
      </View>}
      <MotivoDaTrava texto={p.dataTravada ?? null} />
      {semHoras ? null : <>
        <View style={estilos.linha}>
          <CampoDeHora rotulo="Início" titulo="Início (Brasília)" texto={p.hora} aoDigitar={mudarInicio} aoSair={() => setSaiuDoInicio(true)}
            opcoes={inicios} atual={p.hora} aoEscolher={mudarInicio} erro={erroDoInicio} aoEnviar={p.aoEnviar} />
          <Texto variante="suave" aria-hidden style={estilos.traco}>–</Texto>
          <CampoDeHora rotulo="Fim" titulo="Fim (Brasília)" texto={fimDigitado ?? fimDoFormulario} aoDigitar={(t) => { setSaiuDoFim(false); digitarFim(t); }}
            aoSair={() => setSaiuDoFim(true)} opcoes={fins} atual={p.duracao.trim()} aoEscolher={escolherDuracao} erro={erroDoFim}
            aoEnviar={() => { setSaiuDoFim(true); p.aoEnviar?.(); }} />
          {duracao ? <Texto variante="suave" style={estilos.duracao} accessibilityLiveRegion="polite">{duracao}</Texto> : null}
        </View>
        {erroDoInicio ? <MensagemDeErro erro={`Início: ${erroDoInicio}`} /> : null}
        {erroDoFim ? <MensagemDeErro erro={`Fim: ${erroDoFim}`} /> : null}
        {p.soAsHoras ? null : <Escolha<string | null> rotulo="Duração" compacta chips valor={atalho} aoMudar={(v) => { if (v) escolherDuracao(v); }}
          opcoes={ATALHOS_DE_DURACAO.map((a) => ({ valor: String(a.minutos), rotulo: a.rotulo }))} />}
      </>}
    </View>
  );
}

interface PropsDaRepeticao {
  tipoDoItem: TipoDaCriacao;
  /** A repetição do formulário (o compromisso nunca tem `NUNCA`, que aparece desabilitado com o motivo). */
  repeticao: FormularioDaRepeticaoDoEvento;
  /** DD/MM/AAAA da tela. */
  data: string;
  hoje: string;
  erros: ErrosDaRepeticaoDoEvento;
  /** A prévia da série ("6 compromissos, de 05/11 a 10/12"), da regra de cada tipo; `null` = nada a mostrar. */
  previa: string | null;
  aoMudar: (r: FormularioDaRepeticaoDoEvento) => void;
}

/**
 * Repetição do editor: a lista "Não se repete / Todo dia / Toda semana / Todo mês / Personalizar…" (o padrão do "Responsável",
 * `EscolhaEmFolha`), os dias marcáveis no semanal, os outros tipos da API em "Personalizar…" (dias úteis, todo ano) e o
 * término (nunca, em uma data ou após N vezes; o compromisso exige fim). Embaixo, o resumo ("Repete toda segunda, 10 vezes")
 * e a prévia. Toda regra é de `dominio/agendaRepeticao`.
 */
export function RepeticaoDoFormulario({ tipoDoItem, repeticao: r, data, hoje, erros, previa, aoMudar }: PropsDaRepeticao) {
  const [personalizando, setPersonalizando] = useState(() => opcaoDaRepeticao(r.tipo, false) === PERSONALIZAR_REPETICAO);
  const trocar = (tipo: TipoDeRepeticaoDeEvento) => aoMudar(trocarTipoDaRepeticaoDoEvento({ ...r, dias: [] }, tipo, data));
  const escolher = (v: OpcaoDaRepeticao) => {
    if (v === PERSONALIZAR_REPETICAO) {
      setPersonalizando(true);
      if (r.tipo === 'NENHUMA') trocar('SEMANAL');
      return;
    }
    setPersonalizando(false);
    if (v !== r.tipo) trocar(v);
  };
  const dataIso = dataDaTela(data) || null;
  const maximo = vezesMaximas(tipoDoItem);
  const repete = r.tipo !== 'NENHUMA';
  const resumo = resumoDaRepeticao({ ...r, ate: dataDaTela(r.ate) || '' }, dataIso, hoje);
  return (
    <View style={estilos.grupo}>
      <EscolhaEmFolha<OpcaoDaRepeticao> rotulo="Repetição" titulo="Repetição" valor={opcaoDaRepeticao(r.tipo, personalizando)}
        opcoes={OPCOES_DA_REPETICAO} aoMudar={escolher} />
      {erros.tipo ? <ErroDoCampo texto={erros.tipo} /> : null}
      {personalizando && r.tipo !== 'NENHUMA' ? (
        <Escolha<Exclude<TipoDeRepeticaoDeEvento, 'NENHUMA'>> rotulo="Repete" chips valor={r.tipo} opcoes={[...OPCOES_DO_PERSONALIZAR]}
          aoMudar={(t) => { if (t !== r.tipo) trocar(t); }} />
      ) : null}
      {r.tipo === 'DIAS_UTEIS' ? <Texto variante="suave">{AJUDA_DIAS_UTEIS}</Texto> : null}
      {r.tipo === 'SEMANAL' ? <DiasDaSemana dias={r.dias} aoMudar={(dias) => aoMudar({ ...r, dias })} /> : null}
      {erros.dias ? <ErroDoCampo texto={erros.dias} /> : null}
      {repete ? <>
        <Escolha rotulo="Termina" valor={r.fim} opcoes={opcoesDeTermino(tipoDoItem)} aoMudar={(fim) => aoMudar({ ...r, fim })} />
        {r.fim === 'DATA' ? <CampoData rotulo="Última data" nome="Última data da repetição" regra="PLANEJAMENTO" valor={r.ate}
          aoMudar={(ate) => aoMudar({ ...r, ate })} erro={erros.ate} /> : null}
        {r.fim === 'VEZES' ? <View style={{ maxWidth: 200 }}>
          <Campo rotulo="Quantas vezes" valor={r.vezes} aoMudar={(t) => aoMudar({ ...r, vezes: t.replace(/\D/g, '').slice(0, String(maximo).length) })}
            erro={erros.vezes} ajuda={`De ${VEZES_MINIMAS} a ${maximo}, contando a primeira.`} keyboardType="number-pad" inputMode="numeric"
            maxLength={String(maximo).length} numerico />
        </View> : null}
        {erros.fim ? <ErroDoCampo texto={erros.fim} /> : null}
      </> : null}
      <View accessibilityLiveRegion="polite" aria-live="polite" style={estilos.resumo}>
        {repete ? <Texto variante="bloco">{resumo}</Texto> : null}
        {repete && previa ? <Texto variante="suave" style={TABULAR}>{previa}</Texto> : null}
      </View>
    </View>
  );
}

/** Dias da semana do "Toda semana", de segunda a domingo: caixas de marcar com o nome por extenso para o leitor. */
export function DiasDaSemana({ dias, aoMudar }: { dias: readonly DiaDaSemana[]; aoMudar: (dias: DiaDaSemana[]) => void }) {
  const { cores } = useTema();
  return (
    <View style={estilos.grupo}>
      <Texto variante="rotulo">Dias da semana</Texto>
      <View style={estilos.dias} role="group" aria-label="Dias da semana">
        {OPCOES_DE_DIA_DA_SEMANA.map((d) => {
          const ativo = dias.includes(d.valor);
          return (
            <Pressable key={d.valor} accessibilityRole="checkbox" accessibilityLabel={d.completo} accessibilityState={{ checked: ativo }} aria-checked={ativo}
              onPress={() => aoMudar(alternarDiaDaRepeticao(dias, d.valor))}
              style={(e) => [estilos.dia, {
                // Seleção neutra (`ui/selecao`): superfície de seleção, contorno forte e ✓.
                backgroundColor: ativo ? coresDaSelecao(cores, true).fundo : sobre(e) ? cores.sobre : cores.superficie2,
                borderColor: ativo ? coresDaSelecao(cores, true).borda : cores.borda,
              }]}>
              {ativo ? <Check size={14} color={cores.texto} strokeWidth={2.5} /> : null}
              <Texto style={[estilos.textoDoDia, { color: cores.texto }]}>{d.rotulo}</Texto>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const estilos = StyleSheet.create({
  horario: { gap: espaco(1) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-end', gap: espaco(1) },
  data: { maxWidth: '100%' },
  naBase: { alignSelf: 'flex-end' },
  traco: { alignSelf: 'flex-end', minHeight: ALVO_TOQUE, lineHeight: ALVO_TOQUE },
  duracao: { alignSelf: 'flex-end', minHeight: ALVO_TOQUE, lineHeight: ALVO_TOQUE, flexShrink: 0 },
  grupo: { gap: espaco(1) },
  resumo: { gap: espaco(0.5) },
  dias: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  dia: { minWidth: ALVO_TOQUE + 8, minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' },
  textoDoDia: { fontFamily: fontes.semi, fontSize: 14 },
});
