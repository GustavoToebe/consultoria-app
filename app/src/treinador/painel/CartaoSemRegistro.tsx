import { router, type Href } from 'expo-router';
import { BellRing, CalendarClock, ChevronRight, Info, Smartphone, UserCheck } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import type { TelaSemRegistro } from '../../api/semRegistro';
import type { TamanhoDoBloco } from '../../dominio/painelBlocos';
import type { Fonte } from '../../dominio/painelDoInicio';
import {
  AJUDA_DO_SEM_REGISTRO, faixasDoSemRegistro, limiteDoSemRegistroNoBloco, linkDoLembrete, linhasDoSemRegistro, MOTIVO_SEM_TELEFONE, rotuloDoLembrete,
  vazioDoSemRegistro, type LinhaDoSemRegistro,
} from '../../dominio/semRegistro';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { ChipsDeUmaOpcao } from '../../ui/ChipsDeFiltro';
import { MensagemErro } from '../../ui/Estados';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { IconeBotao } from '../../ui/IconeBotao';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { comIcones, ListaComIcones } from '../../ui/ListaComIcones';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useCoresDasFaixas } from '../semRegistro/coresDasFaixas';

export const ICONES_DA_AJUDA = [CalendarClock, Smartphone, BellRing] as const;

/**
 * Corpo do bloco "Sem registro" do Início (14/12; o número grande e a regra vêm no cartão do bloco): o ⓘ com a regra, as faixas
 * em chips que filtram a lista, as linhas (mais dias primeiro, como a API manda; "há N dias" na cor da faixa), o WhatsApp com o
 * texto do "Aviso para quem sumiu" e o "Ver todos (N)", que abre a tela própria. Sem ninguém, o vazio positivo. Os dados são os
 * de `GET /painel/sem-registro` (a mesma regra do número).
 */
export function CartaoSemRegistro({ fonte, tamanho, dias, hoje, linhas = 0, aoVerTodos, aoTentarDeNovo }: {
  fonte: Fonte<TelaSemRegistro>;
  tamanho: TamanhoDoBloco;
  /** Preferência `diasSemRegistro`. */
  dias: number;
  /** Dia de Brasília (AAAA-MM-DD). */
  hoje: string;
  /** Linhas da tela alta e larga (`linhasNasListasDoInicio`): mostra mais nomes quando passam do tamanho do bloco. */
  linhas?: number;
  /** Abre a tela "Sem registro". */
  aoVerTodos: () => void;
  aoTentarDeNovo: () => void;
}) {
  const { cores } = useTema();
  const corDa = useCoresDasFaixas();
  const [ajuda, setAjuda] = useState(false);
  const faixas = faixasDoSemRegistro(dias);
  const [faixa, setFaixa] = useState<string>('');
  if (fonte.situacao === 'carregando' || fonte.situacao === 'desligada') return null;
  if (fonte.situacao !== 'pronta' || !Array.isArray(fonte.dados?.itens)) return <MensagemErro texto="A lista não carregou." tentarDeNovo={aoTentarDeNovo} />;
  const t = fonte.dados;
  const todas = linhasDoSemRegistro(t.itens, { hoje, faixas });
  const ativa = faixas.some((f) => f.id === faixa) ? faixa : '';
  const visiveis = ativa ? todas.filter((l) => l.faixa?.id === ativa) : todas;
  const limite = Math.max(limiteDoSemRegistroNoBloco(tamanho), linhas);
  const porId = new Map(t.itens.map((a) => [a.id, a]));

  return (
    <View style={estilos.corpo}>
      <View style={estilos.topo}>
        {t.total > 0 ? (
          <View style={estilos.flex}>
            <ChipsDeUmaOpcao rotulo="Faixa de dias sem registro" rotuloVisivel={false} valor={ativa} aoMudar={setFaixa}
              opcoes={[{ valor: '', rotulo: `Todos · ${t.total}` },
                ...faixas.map((f) => ({ valor: f.id, rotulo: `${f.rotulo} · ${todas.filter((l) => l.faixa?.id === f.id).length}`, cor: corDa(f.tom).cor }))]} />
          </View>
        ) : <View style={estilos.flex} />}
        <IconeBotao Icone={Info} rotulo={ajuda ? 'Fechar: como funciona o Sem registro' : 'Como funciona o Sem registro'} aoTocar={() => setAjuda((a) => !a)} />
      </View>
      {ajuda ? <ListaComIcones itens={comIcones(AJUDA_DO_SEM_REGISTRO, ICONES_DA_AJUDA)} /> : null}
      {t.total === 0 ? (
        <View style={estilos.vazio}>
          <UserCheck size={18} aria-hidden color={cores.sucesso} />
          <Texto variante="suave" style={estilos.flex}>{vazioDoSemRegistro(dias)}</Texto>
        </View>
      ) : (
        <View role="list" aria-label="Alunos sem registro">
          {visiveis.slice(0, limite).map((l, i) => {
            const aluno = porId.get(l.alunoId);
            return <LinhaSemRegistro key={l.alunoId} linha={l} primeira={i === 0} link={aluno ? linkDoLembrete(aluno, t.mensagem) : null} />;
          })}
        </View>
      )}
      {t.total > Math.min(limite, visiveis.length) ? (
        <Botao tipo="fantasma" rotulo={`Ver todos (${t.total})`} rotuloAcessivel={`Ver todos os ${t.total} alunos sem registro`}
          aoTocar={aoVerTodos} style={estilos.verTodos} />
      ) : null}
    </View>
  );
}

