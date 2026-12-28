import { router, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useRef } from 'react';
import { Pressable, StyleSheet, View, type TextInput } from 'react-native';

import type { PatenteDasRegras } from '../../api/gamificacaoTipos';
import {
  ALUNOS_POR_PAGINA, colunasDosAlunos, falaDoAluno, maisPertoDaPatente, ordensNaPatente, type AlunoNoDegrau, type FiltroNaPatente,
} from '../../dominio/alunosDaPatente';
import { textoDosAlunos } from '../../dominio/explicacaoDaGamificacao';
import { paginar, textoDaPagina } from '../../dominio/paginacao';
import { escalar } from '../../dominio/preferencias';
import { useTema } from '../../tema/TemaProvider';
import { espaco, fontes, RAIO_CONTROLE } from '../../tema/tokens';
import { BarraProgresso } from '../../ui/BarraProgresso';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { EscolhaSuspensa } from '../../ui/EscolhaSuspensa';
import { LinkTexto } from '../../ui/LinkTexto';
import { InicioDaPaginacao, Paginacao } from '../../ui/Paginacao';
import { Patente } from '../../ui/Patente';
import { propsDeLink } from '../../ui/propsDeLink';
import { Selo } from '../../ui/Selo';
import { sobre } from '../../ui/sobre';
import { Texto } from '../../ui/Texto';

/** Larguras no tamanho de texto padrão: do cartão, para o topo numa linha; e da coluna, para o progresso ao lado do nome. */
const TOPO_EM_LINHA = 560;
const PROGRESSO_AO_LADO = 440;
/** Altura de cada aluno: fixa por arranjo, para a última página guardar a altura de uma cheia sem medir nada. */
const ALTURA = { aoLado: 52, embaixo: 72 };
const ALVO = 'alunos-da-patente';

const fichaDe = (id: string) => `/treinador/alunos/${id}` as Href;

export interface FiltroComPagina extends FiltroNaPatente { pagina: number }

interface Props {
  nome: string;
  /** Já filtrados e em ordem. */
  alunos: readonly AlunoNoDegrau[];
  temParaOndeSubir: boolean;
  /** Largura do corpo do cartão. */
  largura: number;
  filtro: FiltroComPagina;
  /** Mudar divisão, busca ou ordem volta para a página 1 (quem guarda o filtro cuida). */
  aoMudar: (parte: Partial<FiltroComPagina>) => void;
  /** Nome da divisão escolhida, para o vazio. */
  divisao: string | null;
}

export function AlunosDaPatente({ nome, alunos, temParaOndeSubir, largura, filtro, aoMudar, divisao }: Props) {
  const { fatorTexto } = useTema();
  const campo = useRef<TextInput>(null);
  const emLinha = largura >= TOPO_EM_LINHA * fatorTexto;
  const colunas = colunasDosAlunos(largura / fatorTexto);
  const aoLado = largura / colunas >= PROGRESSO_AO_LADO * fatorTexto;
  const altura = escalar(aoLado ? ALTURA.aoLado : ALTURA.embaixo, fatorTexto);
  const p = paginar(alunos.length, filtro.pagina, ALUNOS_POR_PAGINA);

  const total = <Texto numerico accessibilityLiveRegion="polite" style={estilos.semi}>{textoDosAlunos(alunos.length)}</Texto>;
  const busca = (
    <View style={estilos.cresce}>
      <Campo ref={campo} rotulo="Buscar aluno pelo nome" rotuloOculto placeholder="Buscar pelo nome" valor={filtro.busca} aoMudar={(texto) => aoMudar({ busca: texto })}
        autoCorrect={false} autoComplete="off" returnKeyType="search" maxLength={100} />
    </View>
  );
  const ordem = (
    <EscolhaSuspensa rotulo="Ordem" rotuloFora semBusca valor={filtro.ordem} opcoes={ordensNaPatente(temParaOndeSubir)} aoMudar={(valor) => aoMudar({ ordem: valor })}
      style={{ width: escalar(192, fatorTexto) }} />
  );

  const vazio = filtro.busca.trim() ? (
    <View style={estilos.vazio}>
      <Texto cor="suave">{`Nenhum aluno com esse nome ${divisao ? `em ${divisao}` : 'nesta patente'}.`}</Texto>
      {/* O botão some ao limpar: o foco volta ao campo. */}
      <Botao rotulo="Limpar busca" tipo="secundario" aoTocar={() => { aoMudar({ busca: '' }); campo.current?.focus(); }} />
    </View>
  ) : <Texto cor="suave">{`Ninguém em ${divisao ?? nome} agora.`}</Texto>;

  return (
    <View style={estilos.bloco}>
      {emLinha
        ? <View style={estilos.topo}>{total}{busca}{ordem}</View>
        : <View style={estilos.topoEmpilhado}><View style={[estilos.topo, estilos.pontas]}>{total}{ordem}</View>{busca}</View>}
      {alunos.length ? (
        <InicioDaPaginacao chave={ALVO} texto={p.totalDePaginas > 1 ? `Alunos em ${divisao ?? nome}, ${textoDaPagina(p).toLowerCase()}` : null}>
          <View role="list" aria-label="Alunos nesta patente" testID="alunos-da-patente"
            style={[estilos.lista, p.totalDePaginas > 1 ? { minHeight: Math.ceil(ALUNOS_POR_PAGINA / colunas) * altura } : null]}>
            {alunos.slice(p.inicio, p.fim).map((a) => (
              <View key={a.id} role="listitem" style={[estilos.celula, { width: `${100 / colunas}%` }]}>
                <LinhaDoAluno aluno={a} aoLado={aoLado} altura={altura} />
              </View>
            ))}
          </View>
        </InicioDaPaginacao>
      ) : vazio}
      <Paginacao total={alunos.length} pagina={filtro.pagina} aoMudar={(pagina) => aoMudar({ pagina })} tamanho={ALUNOS_POR_PAGINA} rotulo="Paginação dos alunos da patente" alvo={ALVO} />
    </View>
  );
}

