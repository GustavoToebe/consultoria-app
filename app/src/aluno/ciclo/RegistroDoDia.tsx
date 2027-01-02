import { ChartColumn, Check, CircleAlert, Droplet, HeartPulse, Moon, Smile, Zap, type LucideIcon } from 'lucide-react-native';
import { useEffect, useEffectEvent, useRef, useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import {
  ROTULO_DA_COLICA, ROTULO_DA_ENERGIA, ROTULO_DO_FLUXO, ROTULO_DO_HUMOR, ROTULO_DO_SINTOMA, ROTULO_DO_SONO, SINTOMAS, type EnergiaDoDia,
  type HumorDoDia, type SonoDoDia,
} from '../../dominio/cicloMenstrual';
import { dataCurta } from '../../dominio/formatos';
import { alternarSintoma, type DiaMarcado, type SalvamentoDoDia } from '../../dominio/registroDoDiaDoCiclo';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, LARGURA_MENU_LATERAL, RAIO_CONTROLE } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Cartao } from '../../ui/Cartao';
import { textoDoErro } from '../../ui/erros';
import { Escolha } from '../../ui/Escolha';
import { coresDaSelecao } from '../../ui/selecao';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { vibrar } from '../../ui/vibrar';

/** Sob o título do grupo o rótulo dispensa o nome dele: "Fluxo leve" vira "Leve", "Sem cólica" vira "Sem". */
const curto = (rotulo: string) => {
  const palavra = rotulo.replace(/^Fluxo |^Cólica | cólica$/, '');
  return palavra[0].toUpperCase() + palavra.slice(1);
};
const opcoes = <T extends string>(rotulos: Record<T, string>) => (Object.keys(rotulos) as T[]).map((valor) => ({ valor, rotulo: curto(rotulos[valor]) }));
const FLUXOS = opcoes(ROTULO_DO_FLUXO);
const COLICAS = opcoes(ROTULO_DA_COLICA);
const ENERGIAS = opcoes<EnergiaDoDia>(ROTULO_DA_ENERGIA);
const SONOS = opcoes<SonoDoDia>(ROTULO_DO_SONO);
const HUMORES = opcoes<HumorDoDia>(ROTULO_DO_HUMOR);
/** À vista antes do "Ver todos"; o que ela marcou aparece sempre. */
const PRIMEIROS = ['INCHACO', 'DOR_DE_CABECA', 'DOR_LOMBAR', 'MAIS_FOME'];

/**
 * O registro de um dia, em toques: um marca, outro desmarca, e salva sozinho. `semComoSeSentiu`: com o texto de consentimento antigo a
 * API não aceita energia, sono e humor, então eles não aparecem. A sugestão de início só sugere; quem grava é ela.
 */
