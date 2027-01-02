import { CircleAlert, ListPlus, ListX, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { Configuracao, ConteudoTreino, Serie, Sessao } from '../../api/tipos';
import { exerciciosForaDaBiblioteca } from '../../dominio/adicionarNaBiblioteca';
import { RecusaDaLeitura } from '../../dominio/arquivoNoEditor';
import {
  conferirTreino, FORA_DA_BIBLIOTECA, ligarExercicio, seriesDoTexto, sessoesConferidas, treinoDaProposta, treinoDoTexto, trocarSeries, usarSoAqui, type TreinoLido,
} from '../../dominio/conferirTreino';
import {
  chaveDeNome, EXERCICIOS_POR_SESSAO, lerTreinoDeTexto, modoDeTrazer, procuradorDeExercicio, textoDoResumo, type ExercicioDaBibliotecaParaTexto,
} from '../../dominio/importarTreinoDeTexto';
import { avisoSemLigacao } from '../../dominio/ligarExercicios';
import { sugerir } from '../../dominio/sugestaoDoPronto';
import { comOrigem, contarConferencia, ehSegura, type ItemDaConferencia } from '../../dominio/trazerPronto';
import { Campo } from '../../ui/Campo';
import { FolhaTrazerPronto } from '../importacao/trazerPronto/FolhaTrazerPronto';
import { PassoConferir } from '../importacao/trazerPronto/PassoConferir';
import { useDicionarioDoColar } from '../importacao/useDicionarioDoColar';
import { FolhaBiblioteca } from './FolhaBiblioteca';

/** O ÚNICO exercício da biblioteca com o nome ensinado (o que mudou de nome ou se repete não vira vínculo). */
const exercicioUnicoPeloNome = (nome: string, biblioteca: readonly ExercicioDaBibliotecaParaTexto[]) => {
  const iguais = biblioteca.filter((e) => chaveDeNome(e.nome) === chaveDeNome(nome));
  return iguais.length === 1 ? iguais[0] : undefined;
};

const EXEMPLO = 'TREINO A - PEITO E OMBRO\n\nSupino inclinado máquina\n2x3 a 5 - FS\n1x8 - WS\n1x8 a 12 - Back off\n\nTreino B\n1. Puxada frontal - 2x4 a 6 FS + 2x6 a 8 WS - 90s';
const NADA_NO_TEXTO = 'Nenhum exercício reconhecido. Ponha o nome numa linha e as séries nas seguintes, ou tudo junto: “Supino - 3x8 a 10 - WS”.';

/** "Trazer pronto" do editor de treino: a janela é a `FolhaTrazerPronto`; aqui, o treino lido e o que se corrige nele. */
export function FolhaTrazerTreino({ conteudo, config, biblioteca, bibliotecaCarregando, bibliotecaIndisponivel, unica, comArquivo, comecarPeloTexto, alunoId, chaveDaLeitura, aoTrazer, aoFechar }: {
  alunoId: string | null;
  chaveDaLeitura: string;
  conteudo: ConteudoTreino;
  config: Configuracao;
  biblioteca: readonly ExercicioDaBibliotecaParaTexto[];
  bibliotecaCarregando: boolean;
  bibliotecaIndisponivel: boolean;
  /** Dia de treino (uma sessão só): vale a primeira sessão lida. */
  unica: boolean;
  comArquivo: boolean;
  comecarPeloTexto: boolean;
  aoTrazer: (sessoes: Sessao[]) => void;
  aoFechar: () => void;
}) {
  const [lido, setLido] = useState<TreinoLido | null>(null);
  const [escolhendo, setEscolhendo] = useState<ItemDaConferencia | null>(null);
  // As séries abertas para escrever: as que o texto não trouxe já nascem abertas; o resto, pelo "Editar séries".
  const [comSeriesAbertas, setComSeriesAbertas] = useState<string[]>([]);
  const dicionario = useDicionarioDoColar('EXERCICIO', chaveDeNome, biblioteca, exercicioUnicoPeloNome);
  const mudar = (fn: (l: TreinoLido) => TreinoLido) => setLido((l) => l && fn(l));
  const ligar = (item: ItemDaConferencia, ex: ExercicioDaBibliotecaParaTexto) => {
    dicionario.corrigir(item.termo, ex);
    mudar((l) => ligarExercicio(l, item.uid, ex));
  };

  const grupos = lido ? comOrigem(conferirTreino(lido, config), { doDicionario: (termo) => dicionario.dicionario.has(chaveDeNome(termo)), comIa: lido.comIa }) : [];
  const ignorados = lido?.ignorados ?? [];
  const contagem = contarConferencia(grupos, ignorados);
  const prontas = lido ? sessoesConferidas(lido) : [];
  const resumo = textoDoResumo({ sessoes: prontas.length, exercicios: contagem.entram });
  const sugestaoSegura = (termo: string) => {
    const s = sugerir(termo, biblioteca, 'EXERCICIO');
    return s && ehSegura(s.nota) ? s : null;
  };
  // Quem a pessoa ignorou ou mandou "usar só aqui" fica como está no "Usar N sugestões".
  const comSugestao = lido && !bibliotecaIndisponivel ? grupos.flatMap((g) => g.itens).flatMap((item) => {
    const s = item.vinculado || ignorados.includes(item.uid) || lido.soAqui.includes(item.uid) ? null : sugestaoSegura(item.termo);
    return s ? [{ item, ex: s.item }] : [];
  }) : [];
  // No passo Pronto o sem ligação tem aviso próprio: a linha "ainda tem dúvida" conta só as outras dúvidas.
  const semLigacao = bibliotecaIndisponivel ? null : avisoSemLigacao(exerciciosForaDaBiblioteca(prontas));
  const outrasDuvidas = semLigacao ? grupos.flatMap((g) => g.itens).filter((i) => !ignorados.includes(i.uid) && i.duvidas.some((d) => d !== FORA_DA_BIBLIOTECA)).length : contagem.pendentes;
  const exercicioDe = (uid: string) => lido?.sessoes.flatMap((s) => s.exercicios).find((e) => e.uid === uid);

  const vazio = modoDeTrazer(conteudo) === 'SUBSTITUIR';
  const sobram = unica && !vazio ? Math.max(0, conteudo.sessoes[0].exercicios.length + contagem.entram - EXERCICIOS_POR_SESSAO) : 0;
  const naoReconhecidas = lido?.ignoradas.length ?? 0;

  return (
    <FolhaTrazerPronto<TreinoLido>
      titulo="Trazer treino pronto"
      rotuloDoTexto="Texto do treino"
      exemplo={EXEMPLO}
      comArquivo={comArquivo}
      comecarPeloTexto={comecarPeloTexto}
      espera={bibliotecaCarregando || dicionario.carregando ? 'Carregando a biblioteca de exercícios…' : null}
      avisoDaBiblioteca={bibliotecaIndisponivel ? 'Sem acesso à biblioteca de exercícios: eles entram só com o nome.' : null}
      lerTexto={(texto) => {
        const leitura = lerTreinoDeTexto(texto, config, biblioteca, dicionario.dicionario);
        return leitura.resumo.exercicios > 0 ? treinoDoTexto(leitura, unica) : null;
      }}
      nadaNoTexto={NADA_NO_TEXTO}
      alvo="TREINO"
      alunoId={alunoId}
      chaveDaLeitura={chaveDaLeitura}
      daProposta={(proposta) => {
        const l = treinoDaProposta(proposta, { config, biblioteca, unica, dicionario: dicionario.dicionario, achar: procuradorDeExercicio(biblioteca, dicionario.dicionario) });
        if (!l.sessoes.some((s) => s.exercicios.length > 0)) throw new RecusaDaLeitura('Não encontramos um treino nesta leitura. Tente colar o texto do treino.');
        return l;
      }}
      sobrou={(l) => l.ignoradas.length > 0 || l.sessoes.some((s) => s.exercicios.some((e) => !e.exercicioId))}
      aoLer={(l) => { setLido(l); setComSeriesAbertas(l.sessoes.flatMap((s) => s.exercicios).filter((e) => e.series.length === 0).map((e) => e.uid)); }}
      contagem={contagem}
      resumo={resumo}
      comoEntra={[
        { icone: ListPlus, texto: vazio ? 'O editor está vazio: vira o conteúdo.' : unica ? 'Os exercícios entram no fim desta sessão.' : 'As sessões entram no fim das que já existem.' },
        ...(sobram ? [{ icone: ListX, tom: 'aviso' as const, texto: `A sessão aceita ${EXERCICIOS_POR_SESSAO} exercícios: ${sobram === 1 ? 'o último fica' : `os últimos ${sobram} ficam`} de fora.` }] : []),
        ...(outrasDuvidas ? [{ icone: CircleAlert, tom: 'aviso' as const, texto: outrasDuvidas === 1 ? '1 exercício ainda tem dúvida: dá para acertar no editor.' : `${outrasDuvidas} exercícios ainda têm dúvida: dá para acertar no editor.` }] : []),
        ...(naoReconhecidas ? [{ icone: ListX, texto: naoReconhecidas === 1 ? '1 linha não reconhecida fica de fora.' : `${naoReconhecidas} linhas não reconhecidas ficam de fora.` }] : []),
        { icone: Undo2, texto: 'Dá para desfazer. Nada é publicado: confira e salve o rascunho.' },
      ]}
      aviso={semLigacao ? { ...semLigacao, rotulo: 'Voltar e ligar' } : null}
      impedimento={null}
      conferencia={(
        <PassoConferir resumo={resumo} usarSugestoes={{ quantas: comSugestao.length, aoTocar: () => comSugestao.forEach(({ item, ex }) => ligar(item, ex)) }} grupos={grupos} ignorados={ignorados} avisos={lido?.avisos ?? []} naoReconhecidas={lido?.ignoradas ?? []}
          sugestaoDe={(item) => {
            const s = sugestaoSegura(item.termo);
            return s ? { nome: s.item.nome, nota: s.nota, usar: () => ligar(item, s.item) } : null;
          }}
          campos={(item) => {
            const e = exercicioDe(item.uid);
            return e && comSeriesAbertas.includes(item.uid) ? <CampoDasSeries semSeries={e.series.length === 0} cardio={e.modalidade === 'CARDIO'} nome={item.nome} config={config}
              aoMudar={(series) => mudar((l) => trocarSeries(l, item.uid, series))} /> : null;
          }}
          editar={(item) => (comSeriesAbertas.includes(item.uid) ? null : { rotulo: 'Editar séries', aoTocar: () => setComSeriesAbertas((l) => [...l, item.uid]) })}
          aoEscolher={bibliotecaIndisponivel ? null : setEscolhendo}
          aoIgnorar={(uid) => mudar((l) => ({ ...l, ignorados: l.ignorados.includes(uid) ? l.ignorados.filter((u) => u !== uid) : [...l.ignorados, uid] }))}
          lembrar={dicionario.corrigiu && dicionario.podeEnsinar ? { valor: dicionario.lembrar, aoMudar: dicionario.setLembrar } : null} />
      )}
      aoTrazer={() => { aoTrazer(prontas); dicionario.ensinarCorrecoes(); }}
      aoFechar={aoFechar}>
      {escolhendo ? (
        <FolhaBiblioteca visivel criarNaMontagem buscaInicial={escolhendo.termo} cardio={exercicioDe(escolhendo.uid)?.modalidade === 'CARDIO'} aoFechar={() => setEscolhendo(null)}
          aoEscolher={([ex]) => {
            if (ex) { if ('id' in ex) ligar(escolhendo, ex); else mudar((l) => usarSoAqui(l, escolhendo.uid, ex)); }
            setEscolhendo(null);
          }} />
      ) : null}
    </FolhaTrazerPronto>
  );
}

/** As séries de um exercício relidas como no texto. O foco só vem sozinho pelo "Editar séries". */
function CampoDasSeries({ semSeries, cardio, nome, config, aoMudar }: { semSeries: boolean; cardio: boolean; nome: string; config: Configuracao; aoMudar: (series: Serie[]) => void }) {
  const [texto, setTexto] = useState('');
  const [erro, setErro] = useState<string | null>(null);
  const exemplo = cardio ? '20 min' : '3x8 a 10 - WS';
  return (
    <View style={estilos.series}>
      <Campo rotulo="Séries" rotuloAcessivel={`Séries: ${nome}`} valor={texto} ajuda={`Ex.: ${exemplo}`} erro={erro} autoCapitalize="none" autoCorrect={false} autoFocus={!semSeries}
        aoMudar={(t) => {
          setTexto(t);
          setErro(null);
          const series = seriesDoTexto(t, config, cardio);
          if (series) aoMudar(series);
        }}
        onBlur={() => setErro(texto.trim() && !seriesDoTexto(texto, config, cardio) ? `Não entendi. Escreva como “${exemplo}”.` : null)} />
    </View>
  );
}

const estilos = StyleSheet.create({
  series: { width: 240, maxWidth: '100%' },
});