function LinhaDoAluno({ aluno: a, aoLado, altura }: { aluno: AlunoNoDegrau; aoLado: boolean; altura: number }) {
  const { cores, fatorTexto } = useTema();
  const ficha = fichaDe(a.id);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={falaDoAluno(a)} {...propsDeLink(ficha, () => router.push(ficha))}
      style={(estado) => [estilos.linha, { minHeight: altura, backgroundColor: sobre(estado) ? cores.sobre : 'transparent' }]}>
      <Patente patente={a.degrau} tamanho={28} />
      <View style={[estilos.dados, aoLado ? estilos.dadosAoLado : null]}>
        <View style={[estilos.nome, aoLado ? estilos.cresce : null]}>
          <Texto numberOfLines={1} style={[estilos.semi, estilos.encolhe]}>{a.nome}</Texto>
          {a.quaseLa ? <View style={estilos.inteiro}><Selo texto="Quase lá" pilula /></View> : null}
        </View>
        <View style={[estilos.progresso, aoLado ? { width: escalar(200, fatorTexto) } : null]}>
          {/* O nome do link já diz quanto falta; na Lenda não há barra. */}
          {a.faltam === null ? null : <View aria-hidden><BarraProgresso feitas={a.feito} total={a.total} cor={cores.conquista} trilho={cores.faixaForte} /></View>}
          <Texto variante="pequeno" numerico>{a.progresso}</Texto>
        </View>
      </View>
      <ChevronRight size={18} color={cores.textoSuave} aria-hidden />
    </Pressable>
  );
}

/** Patente sem ninguém: diz quem está mais perto de chegar, quando há alguém abaixo. */
export function PatenteSemAlunos({ patentes, codigo }: { patentes: readonly PatenteDasRegras[]; codigo: PatenteDasRegras['codigo'] }) {
  const perto = maisPertoDaPatente(patentes, codigo);
  return (
    <View>
      <Texto cor="suave">Ninguém chegou aqui ainda.</Texto>
      {perto ? (
        <View style={estilos.maisPerto}>
          <Texto cor="suave">{'O mais perto é '}</Texto>
          <LinkTexto href={fichaDe(perto.id)} texto={perto.primeiroNome} />
          <Texto cor="suave" numerico>{`: faltam ${perto.faltam}.`}</Texto>
        </View>
      ) : null}
    </View>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: espaco(1.5) },
  topo: { flexDirection: 'row', alignItems: 'center', gap: espaco(2) },
  topoEmpilhado: { gap: espaco(1) },
  pontas: { justifyContent: 'space-between' },
  semi: { fontFamily: fontes.semi },
  cresce: { flex: 1, minWidth: 0 },
  encolhe: { flexShrink: 1 },
  inteiro: { flexShrink: 0 },
  vazio: { alignItems: 'flex-start', gap: espaco(1) },
  // Colunas em porcentagem com o vão por dentro: a largura é sempre igual e a linha incompleta não estica.
  lista: { flexDirection: 'row', flexWrap: 'wrap', alignContent: 'flex-start', marginHorizontal: -espaco(1) },
  celula: { paddingHorizontal: espaco(0.5) },
  linha: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingHorizontal: espaco(0.5), paddingVertical: espaco(1), borderRadius: RAIO_CONTROLE },
  dados: { flex: 1, minWidth: 0, gap: espaco(0.5) },
  dadosAoLado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5) },
  nome: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), minWidth: 0 },
  progresso: { gap: espaco(0.5) },
  maisPerto: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
});