export function RegistroDoDia({ data, hoje, dia, salvamento, semComoSeSentiu, aoMudar, aoDesfazer, aoTentarDeNovo, aoVoltarParaHoje, aoMarcarInicio }: {
  data: string;
  hoje: string;
  dia: DiaMarcado;
  salvamento: SalvamentoDoDia | undefined;
  semComoSeSentiu: boolean;
  aoMudar: (mudanca: (dia: DiaMarcado) => DiaMarcado) => void;
  aoDesfazer: () => void;
  aoTentarDeNovo: () => void;
  aoVoltarParaHoje: () => void;
  /** Só quando cabe sugerir ("Sua menstruação começou neste dia?"). */
  aoMarcarInicio?: () => void;
}) {
  const [todos, setTodos] = useState(false);
  const tocar = (mudanca: (dia: DiaMarcado) => DiaMarcado) => { vibrar.leve(); aoMudar(mudanca); };
  // Os aposentados que o dia já tem continuam na lista: sem isso ela não conseguiria ver nem tirar.
  const sintomas = [...(todos ? SINTOMAS : PRIMEIROS), ...dia.sintomas.filter((s) => !(todos ? SINTOMAS : PRIMEIROS).includes(s))];
  return (
    <Cartao cabecalho={<Faixa titulo={data === hoje ? `Hoje, ${dataCurta(data)}` : dataCurta(data)} salvamento={salvamento} aoDesfazer={aoDesfazer} aoTentarDeNovo={aoTentarDeNovo} />}>
      <View style={estilos.corpo}>
        {data === hoje ? null : <Botao rotulo="Voltar para hoje" tipo="secundario" tamanho="pequeno" aoTocar={aoVoltarParaHoje} />}
        <View style={estilos.grupos}>
          <Grupo titulo="Fluxo" Icone={Droplet}>
            <Escolha<string | null> descricao="Fluxo" valor={dia.fluxo} opcoes={FLUXOS} limpavel segmentosIguais aoMudar={(v) => tocar((d) => ({ ...d, fluxo: v }))} />
            {aoMarcarInicio ? (
              <View style={estilos.sugestao}>
                <Texto style={estilos.flex}>Sua menstruação começou neste dia?</Texto>
                <Botao rotulo="Marcar" rotuloAcessivel="Marcar o início da menstruação neste dia" tipo="secundario" aoTocar={aoMarcarInicio} />
              </View>
            ) : null}
          </Grupo>
          <Grupo titulo="Cólica" Icone={Zap}>
            <Escolha<string | null> descricao="Cólica" valor={dia.colica} opcoes={COLICAS} limpavel segmentosIguais aoMudar={(v) => tocar((d) => ({ ...d, colica: v }))} />
          </Grupo>
          {semComoSeSentiu ? null : (
            <>
              <Grupo titulo="Energia" Icone={ChartColumn}>
                <Escolha<EnergiaDoDia | null> descricao="Energia" valor={dia.energia} opcoes={ENERGIAS} limpavel segmentosIguais aoMudar={(v) => tocar((d) => ({ ...d, energia: v }))} />
              </Grupo>
              <Grupo titulo="Sono" Icone={Moon}>
                <Escolha<SonoDoDia | null> descricao="Sono" valor={dia.sono} opcoes={SONOS} limpavel segmentosIguais aoMudar={(v) => tocar((d) => ({ ...d, sono: v }))} />
              </Grupo>
            </>
          )}
        </View>
        {semComoSeSentiu ? null : (
          <Grupo titulo="Humor" Icone={Smile} inteiro>
            <Escolha<HumorDoDia | null> descricao="Humor" valor={dia.humor} opcoes={HUMORES} limpavel chips aoMudar={(v) => tocar((d) => ({ ...d, humor: v }))} />
          </Grupo>
        )}
        <Grupo titulo="Sintomas" Icone={HeartPulse} inteiro>
          <View role="group" aria-label="Sintomas" style={estilos.chips}>
            {sintomas.map((s) => (
              <Chip key={s} rotulo={ROTULO_DO_SINTOMA[s] ?? s} marcado={dia.sintomas.includes(s)} aoTocar={() => tocar((d) => alternarSintoma(d, s))} />
            ))}
            {todos ? null : <Botao rotulo="Ver todos" rotuloAcessivel="Ver todos os sintomas" tipo="fantasma" aoTocar={() => setTodos(true)} />}
          </View>
        </Grupo>
        <Observacao key={data} texto={dia.observacao ?? ''} aoSalvar={(observacao) => aoMudar((d) => ({ ...d, observacao: observacao || null }))} />
      </View>
    </Cartao>
  );
}

/** O dia e a situação do salvamento, na mesma linha: o que muda ao salvar não empurra o que está embaixo. */
function Faixa({ titulo, salvamento, aoDesfazer, aoTentarDeNovo }: {
  titulo: string; salvamento: SalvamentoDoDia | undefined; aoDesfazer: () => void; aoTentarDeNovo: () => void;
}) {
  const { cores, bordas } = useTema();
  const { width } = useWindowDimensions();
  const erro = salvamento?.situacao === 'ERRO';
  return (
    <View style={[estilos.faixa, { paddingHorizontal: espaco(width >= LARGURA_MENU_LATERAL ? 2.5 : 2), borderBottomColor: cores.divisor, borderBottomWidth: bordas.bloco }]}>
      <View style={estilos.linhaDaFaixa}>
        <Texto variante="bloco" nivel={2} numerico style={estilos.flex}>{titulo}</Texto>
        <View style={estilos.situacao}>
          <View accessibilityLiveRegion="polite" style={estilos.situacao}>
            {salvamento?.situacao === 'SALVO' ? <Check size={16} color={cores.sucesso} strokeWidth={2.5} aria-hidden /> : erro ? <CircleAlert size={16} color={cores.perigo} aria-hidden /> : null}
            {salvamento ? <Texto variante="suave" cor={erro ? cores.perigo : undefined}>{salvamento.situacao === 'SALVO' ? 'Salvo' : erro ? 'Não salvou.' : 'Salvando…'}</Texto> : null}
          </View>
          {erro ? <Botao rotulo="Tentar de novo" tipo="secundario" tamanho="pequeno" aoTocar={aoTentarDeNovo} />
            : salvamento?.podeDesfazer ? <Botao rotulo="Desfazer" rotuloAcessivel="Desfazer a última marcação" tipo="secundario" tamanho="pequeno" aoTocar={aoDesfazer} /> : null}
        </View>
      </View>
      {erro ? <Texto variante="pequeno">{textoDoErro(salvamento.erro)}</Texto> : null}
    </View>
  );
}

