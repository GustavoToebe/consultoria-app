import { Check } from 'lucide-react-native';
import { type ComponentProps, type ReactNode, useId, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { DiaDaSemana, TipoDeRepeticaoDeEvento } from '../../api/agendaTipos';
import type { TipoDaCriacao } from '../../dominio/agendaCriacao';
import { textoDaDuracaoDoHorario } from '../../dominio/agendaCriacao';
import { type ErrosDaRepeticaoDoEvento, type FormularioDaRepeticaoDoEvento, trocarTipoDaRepeticaoDoEvento } from '../../dominio/agendaEvento';
import { duracaoDoFim, erroDoHorarioGuardado, opcoesDoFimDoTipo } from '../../dominio/agendaHorario';
import { diaDaSemanaCurto } from '../../dominio/agendaLinhas';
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
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { CampoData } from '../../ui/Campos';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmFolha } from '../../ui/EscolhaEmFolha';
import { coresDaSelecao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { CampoDeHora } from './CampoDeHora';
import { TABULAR } from './NumeroDoDia';

/** Erro de um campo que não é `Campo` (alunos, responsável, repetição): ícone e texto, como o `MensagemDeErro` dos campos. */
export function ErroDoCampo({ texto }: { texto: string }) {
  return <MensagemDeErro erro={texto} />;
}

/** O porquê de um campo travado (data fora de "Só este", agenda fora de "Todos"), logo abaixo dele. */
export function MotivoDaTrava({ texto }: { texto: string | null }) {
  return texto ? <Texto variante="pequeno">{texto}</Texto> : null;
}

/** Observação do compromisso e descrição do evento: o campo com a nota de quem vê embaixo, sempre escrita. */
export function CampoDeNotas({ nota, ...campo }: { nota: string } & ComponentProps<typeof Campo>) {
  const id = useId();
  return (
    <View style={{ gap: espaco(0.5) }}>
      <Campo linhas={3} {...campo} ajudaForaDoCampo={{ id, texto: nota }} />
      <Texto variante="pequeno" nativeID={id}>{nota}</Texto>
    </View>
  );
}

/** Onde os campos do horário estão: a linha aberta da janela pequena, a folha do celular ou o topo da janela grande. */
export type ArranjoDoHorario = 'pequeno' | 'celular' | 'largo';

/** O que foi digitado e o formulário ainda não guarda; mora no editor para sobreviver a fechar a linha e a "Mais opções". */
export interface Digitacao {
  /** O fim ainda sem valer ("10:"); `null` = o do formulário. */
  fim: string | null;
  /** "Personalizar…" escolhido na repetição. */
  personalizando: boolean;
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
  arranjo: ArranjoDoHorario;
  fimDigitado: string | null;
  aoMudarFimDigitado: (fim: string | null) => void;
  /** A lista "Não se repete ▾", na mesma linha quando cabe. */
  repeticao?: ReactNode;
}

/**
 * Data, início, "até" e fim numa linha (29/12), digitáveis (HH:MM) e com a lista de 15 em 15 min; a do fim diz a duração de cada
 * opção. O formulário guarda `hora` + `duracao`: o fim digitado vira duração por `duracaoDoFim` (`dominio/agendaHorario`).
 * Enquanto o fim digitado não vale, a duração fica vazia (salvar nunca grava o fim antigo) e o erro aparece quando o texto está
 * completo ou ao sair dele. No compromisso o fim não passa da meia-noite ("O compromisso precisa terminar no mesmo dia", também
 * no gravado assim: o erro aparece ao abrir, antes de salvar).
 */
export function CamposDoHorario(p: PropsDoHorario) {
  const { fatorTexto } = useTema();
  const { fimDigitado, aoMudarFimDigitado: setFimDigitado } = p;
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
  const semHoras = !!p.diaInteiro?.valor;
  // Com erro no fim, a duração ("1 h, dia seguinte") contradiria a mensagem: só o erro fala.
  const duracao = !semHoras && fimDigitado === null && !erroDoFim ? textoDaDuracaoDoHorario(p.hora, p.duracao) : null;
  const iso = dataDaTela(p.data);
  const resumo = [iso ? diaDaSemanaCurto(iso) : null, duracao].filter(Boolean).join(' · ');

  const data = <View style={{ width: escalar(164, fatorTexto), maxWidth: '100%' }}>
    <CampoData rotulo="Data" rotuloOculto nome={p.nomeDaData} regra="PLANEJAMENTO" valor={p.data} aoMudar={p.aoMudarData} erro={p.erros.data} desabilitado={!!p.dataTravada} />
  </View>;
  const horas = semHoras ? null : <View style={estilos.horas}>
    <CampoDeHora rotulo="Início" titulo="Início (Brasília)" texto={p.hora} aoDigitar={mudarInicio} aoSair={() => setSaiuDoInicio(true)}
      opcoes={inicios} atual={p.hora} aoEscolher={mudarInicio} erro={erroDoInicio} aoEnviar={p.aoEnviar} />
    <Texto variante="suave" aria-hidden>até</Texto>
    <CampoDeHora rotulo="Fim" titulo="Fim (Brasília)" texto={fimDigitado ?? fimDoFormulario} aoDigitar={(t) => { setSaiuDoFim(false); digitarFim(t); }}
      aoSair={() => setSaiuDoFim(true)} opcoes={fins} atual={p.duracao.trim()} aoEscolher={escolherDuracao} erro={erroDoFim}
      aoEnviar={() => { setSaiuDoFim(true); p.aoEnviar?.(); }} />
  </View>;
  const diaInteiro = p.diaInteiro ? <CaixaSelecao semMoldura rotulo="Dia inteiro" marcado={p.diaInteiro.valor} aoMudar={p.diaInteiro.aoMudar} /> : null;
  const quanto = resumo ? <Texto variante="suave" accessibilityLiveRegion="polite" aria-live="polite" style={p.arranjo === 'largo' ? estilos.aoLado : undefined}>{resumo}</Texto> : null;
  const erros = <>
    <MotivoDaTrava texto={p.dataTravada ?? null} />
    {erroDoInicio ? <MensagemDeErro erro={`Início: ${erroDoInicio}`} /> : null}
    {erroDoFim ? <MensagemDeErro erro={`Fim: ${erroDoFim}`} /> : null}
  </>;
  if (p.arranjo === 'largo') return (
    <View style={estilos.horario}>
      <View style={estilos.linha}>{data}{horas}{quanto}{diaInteiro}{p.repeticao}</View>
      {erros}
    </View>
  );
  const embaixo = p.arranjo === 'pequeno' ? diaInteiro : null;
  return (
    <View style={estilos.horario}>
      <View style={estilos.linha}>{data}{p.arranjo === 'celular' ? diaInteiro : horas}</View>
      {p.arranjo === 'celular' ? horas : null}
      {erros}
      {quanto}
      {embaixo || p.repeticao ? <View style={estilos.linha}>{embaixo}{p.repeticao}</View> : null}
    </View>
  );
}

/** O primeiro erro do horário (o que a tela conferiu, o fim digitado que não vale ou o compromisso que passaria da meia-noite), para a linha fechada. */
export function erroDoHorario(tipo: TipoDaCriacao, f: { hora: string; duracao: string; diaInteiro?: boolean }, fimDigitado: string | null, daTela: readonly (string | undefined)[]): string | null {
  const conferido = daTela.find(Boolean);
  if (conferido || f.diaInteiro) return conferido ?? null;
  const fim = fimDigitado === null ? null : duracaoDoFim(tipo, f.hora, fimDigitado);
  return fim && 'erro' in fim ? fim.erro : erroDoHorarioGuardado(tipo, f.hora, f.duracao);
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
  personalizando: boolean;
  aoPersonalizar: (v: boolean) => void;
}

const comOutroTipo = (r: FormularioDaRepeticaoDoEvento, tipo: TipoDeRepeticaoDeEvento, data: string) => trocarTipoDaRepeticaoDoEvento({ ...r, dias: [] }, tipo, data);

/** A lista "Não se repete / Todo dia / Toda semana / Todo mês / Personalizar…". Toda regra é de `dominio/agendaRepeticao`. */
export function SeletorDaRepeticao({ repeticao: r, data, aoMudar, personalizando, aoPersonalizar }: Pick<PropsDaRepeticao, 'repeticao' | 'data' | 'aoMudar' | 'personalizando' | 'aoPersonalizar'>) {
  const escolher = (v: OpcaoDaRepeticao) => {
    aoPersonalizar(v === PERSONALIZAR_REPETICAO);
    if (v === PERSONALIZAR_REPETICAO) { if (r.tipo === 'NENHUMA') aoMudar(comOutroTipo(r, 'SEMANAL', data)); return; }
    if (v !== r.tipo) aoMudar(comOutroTipo(r, v, data));
  };
  return <EscolhaEmFolha<OpcaoDaRepeticao> rotulo="Repetição" rotuloFora style={estilos.noConteudo} valor={opcaoDaRepeticao(r.tipo, personalizando)} opcoes={OPCOES_DA_REPETICAO} aoMudar={escolher} />;
}

/**
 * O resto da repetição, só quando repete: os dias marcáveis no semanal, os outros tipos da API em "Personalizar…" (dias úteis,
 * todo ano), o término (nunca, em uma data ou após N vezes; o compromisso exige fim), o resumo ("Repete toda segunda, 10 vezes") e a prévia.
 */
export function DetalhesDaRepeticao({ tipoDoItem, repeticao: r, data, hoje, erros, previa, aoMudar, personalizando }: Omit<PropsDaRepeticao, 'aoPersonalizar'>) {
  if (r.tipo === 'NENHUMA') return erros.tipo ? <ErroDoCampo texto={erros.tipo} /> : null;
  const maximo = vezesMaximas(tipoDoItem);
  return (
    <View style={estilos.grupo}>
      {erros.tipo ? <ErroDoCampo texto={erros.tipo} /> : null}
      {personalizando ? (
        <Escolha<Exclude<TipoDeRepeticaoDeEvento, 'NENHUMA'>> rotulo="Repete" chips valor={r.tipo} opcoes={[...OPCOES_DO_PERSONALIZAR]}
          aoMudar={(t) => { if (t !== r.tipo) aoMudar(comOutroTipo(r, t, data)); }} />
      ) : null}
      {r.tipo === 'DIAS_UTEIS' ? <Texto variante="suave">{AJUDA_DIAS_UTEIS}</Texto> : null}
      {r.tipo === 'SEMANAL' ? <DiasDaSemana dias={r.dias} aoMudar={(dias) => aoMudar({ ...r, dias })} /> : null}
      {erros.dias ? <ErroDoCampo texto={erros.dias} /> : null}
      <Escolha rotulo="Termina" valor={r.fim} opcoes={opcoesDeTermino(tipoDoItem)} aoMudar={(fim) => aoMudar({ ...r, fim })} />
      {r.fim === 'DATA' ? <View style={{ maxWidth: 200 }}><CampoData rotulo="Última data" nome="Última data da repetição" regra="PLANEJAMENTO" valor={r.ate}
        aoMudar={(ate) => aoMudar({ ...r, ate })} erro={erros.ate} /></View> : null}
      {r.fim === 'VEZES' ? <View style={{ maxWidth: 200 }}>
        <Campo rotulo="Quantas vezes" valor={r.vezes} aoMudar={(t) => aoMudar({ ...r, vezes: t.replace(/\D/g, '').slice(0, String(maximo).length) })}
          erro={erros.vezes} ajuda={`De ${VEZES_MINIMAS} a ${maximo}, contando a primeira.`} keyboardType="number-pad" inputMode="numeric"
          maxLength={String(maximo).length} numerico />
      </View> : null}
      {erros.fim ? <ErroDoCampo texto={erros.fim} /> : null}
      <View accessibilityLiveRegion="polite" aria-live="polite" style={estilos.resumo}>
        <Texto variante="bloco">{textoDaRepeticaoDoFormulario(r, data, hoje)}</Texto>
        {previa ? <Texto variante="suave" style={TABULAR}>{previa}</Texto> : null}
      </View>
    </View>
  );
}

/** "Não se repete", "Repete toda segunda, 10 vezes": a repetição como está no formulário. */
export const textoDaRepeticaoDoFormulario = (r: FormularioDaRepeticaoDoEvento, data: string, hoje: string): string =>
  resumoDaRepeticao({ ...r, ate: dataDaTela(r.ate) || '' }, dataDaTela(data) || null, hoje);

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
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'flex-start', gap: espaco(0.75), columnGap: espaco(1) },
  horas: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  aoLado: { minHeight: ALVO_TOQUE, lineHeight: ALVO_TOQUE },
  noConteudo: { alignSelf: 'flex-start' },
  grupo: { gap: espaco(1) },
  resumo: { gap: espaco(0.5) },
  dias: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  dia: { minWidth: ALVO_TOQUE + 8, minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1), borderWidth: 1, borderRadius: RAIO, flexDirection: 'row', gap: 4, alignItems: 'center', justifyContent: 'center' },
  textoDoDia: { fontFamily: fontes.semi, fontSize: 14 },
});
