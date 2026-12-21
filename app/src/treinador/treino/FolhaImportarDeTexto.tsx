import { CalendarDays, ClipboardPaste, Dumbbell, Layers } from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, ConteudoTreino, Sessao } from '../../api/tipos';
import {
  chaveDeNome, descreverSeries, lerTreinoDeTexto, modoDeTrazer, textoDoResumo, type ExercicioDaBibliotecaParaTexto,
} from '../../dominio/importarTreinoDeTexto';
import { espaco } from '../../tema/tokens';
import { Botao } from '../../ui/Botao';
import { Campo } from '../../ui/Campo';
import { Interruptor } from '../../ui/Campos';
import { Alerta } from '../../ui/Estados';
import { Folha } from '../../ui/Folha';
import { ListaComIcones } from '../../ui/ListaComIcones';
import { Selo } from '../../ui/Selo';
import { Texto } from '../../ui/Texto';
import { useDicionarioDoColar } from '../importacao/useDicionarioDoColar';
import { FolhaBiblioteca } from './FolhaBiblioteca';

/** O ÚNICO exercício da biblioteca com o nome ensinado (o que mudou de nome ou se repete não vira vínculo). */
const exercicioUnicoPeloNome = (nome: string, biblioteca: readonly ExercicioDaBibliotecaParaTexto[]) => {
  const iguais = biblioteca.filter((e) => chaveDeNome(e.nome) === chaveDeNome(nome));
  return iguais.length === 1 ? iguais[0] : undefined;
};

/** Tamanho máximo do texto colado (um PDF de treino cabe com folga; acima disso é o arquivo errado). */
export const LIMITE_DO_TEXTO_COLADO = 30000;

const EXEMPLO = 'TREINO A - PEITO E OMBRO\n\nSupino inclinado máquina\n2x3 a 5 - FS\n1x8 - WS\n1x8 a 12 - Back off\n\nTreino B\n1. Puxada frontal - 2x4 a 6 FS + 2x6 a 8 WS - 90s';

/**
 * Colar treino (A02): o treinador cola o texto copiado de um PDF, Google Docs, Word ou WhatsApp e vê, na hora, o que o
 * sistema entendeu (divisões, exercícios e séries). "Trazer para o editor" só mexe no rascunho do editor (que tem
 * "Desfazer" e só salva quando o treinador mandar); nada é gravado aqui. O texto fica só nesta tela: nem em log nem no aparelho.
 */