/** Uma linha: o link para a ficha (iniciais, nome, "há N dias" na cor da faixa, último treino e o aviso) e o WhatsApp ao lado. */
export function LinhaSemRegistro({ linha, primeira, link }: { linha: LinhaDoSemRegistro; primeira: boolean; link: string | null }) {
  const { cores } = useTema();
  const corDa = useCoresDasFaixas();
  const { avisar } = useAviso();
  const href = linha.href as Href;
  const cor = linha.faixa ? corDa(linha.faixa.tom) : null;
  return (
    <View role="listitem" style={[estilos.item, primeira ? null : [estilos.divisoria, { borderColor: cores.divisor }]]}>
      <Pressable accessibilityRole="link" accessibilityLabel={linha.falado} {...propsDeLink(href, () => router.push(href))}
        style={(e) => [estilos.linha, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
        <IniciaisDePerfil nome={linha.nome} tamanho={36} />
        <View style={estilos.textos}>
          <View style={estilos.linhaDoNome}>
            <Texto variante="bloco" numberOfLines={1} style={estilos.flex}>{linha.nome}</Texto>
            {cor ? <Selo texto={linha.diasTexto} categoria={cor} forte /> : <Texto numerico>{linha.diasTexto}</Texto>}
          </View>
          <View style={estilos.linhaDoNome}>
            <Texto variante="suave" numerico numberOfLines={1} style={estilos.flex}>{linha.ultimo}</Texto>
            {linha.aviso ? <Selo texto={linha.aviso} Icone={BellRing} pilula /> : null}
          </View>
        </View>
        <ChevronRight size={16} color={cores.textoSuave} aria-hidden />
      </Pressable>
      <IconeBotao Icone={iconeWhatsApp(!!link)} rotulo={rotuloDoLembrete(linha.nome, !!link)} desabilitado={!link} motivo={MOTIVO_SEM_TELEFONE}
        aoTocar={() => { if (link) Linking.openURL(link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo')); }} />
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  vazio: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(0.5) },
  flex: { flex: 1, minWidth: 0 },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  divisoria: { borderTopWidth: 1 },
  linha: { flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), minHeight: ALVO_TOQUE, paddingVertical: espaco(1), paddingHorizontal: espaco(0.5), borderRadius: 8 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  linhaDoNome: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  // O texto do botão fantasma alinhado às iniciais, como o "Ver todas" das Notas para ver.
  verTodos: { alignSelf: 'flex-start', marginLeft: espaco(0.5) - espaco(2) },
});