function Grupo({ titulo, Icone, inteiro, children }: { titulo: string; Icone: LucideIcon; inteiro?: boolean; children: ReactNode }) {
  const { cores } = useTema();
  return (
    <View style={inteiro ? estilos.grupo : [estilos.grupo, estilos.divide]}>
      <View style={estilos.tituloDoGrupo}>
        <Icone size={16} color={cores.textoSuave} aria-hidden />
        <Texto variante="rotulo" cor={cores.texto}>{titulo}</Texto>
      </View>
      {children}
    </View>
  );
}

function Chip({ rotulo, marcado, aoTocar }: { rotulo: string; marcado: boolean; aoTocar: () => void }) {
  const { cores } = useTema();
  const visual = coresDaSelecao(cores, marcado);
  return (
    <Pressable role="checkbox" aria-checked={marcado} accessibilityLabel={rotulo} onPress={aoTocar}
      style={(estado) => [estilos.chip, { backgroundColor: sobre(estado) ? cores.sobre : visual.fundo, borderColor: visual.borda }]}>
      {marcado ? <Check size={16} color={visual.texto} strokeWidth={2.5} /> : null}
      <Texto style={{ fontSize: 14, color: visual.texto, fontFamily: marcado ? fontes.semi : fontes.medio }}>{rotulo}</Texto>
    </Pressable>
  );
}

/** Salva ao sair do campo, ao trocar de dia e ao sair da tela; nunca a cada letra, para o Desfazer voltar a frase inteira. */
function Observacao({ texto, aoSalvar }: { texto: string; aoSalvar: (texto: string) => void }) {
  const [rascunho, setRascunho] = useState<string | null>(null);
  // Fora do estado: o sair do campo e o sair do dia podem vir no mesmo desenho, e só o primeiro grava.
  const pendente = useRef<string | null>(null);
  const valor = rascunho ?? texto;
  const gravar = () => {
    const novo = pendente.current?.trim();
    pendente.current = null;
    if (novo !== undefined && novo !== texto) aoSalvar(novo);
  };
  const aoSairDoDia = useEffectEvent(gravar);
  useEffect(() => () => aoSairDoDia(), []);
  return (
    <Campo rotulo="Observação (opcional)" valor={valor} aoMudar={(novo) => { pendente.current = novo; setRascunho(novo); }} maxLength={300} linhas={2}
      ajuda={valor.length > 240 ? `${valor.length}/300` : undefined} onBlur={() => { gravar(); setRascunho(null); }} />
  );
}

const estilos = StyleSheet.create({
  faixa: { paddingVertical: espaco(1), gap: espaco(0.5) },
  linhaDaFaixa: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', alignContent: 'center', columnGap: espaco(1), minHeight: ALVO_TOQUE },
  situacao: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  flex: { flexGrow: 1, flexShrink: 1 },
  corpo: { gap: espaco(2.5) },
  // Duas colunas quando cabem duas de 260 (cartão largo); senão, uma embaixo da outra.
  grupos: { flexDirection: 'row', flexWrap: 'wrap', columnGap: espaco(3), rowGap: espaco(2.5) },
  grupo: { gap: espaco(1) },
  divide: { flexGrow: 1, flexShrink: 1, flexBasis: 260, minWidth: 0 },
  tituloDoGrupo: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  sugestao: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: espaco(1.5) },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(0.75) },
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: ALVO_TOQUE, paddingHorizontal: espaco(1.5), borderRadius: RAIO_CONTROLE, borderWidth: 1,
    ...(Platform.OS === 'web' ? { userSelect: 'none' } : null),
  },
});
