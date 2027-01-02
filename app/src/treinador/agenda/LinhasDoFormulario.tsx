import { ChevronUp, type LucideIcon } from 'lucide-react-native';
import { Fragment, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';

import type { TravasDoEscopo } from '../../dominio/agendaRepeticao';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { MensagemDeErro } from '../../ui/Campo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import type { ArranjoDoHorario, Digitacao } from './PecasDoFormulario';

export type ChaveDaLinha = 'horario' | 'tipo' | 'local' | 'link' | 'notas' | 'notificacoes' | 'pessoa' | 'repeticao';

export interface LinhaDoFormulario {
  chave: ChaveDaLinha;
  /** Decorativo: o `nome` diz o que é. */
  Icone?: LucideIcon;
  /** No lugar do ícone (a bolinha da cor da agenda). */
  marca?: ReactNode;
  /** "Horário", "Local": o começo do nome acessível. */
  nome: string;
  /** O que está preenchido; sem nada, aparece o `vazio` ("Adicionar local"). */
  valor: string | null;
  vazio: string;
  detalhe?: string | null;
  erro?: string | null;
  campos: ReactNode;
}

/** O que cada tipo (compromisso ou evento) entrega à janela, que decide onde cada parte fica. */
export interface PartesDoFormulario {
  /** Os alunos em chips ou o título. */
  topo: ReactNode;
  /** Consulta, Retorno, Avaliação ou Outro (só no compromisso). */
  tipo: ReactNode;
  /** Data, início, fim e a lista da repetição (na janela grande, fora das linhas). */
  horario: ReactNode;
  /** Avisos que não impedem salvar (horário ou aluno ocupado), sempre à vista. */
  avisos: ReactNode;
  linhas: LinhaDoFormulario[];
}

/** O que a janela diz aos campos dos dois tipos. */
export interface DaJanela {
  /** `largo` = a janela grande, com todas as linhas abertas. */
  arranjo: ArranjoDoHorario;
  comRepeticao: boolean;
  /** O que o escopo da série trava, com o motivo. */
  travas: TravasDoEscopo;
  /** Enter num campo de uma linha salva. */
  aoEnviar: () => void;
  digitacao: Digitacao;
  aoDigitar: (d: Partial<Digitacao>) => void;
}

/** Leva o foco ao que acabou de aparecer (web; no celular o leitor segue da linha tocada). */
function focar(seletor: string) {
  if (Platform.OS !== 'web') return;
  setTimeout(() => document.querySelector<HTMLElement>(seletor)?.focus(), 0);
}

/**
 * As linhas da janela "Criar" da Agenda (29/12): ícone à esquerda e o que está preenchido, ou "Adicionar …". Tocar abre os
 * campos no próprio lugar, com o foco no primeiro; o botão do ícone fecha e devolve o foco à linha (o que foi digitado mora no
 * formulário, acima daqui). Fechada com erro, a linha mostra a mensagem. Sem `aoAlternar` (a janela grande), todas ficam abertas.
 */
export function LinhasDoFormulario({ linhas, abertas, aoAlternar, avisos }: {
  linhas: readonly LinhaDoFormulario[]; abertas?: readonly ChaveDaLinha[]; aoAlternar?: (chave: ChaveDaLinha) => void;
  /** Logo abaixo do horário, com a linha aberta ou fechada. */
  avisos?: ReactNode;
}) {
  return (
    <View style={aoAlternar ? estilos.lista : estilos.listaAberta}>
      {linhas.map((l) => <Fragment key={l.chave}>
        {!aoAlternar || abertas?.includes(l.chave)
        ? <LinhaAberta linha={l} aoFechar={aoAlternar ? () => { aoAlternar(l.chave); focar(`[data-linha="${l.chave}"]`); } : undefined} />
        : <LinhaFechada linha={l} aoAbrir={() => {
          aoAlternar(l.chave);
          focar(['input', 'textarea', '[role="radio"]', 'button', '[role="button"]'].map((s) => `[data-campos="${l.chave}"] ${s}:not([aria-disabled="true"])`).join(','));
        }} />}
        {l.chave === 'horario' ? avisos : null}
      </Fragment>)}
    </View>
  );
}

function Marca({ linha: { Icone, marca }, forte }: { linha: LinhaDoFormulario; forte?: boolean }) {
  const { cores } = useTema();
  return <View aria-hidden importantForAccessibility="no-hide-descendants" style={estilos.marca}>
    {marca ?? (Icone ? <Icone size={20} color={forte ? cores.texto : cores.textoSuave} strokeWidth={2} /> : null)}
  </View>;
}

function LinhaFechada({ linha: l, aoAbrir }: { linha: LinhaDoFormulario; aoAbrir: () => void }) {
  const { cores } = useTema();
  const texto = l.valor ?? l.vazio;
  const nome = [`${l.nome}: ${texto}`, l.valor ? l.detalhe : null, l.erro ? `Erro: ${l.erro}` : null].filter(Boolean).join('. ');
  return (
    <View>
      <Pressable accessibilityRole="button" accessibilityLabel={nome} accessibilityState={{ expanded: false }} aria-expanded={false} onPress={aoAbrir}
        {...({ dataSet: { linha: l.chave } } as object)} style={(e) => [estilos.fechada, sobre(e) && { backgroundColor: cores.sobre }]}>
        <Marca linha={l} />
        <View style={estilos.textos}>
          <Texto cor={l.valor ? cores.texto : cores.textoSuave} style={l.valor ? estilos.valor : undefined}>{texto}</Texto>
          {l.valor && l.detalhe ? <Texto variante="pequeno">{l.detalhe}</Texto> : null}
        </View>
      </Pressable>
      {l.erro ? <View style={estilos.erro}><MensagemDeErro erro={l.erro} /></View> : null}
    </View>
  );
}

function LinhaAberta({ linha: l, aoFechar }: { linha: LinhaDoFormulario; aoFechar?: () => void }) {
  const { cores } = useTema();
  return (
    <View role="group" aria-label={l.nome} style={estilos.aberta}>
      {aoFechar ? (
        <Pressable accessibilityRole="button" accessibilityLabel={`Fechar ${l.nome.toLowerCase()}`} accessibilityState={{ expanded: true }} aria-expanded onPress={aoFechar}
          style={(e) => [estilos.fechar, sobre(e) && { backgroundColor: cores.sobre }]}>
          <Marca linha={l} forte />
          <ChevronUp size={14} color={cores.textoSuave} strokeWidth={2.5} aria-hidden />
        </Pressable>
      ) : <Marca linha={l} />}
      <View style={estilos.campos} {...({ dataSet: { campos: l.chave } } as object)}>{l.campos}</View>
    </View>
  );
}

const LARGURA_DA_MARCA = espaco(5);

const estilos = StyleSheet.create({
  // Fechadas, as linhas se tocam (cada uma já tem o alvo de 44); abertas todas, o vão separa os grupos.
  lista: { gap: espaco(0.5) },
  listaAberta: { gap: espaco(2) },
  fechada: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minHeight: ALVO_TOQUE, paddingVertical: 2, borderRadius: RAIO_CONTROLE },
  marca: { width: LARGURA_DA_MARCA, height: ALVO_TOQUE, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  textos: { flex: 1, minWidth: 0 },
  valor: { fontFamily: fontes.semi },
  erro: { paddingLeft: LARGURA_DA_MARCA + espaco(1), paddingBottom: espaco(0.5) },
  aberta: { flexDirection: 'row', alignItems: 'flex-start', gap: espaco(1), paddingVertical: espaco(0.5) },
  fechar: { alignItems: 'center', borderRadius: RAIO_CONTROLE, paddingBottom: espaco(0.75), marginBottom: -espaco(0.75) },
  campos: { flex: 1, minWidth: 0, gap: espaco(1) },
});
