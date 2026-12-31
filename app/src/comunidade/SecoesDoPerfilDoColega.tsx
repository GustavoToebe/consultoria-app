import { ChevronDown, ChevronUp, Medal } from 'lucide-react-native';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { ConquistaDoColega, ConquistaRecente, DestaqueDoColega, MedalhaDoCampeonato, PerfilDaComunidade, RecordeDoColega } from '../api/comunidadeTipos';
import { CATEGORIAS } from '../dominio/campeonatoDeMarca';
import { dataParaTela } from '../dominio/formatos';
import { nomeDaPatente } from '../dominio/gamificacao';
import { gradeDaAtividade, numerosDoPerfil } from '../dominio/perfilDoColega';
import { textoDaCarga } from '../dominio/unidadeDeCarga';
import { useTema } from '../tema/TemaProvider';
import { espaco, fontes, RAIO } from '../tema/tokens';
import { Botao } from '../ui/Botao';
import { Emblema } from '../ui/Emblema';
import { LinhaDeAcoes } from '../ui/LinhaDeAcoes';
import { Patente } from '../ui/Patente';
import { Texto } from '../ui/Texto';
import { useUnidadeDeCarga } from '../ui/unidadeDeCargaEmUso';

// Blocos do perfil do colega abaixo da capa. A cor do colega (`tom`) só pinta borda e o quadradinho do dia treinado
// (marcador ≥ 3:1, `ui/contrasteDasPecas.test.ts`); todo texto fica em `texto`/`textoSuave`, porque o laranja do claro não
// passa 4,5:1 como texto. Os emblemas têm a cor da raridade (`ui/Emblema`), a mesma para todos.

function Secao({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <View style={estilos.secao}>
      <Texto variante="secao" nivel={3}>{titulo}</Texto>
      {children}
    </View>
  );
}

/** XP do período, semanas seguidas e treinos, lado a lado; o que a API não mandou não aparece. */
export function NumerosDoPerfil({ perfil }: { perfil: Parameters<typeof numerosDoPerfil>[0] }) {
  const { cores } = useTema();
  const numeros = numerosDoPerfil(perfil);
  if (!numeros.length) return null;
  return (
    <View role="list" aria-label="Números do perfil" style={[estilos.numeros, { borderTopColor: cores.divisor }]}>
      {numeros.map((n) => (
        <View key={n.rotulo} role="listitem" style={estilos.numero}>
          <Texto numerico style={estilos.valor}>{n.valor}</Texto>
          <Texto variante="pequeno">{n.rotulo}</Texto>
        </View>
      ))}
    </View>
  );
}

/** O elo final de cada temporada que passou, da mais nova para a mais antiga, sem XP. Sem nenhuma, o bloco não aparece. */
export function RanksDasTemporadas({ temporadas, estilo }: { temporadas: NonNullable<PerfilDaComunidade['temporadas']>; estilo: PerfilDaComunidade['estiloDoElo'] }) {
  const { cores } = useTema();
  if (!temporadas.length) return null;
  return (
    <Secao titulo="Temporadas">
      <View style={estilos.grade}>
        {temporadas.map((t) => (
          <View key={t.codigo} accessible style={[estilos.temporada, { backgroundColor: cores.superficie2 }]}>
            <Patente patente={t.rank} estilo={estilo} tamanho={40} />
            <View style={estilos.encolher}>
              <Texto style={estilos.forte}>{nomeDaPatente(t.rank)}</Texto>
              <Texto variante="pequeno">{t.nome}</Texto>
            </View>
          </View>
        ))}
      </View>
    </Secao>
  );
}

/** Até 4 conquistas que o colega escolheu mostrar, maiores, com a borda na cor dele. Sem destaque, o bloco não aparece. */
export function Destaques({ destaques, tom }: { destaques: readonly DestaqueDoColega[]; tom: string }) {
  const { cores } = useTema();
  if (!destaques.length) return null;
  return (
    <Secao titulo="Destaques">
      <View style={estilos.grade}>
        {destaques.map((d) => (
          <View key={d.tipo} style={[estilos.destaque, { backgroundColor: cores.superficie2, borderColor: tom }]}>
            <Emblema face={d} tamanho={64} />
            <Texto variante="bloco" style={estilos.centro}>{d.titulo}</Texto>
          </View>
        ))}
      </View>
    </Secao>
  );
}

