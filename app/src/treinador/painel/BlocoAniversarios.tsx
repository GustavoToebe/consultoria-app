import { Cake, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, Pressable, StyleSheet, View } from 'react-native';

import { hojeEmBrasilia } from '../../dominio/agendaPresencial';
import { COR_DOS_ANIVERSARIOS, fundoDoBloco } from '../../dominio/agendaItem';
import { limiteDoCartaoDeAniversarios, linkDeParabensNoWhatsApp, MOTIVO_SEM_TELEFONE_PARA_PARABENS, quandoDoAniversario } from '../../dominio/aniversariosDoInicio';
import type { Aniversariante } from '../../dominio/aniversariosDosAlunos';
import { descricaoDaJanela, fraseSemAniversarios, restantes } from '../../dominio/aniversariosDosAlunos';
import type { TamanhoDoBloco } from '../../dominio/painelBlocos';
import { useTema } from '../../tema/TemaProvider';
import { ALVO_TOQUE, espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Folha } from '../../ui/Folha';
import { IniciaisDePerfil } from '../../ui/FotoDePerfil';
import { iconeWhatsApp } from '../../ui/IconeWhatsApp';
import { Selo } from '../../ui/Selo';
import { propsDeLink } from '../../ui/propsDeLink';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';
import { useAviso } from '../../ui/Aviso';
import { useCorDaAgenda } from '../agenda/itemDaAgenda';

export type ItemDoAniversario = Aniversariante<{ alunoId: string; nome: string; dia: number; mes: number; telefone?: string | null }>;

/**
 * Corpo do bloco "Aniversários" do Início (o título, o tamanho e as opções ficam na faixa do bloco, fora daqui): cada linha
 * com as iniciais, o nome e, embaixo, "Hoje" (selo com o bolo, na cor dos Aniversários da Agenda), "Amanhã" ou "Em 2 dias ·
 * ter. 08/12", na ordem de `aniversariantesDosProximosDias`. Pequeno mostra até 3, Médio 5 e Grande 10; o "Ver todos (N)"
 * abre a lista inteira numa `Folha`, com a mesma linha. Tocar na linha abre a ficha; o "Dar parabéns" ao lado abre o WhatsApp com a mensagem pronta (sem telefone, desabilitado
 * com o motivo). Nunca a idade nem o ano (D1 de
 * `docs/planos/aniversarios.md`). Sem ninguém na janela, uma linha diz isso. A altura é a do conteúdo (`BlocoDoPainel`).
 */
export function BlocoAniversarios({ aniversariantes, tamanho, dias, aoAbrirFicha, hoje = hojeEmBrasilia() }: {
  aniversariantes: readonly ItemDoAniversario[];
  tamanho: TamanhoDoBloco;
  dias: number;
  aoAbrirFicha: (alunoId: string) => void;
  /** "aaaa-mm-dd" de Brasília; padrão, o de agora. */
  hoje?: string;
}) {
  const [folhaAberta, setFolhaAberta] = useState(false);
  if (!aniversariantes.length) return <Texto variante="suave">{fraseSemAniversarios(dias)}</Texto>;
  const limite = limiteDoCartaoDeAniversarios(tamanho);
  const total = aniversariantes.length;
  return (
    <View style={estilos.corpo}>
      <ListaDeAniversarios itens={aniversariantes.slice(0, limite)} hoje={hoje} aoAbrir={aoAbrirFicha} />
      {restantes(total, limite) ? (
        <Botao tipo="fantasma" rotulo={`Ver todos (${total})`} rotuloAcessivel={`Ver todos os ${total} aniversários`}
          aoTocar={() => setFolhaAberta(true)} style={estilos.verTodos} />
      ) : null}
      <Folha visivel={folhaAberta} titulo="Aniversários" aoFechar={() => setFolhaAberta(false)}>
        <View style={estilos.corpo}>
          <Texto variante="suave" numerico>{`${total} aniversários · ${descricaoDaJanela(dias)}`}</Texto>
          <ListaDeAniversarios itens={aniversariantes} hoje={hoje} aoAbrir={(id) => { setFolhaAberta(false); aoAbrirFicha(id); }} />
        </View>
      </Folha>
    </View>
  );
}

function ListaDeAniversarios({ itens, hoje, aoAbrir }: { itens: readonly ItemDoAniversario[]; hoje: string; aoAbrir: (alunoId: string) => void }) {
  const { cores } = useTema();
  const faixa = useCorDaAgenda()(COR_DOS_ANIVERSARIOS);
  const { avisar } = useAviso();
  return (
    <View role="list">
      {itens.map((a, i) => {
        const quando = quandoDoAniversario(a.diasAte, hoje);
        const link = linkDeParabensNoWhatsApp(a.nome, a.telefone);
        return (
          <View key={a.alunoId} role="listitem" style={[estilos.item, i ? [estilos.divisoria, { borderColor: cores.divisor }] : null]}>
            {/* Link de verdade na web (nova guia, botão do meio), como as linhas das Folhas do Início. */}
            <Pressable accessibilityRole="link" accessibilityLabel={`${a.nome}, ${quando.falado}`} accessibilityHint="Abre a ficha do aluno"
              {...propsDeLink(`/treinador/alunos/${a.alunoId}`, () => aoAbrir(a.alunoId))}
              style={(e) => [estilos.linha, estilos.linhaFlex, { backgroundColor: sobre(e) ? cores.sobre : 'transparent' }]}>
              <IniciaisDePerfil nome={a.nome} tamanho={36} />
              <View style={estilos.textos}>
                <Texto variante="bloco" numberOfLines={1}>{a.nome}</Texto>
                {/* Hoje: o selo dos Aniversários da Agenda (bolo na cor da categoria, texto na cor do texto). */}
                {quando.ehHoje ? (
                  <View style={estilos.selo}>
                    <Selo texto={quando.texto} Icone={Cake} corDoIcone={faixa} categoria={{ cor: cores.texto, fundo: fundoDoBloco(faixa, cores.superficie, true) }} />
                  </View>
                ) : <Texto variante="suave" numberOfLines={1}>{quando.texto}</Texto>}
              </View>
              <ChevronRight size={16} color={cores.textoSuave} aria-hidden />
            </Pressable>
            {/* Irmão do link, nunca dentro dele: dois alvos de toque aninhados não valem. */}
            <Botao tipo="secundario" tamanho="pequeno" rotulo="Dar parabéns" rotuloAcessivel={`Dar parabéns para ${a.nome}`}
              Icone={iconeWhatsApp(!!link)} desabilitado={!link} motivo={MOTIVO_SEM_TELEFONE_PARA_PARABENS}
              aoTocar={() => { if (link) Linking.openURL(link).catch(() => avisar('Não foi possível abrir o WhatsApp.', 'perigo')); }} />
          </View>
        );
      })}
    </View>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(1) },
  divisoria: { borderTopWidth: 1 },
  item: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.5) },
  linhaFlex: { flex: 1, minWidth: 0 },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.25), minHeight: ALVO_TOQUE, paddingVertical: espaco(1), paddingHorizontal: espaco(0.5), borderRadius: 8 },
  textos: { flex: 1, minWidth: 0, gap: 2 },
  selo: { alignSelf: 'flex-start' },
  // O texto do botão fantasma (recuo de 16) alinhado às iniciais (recuo de 4 da linha).
  verTodos: { alignSelf: 'flex-start', marginLeft: espaco(0.5) - espaco(2) },
});