export function FolhaImportarDeTexto({
  conteudo,
  config,
  biblioteca,
  bibliotecaCarregando = false,
  bibliotecaIndisponivel = false,
  unica = false,
  aoFechar,
  aoTrazer,
}: {
  conteudo: ConteudoTreino;
  config: Configuracao;
  biblioteca: readonly ExercicioDaBibliotecaParaTexto[];
  bibliotecaCarregando?: boolean;
  bibliotecaIndisponivel?: boolean;
  /** Dia de treino (uma sessão só): vale a primeira divisão e ela troca a do plano. */
  unica?: boolean;
  aoFechar: () => void;
  aoTrazer: (sessoes: Sessao[]) => void;
}) {
  const [texto, setTexto] = useState('');
  // O dicionário da consultoria (A1, 21/12): o termo que ela já ensinou liga sozinho; o "Corrigir" de um exercício sem vínculo ensina.
  const dicionario = useDicionarioDoColar('EXERCICIO', chaveDeNome, biblioteca, exercicioUnicoPeloNome);
  const [corrigindo, setCorrigindo] = useState<string | null>(null);
  const leitura = useMemo(() => lerTreinoDeTexto(texto, config, biblioteca, dicionario.dicionario), [texto, config, biblioteca, dicionario.dicionario]);
  const sessoes = unica ? leitura.sessoes.slice(0, 1) : leitura.sessoes;
  const divisoes = unica ? leitura.divisoes.slice(0, 1) : leitura.divisoes;
  const sobraram = unica ? leitura.divisoes.length - divisoes.length : 0;
  const temTexto = texto.trim().length > 0;
  const comExercicio = leitura.resumo.exercicios > 0;
  const substitui = unica ? conteudo.sessoes.some((s) => s.exercicios.length > 0) : modoDeTrazer(conteudo) === 'SUBSTITUIR';
  const rotulo = unica ? (substitui ? 'Trocar o dia de treino' : 'Trazer para o editor') : modoDeTrazer(conteudo) === 'SUBSTITUIR' ? 'Trazer para o editor' : 'Adicionar ao plano';
  const resumo = textoDoResumo({
    ...leitura.resumo,
    divisoes: sessoes.length,
    exercicios: divisoes.reduce((s, d) => s + d.itens.length, 0),
    series: divisoes.reduce((s, d) => s + d.itens.reduce((x, i) => x + i.plano.series.length, 0), 0),
  });

  return (
    <Folha
      visivel
      titulo="Colar treino (Docs / PDF)"
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo={rotulo} aoTocar={() => { aoTrazer(sessoes); dicionario.ensinarCorrecoes(); }} desabilitado={!comExercicio} motivo={temTexto ? 'Nenhum exercício foi reconhecido neste texto.' : 'Cole o texto do treino primeiro.'} />
        </>
      }>
      <ListaComIcones itens={[
        { icone: ClipboardPaste, texto: 'Copie o treino do PDF, do Google Docs, do Word ou do WhatsApp e cole aqui.' },
        { icone: Layers, texto: 'Reconhecemos divisões (Treino A, Dia 1, Push...).' },
        { icone: Dumbbell, texto: 'Reconhecemos exercícios e séries como “2x4 a 6 - FS”.' },
        ...(unica ? [{ icone: CalendarDays, texto: 'Este é um dia de treino: vale só a primeira divisão.' }] : []),
      ]} />
      <Campo
        rotulo="Texto do treino"
        valor={texto}
        aoMudar={setTexto}
        linhas={10}
        maxLength={LIMITE_DO_TEXTO_COLADO}
        placeholder={EXEMPLO}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {bibliotecaIndisponivel ? (
        <Alerta tom="atencao" texto="Sem acesso à biblioteca de exercícios: os exercícios entram só com o nome, sem vínculo." />
      ) : bibliotecaCarregando ? (
        <Texto variante="suave">Carregando a biblioteca de exercícios para ligar os nomes…</Texto>
      ) : null}
      {temTexto ? (
        <View style={estilos.bloco} testID="resumo-do-texto" accessibilityLiveRegion="polite">
          <Texto variante="bloco" nivel={2}>{comExercicio ? resumo : 'Nada reconhecido ainda'}</Texto>
          {comExercicio ? (
            <Texto variante="suave">
              {leitura.resumo.semBiblioteca > 0
                ? `${leitura.resumo.semBiblioteca} sem vínculo com a biblioteca: vão com o nome do texto, e você pode trocar no editor.`
                : 'Todos os exercícios foram ligados à biblioteca.'}
              {leitura.resumo.semSeries > 0 ? ` ${leitura.resumo.semSeries} ficou sem séries.` : ''}
            </Texto>
          ) : <Texto variante="suave">Ponha o nome do exercício numa linha e as séries nas seguintes, ou tudo na mesma linha (ex.: “Supino - 3x8 a 10 - WS”).</Texto>}
        </View>
      ) : null}
      {leitura.avisos.map((a) => <Alerta key={a} tom="atencao" texto={a} />)}
      {sobraram > 0 ? <Alerta tom="atencao" texto={`Dia de treino tem uma sessão só: ${sobraram === 1 ? 'a outra divisão ficou' : `as outras ${sobraram} divisões ficaram`} de fora.`} /> : null}
      {divisoes.map((d) => (
        <View key={d.sessao.uid} style={estilos.divisao} testID="divisao-lida">
          <Texto variante="bloco" nivel={3}>{d.sessao.nome}</Texto>
          {d.itens.map((i) => (
            <View key={i.plano.uid} style={estilos.exercicio} testID="exercicio-lido">
              <View style={estilos.linha}>
                <Texto style={estilos.nome}>{i.plano.nome}{i.grupoMuscular ? ` · ${i.grupoMuscular}` : ''}</Texto>
                {i.vinculado ? null : <Selo texto="Sem vínculo" tipo="neutro" />}
                {i.vinculado || biblioteca.length === 0 ? null : (
                  <Botao rotulo="Corrigir" rotuloAcessivel={`Corrigir ${i.digitado}`} tipo="secundario" tamanho="pequeno" aoTocar={() => setCorrigindo(i.digitado)} />
                )}
              </View>
              <Texto variante="suave">{descreverSeries(i.plano.series, config)}</Texto>
            </View>
          ))}
        </View>
      ))}
      {dicionario.corrigiu && dicionario.podeEnsinar ? (
        <Interruptor rotulo="Lembrar para as próximas vezes" valor={dicionario.lembrar} aoMudar={dicionario.setLembrar}
          ajuda="A consultoria passa a reconhecer esses termos no Colar e na importação assistida." />
      ) : null}
      {leitura.ignoradas.length ? (
        <View style={estilos.bloco}>
          <Texto variante="suave">Linhas que não viraram nada: {leitura.ignoradas.map((l) => `“${l}”`).join(', ')}.</Texto>
        </View>
      ) : null}
      {corrigindo !== null ? (
        <FolhaBiblioteca visivel buscaInicial={corrigindo} aoFechar={() => setCorrigindo(null)}
          aoEscolher={([escolhido]) => { if (escolhido && 'id' in escolhido) dicionario.corrigir(corrigindo, escolhido); setCorrigindo(null); }} />
      ) : null}
    </Folha>
  );
}

const estilos = StyleSheet.create({
  bloco: { gap: 4 },
  divisao: { gap: espaco(1) },
  exercicio: { gap: 2, paddingLeft: espaco(1) },
  linha: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: espaco(1) },
  nome: { flexShrink: 1 },
});