/** Medalhas de campeonato (1º a 3º lugar), que ficam para sempre. A colocação é dita em texto; sem medalha, o bloco não aparece. */
export function Medalhas({ medalhas }: { medalhas: readonly MedalhaDoCampeonato[] }) {
  const { cores } = useTema();
  if (!medalhas.length) return null;
  return (
    <Secao titulo="Medalhas de campeonato">
      <View style={estilos.linhas}>
        {medalhas.map((m, i) => (
          <View key={`${m.titulo}:${m.data}:${m.categoria}:${i}`} style={[estilos.linhaDaLista, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
            <Medal size={24} color={cores.conquista} aria-hidden />
            <View style={estilos.encolher}>
              <Texto variante="bloco">{`${m.posicao}º lugar · ${m.titulo}`}</Texto>
              {m.categoria === 'GERAL' ? null : <Texto variante="pequeno">{CATEGORIAS[m.categoria]}</Texto>}
            </View>
            <Texto variante="suave" numerico>{dataParaTela(m.data)}</Texto>
          </View>
        ))}
      </View>
    </Secao>
  );
}

const SEMANA = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S'];
const DIA = 30;

/**
 * Últimos 30 dias num mini calendário de domingo a sábado: dia com treino é o quadrado cheio na cor do colega, sem treino só
 * o contorno, e hoje ganha um anel. A frase acima diz o número de dias e o período (é ela que o leitor de tela lê; a grade é
 * desenho). Depois, as últimas conquistas com o dia, nunca a hora.
 */
export function AtividadeRecente({ dias, conquistas, hoje, tom }: {
  dias: readonly string[]; conquistas: readonly ConquistaRecente[]; hoje: string; tom: string;
}) {
  const { cores } = useTema();
  const grade = gradeDaAtividade(dias, hoje);
  const quadrado = (cheio: boolean) => [estilos.dia, cheio ? { backgroundColor: tom, borderColor: tom } : { borderColor: cores.borda }];
  return (
    <Secao titulo="Atividade recente">
      <Texto numerico>{grade.resumo}</Texto>
      <View aria-hidden accessible={false} importantForAccessibility="no-hide-descendants" style={estilos.calendario}>
        <View style={estilos.semana}>
          {SEMANA.map((d, i) => <Texto key={i} variante="pequeno" style={estilos.letraDoDia}>{d}</Texto>)}
        </View>
        {grade.semanas.map((semana, s) => (
          <View key={s} style={estilos.semana}>
            {semana.map((dia, i) => (
              <View key={i} style={[estilos.casa, dia?.hoje && { borderColor: cores.texto }]}>
                {dia ? <View testID={dia.treinou ? 'dia-treinado' : 'dia-sem-treino'} style={quadrado(dia.treinou)} /> : null}
              </View>
            ))}
          </View>
        ))}
        <View style={estilos.legenda}>
          <View style={estilos.itemDaLegenda}><View style={[quadrado(true), estilos.miniatura]} /><Texto variante="pequeno">Treinou</Texto></View>
          <View style={estilos.itemDaLegenda}><View style={[quadrado(false), estilos.miniatura]} /><Texto variante="pequeno">Sem treino</Texto></View>
          <View style={estilos.itemDaLegenda}><View style={[estilos.miniatura, estilos.anelDeHoje, { borderColor: cores.texto }]} /><Texto variante="pequeno">Hoje</Texto></View>
        </View>
      </View>

      <Texto variante="rotulo" style={estilos.subtitulo}>Últimas conquistas</Texto>
      {conquistas.length ? (
        <View style={estilos.linhas}>
          {conquistas.map((c, i) => (
            <View key={`${c.tipo}:${c.data}`} style={[estilos.linhaDaLista, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
              <Emblema face={c} tamanho={32} />
              <Texto style={estilos.encolher}>{c.titulo}</Texto>
              <Texto variante="suave" numerico>{dataParaTela(c.data)}</Texto>
            </View>
          ))}
        </View>
      ) : <Texto variante="suave">Nenhuma conquista nos últimos dias.</Texto>}
    </Secao>
  );
}

/** Todas as conquistas (insígnias), chaveadas por `tipo`: o colega recebe sem id e sem data, e a tela nunca mostra a hora. */
export function Insignias({ conquistas }: { conquistas: readonly ConquistaDoColega[] }) {
  const { cores } = useTema();
  return (
    <Secao titulo="Insígnias">
      {conquistas.length ? (
        <View style={estilos.grade}>
          {conquistas.map((c) => (
            <View key={c.tipo} style={[estilos.insignia, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
              <Emblema face={c} tamanho={56} />
              <Texto variante="bloco" style={estilos.centro}>{c.titulo}</Texto>
              <Texto variante="suave" style={estilos.centro}>{c.descricao}</Texto>
            </View>
          ))}
        </View>
      ) : <Texto variante="suave">Nenhuma conquista por enquanto.</Texto>}
    </Secao>
  );
}

/**
 * Os até 3 recordes em destaque e, em "Ver todos os recordes", a maior carga de cada exercício. Na unidade de quem vê (a API
 * manda kg). Nunca data, série nem treino.
 */
export function MaisFortes({ maisFortes, recordes }: { maisFortes: readonly RecordeDoColega[]; recordes: readonly RecordeDoColega[] }) {
  const [todos, setTodos] = useState(false);
  return (
    <Secao titulo="Mais fortes">
      {maisFortes.length ? <LinhasDeRecorde recordes={maisFortes} grande /> : <Texto variante="suave">Nenhum recorde de carga ainda.</Texto>}
      {recordes.length > maisFortes.length ? (
        <LinhaDeAcoes>
          <Botao rotulo={todos ? 'Ocultar os outros recordes' : `Ver todos os recordes (${recordes.length})`} tipo="secundario" Icone={todos ? ChevronUp : ChevronDown}
            aoTocar={() => setTodos(!todos)} />
        </LinhaDeAcoes>
      ) : null}
      {todos ? (
        <>
          <Texto variante="suave">A maior carga de cada exercício.</Texto>
          <LinhasDeRecorde recordes={recordes} />
        </>
      ) : null}
    </Secao>
  );
}

function LinhasDeRecorde({ recordes, grande = false }: { recordes: readonly RecordeDoColega[]; grande?: boolean }) {
  const { cores } = useTema();
  const unidade = useUnidadeDeCarga();
  return (
    <View style={[estilos.linhas, estilos.caixa, { backgroundColor: cores.superficie2, borderColor: cores.borda }]}>
      {recordes.map((r, i) => (
        <View key={`${r.exercicio}:${i}`} style={[estilos.linhaDaLista, estilos.recuo, i > 0 && { borderTopWidth: 1, borderTopColor: cores.divisor }]}>
          <Texto style={[estilos.encolher, grande && estilos.forte]}>{r.exercicio}</Texto>
          <Texto variante="bloco" numerico style={grande ? estilos.valor : null}>{textoDaCarga(r.carga, unidade)}</Texto>
        </View>
      ))}
    </View>
  );
}

const estilos = StyleSheet.create({
  secao: { gap: espaco(1) },
  numeros: { flexDirection: 'row', gap: espaco(2), borderTopWidth: 1, paddingTop: espaco(2) },
  numero: { flex: 1, minWidth: 0 },
  valor: { fontFamily: fontes.semi, fontSize: 24, lineHeight: 30 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1.5) },
  temporada: { flexGrow: 1, flexBasis: 200, flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), borderRadius: RAIO, padding: espaco(1.5) },
  forte: { fontFamily: fontes.semi },
  destaque: { flexGrow: 1, flexBasis: 120, alignItems: 'center', gap: espaco(1), borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  insignia: { flexGrow: 1, flexBasis: 150, alignItems: 'center', gap: espaco(0.5), borderWidth: 1, borderRadius: RAIO, padding: espaco(2) },
  centro: { textAlign: 'center' },
  calendario: { gap: 4, alignSelf: 'flex-start' },
  semana: { flexDirection: 'row', gap: 4 },
  letraDoDia: { width: DIA + 4, textAlign: 'center' },
  // A casa tem 2 px a mais de cada lado para o anel de hoje não mexer no tamanho do quadrado.
  casa: { width: DIA + 4, height: DIA + 4, borderRadius: 8, borderWidth: 2, borderColor: 'transparent', alignItems: 'center', justifyContent: 'center' },
  dia: { width: DIA - 4, height: DIA - 4, borderRadius: 5, borderWidth: 1.5 },
  legenda: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(2), marginTop: espaco(0.5) },
  itemDaLegenda: { flexDirection: 'row', alignItems: 'center', gap: espaco(0.75) },
  miniatura: { width: 14, height: 14, borderRadius: 3 },
  anelDeHoje: { borderWidth: 2 },
  subtitulo: { marginTop: espaco(1.5) },
  linhas: { gap: 0 },
  caixa: { borderWidth: 1, borderRadius: RAIO },
  linhaDaLista: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), paddingVertical: espaco(1.25) },
  recuo: { paddingHorizontal: espaco(2) },
  encolher: { flex: 1, minWidth: 0 },
});
