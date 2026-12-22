import { FileCheck, FileUp, Replace, Undo2 } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';

import type { Sessao } from '../../api/tipos';
import { ehRecusaDaLeitura, RecusaDaLeitura, treinoDoArquivo } from '../../dominio/arquivoNoEditor';
import { textoDoResumo } from '../../dominio/importarTreinoDeTexto';
import { erroForaDoTeste, MENSAGEM_FORA_DO_TESTE } from '../../dominio/recursoForaDoTeste';
import { lerArquivoParaOEditor } from '../../servicos/arquivoNoEditor';
import { useSessao } from '../../sessao/SessaoProvider';
import { espaco } from '../../tema/tokens';
import { AvisoForaDoTeste } from '../../ui/AvisoForaDoTeste';
import { Botao } from '../../ui/Botao';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { type ItemComIcone, ListaComIcones } from '../../ui/ListaComIcones';
import { Texto } from '../../ui/Texto';
import { AvisoDePrivacidade } from '../importacao/AvisoDePrivacidade';
import { escolherArquivoDoEditor } from '../importacao/escolherArquivoDoEditor';

const AVISOS_MOSTRADOS = 6;

/**
 * "Enviar arquivo" do editor de treino (A3 do bloco 7): um PDF, Word ou foto de treino passa pela leitura da importação
 * assistida numa sessão descartável (`servicos/arquivoNoEditor`, que sempre a cancela) e só as divisões lidas voltam para o
 * rascunho aberto, pelo mesmo `aoTrazer` do "Colar treino" (divisões com uids novos, Desfazer no editor). Não cria aluno nem
 * plano; arquivo com mais de uma pessoa é recusado para não trazer o treino da pessoa errada.
 */
export function FolhaTreinoDeArquivo({ unica, aoTrazer, aoFechar }: { unica: boolean; aoTrazer: (lidas: Sessao[]) => void; aoFechar: () => void }) {
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [lido, setLido] = useState<{ sessoes: Sessao[]; avisos: string[] } | null>(null);
  const { emTeste } = useSessao();
  const foraDoTeste = emTeste || erroForaDoTeste(erro);

  const comoFunciona: ItemComIcone[] = [
    { icone: FileCheck, texto: 'Lemos o arquivo, mostramos o que foi achado e só então você traz para o editor.' },
    { icone: Replace, tom: 'aviso', texto: unica ? 'A divisão do arquivo troca a deste dia.' : 'Com o plano vazio, as divisões do arquivo entram no lugar; com treino já montado, entram no fim.' },
    { icone: Undo2, texto: 'Dá para desfazer.' },
  ];

  const escolher = async () => {
    setErro(null);
    try {
      const escolhido = await escolherArquivoDoEditor();
      if (!escolhido) return;
      setLendo(true);
      setLido(null);
      const leitura = treinoDoArquivo(await lerArquivoParaOEditor(escolhido.dados));
      if (!leitura.ok) throw new RecusaDaLeitura(leitura.mensagem);
      setLido({ sessoes: leitura.conteudo, avisos: leitura.avisos });
    } catch (e: unknown) {
      setLido(null);
      setErro(e);
    } finally {
      setLendo(false);
    }
  };

  const total = lido
    ? { divisoes: lido.sessoes.length, exercicios: lido.sessoes.reduce((s, x) => s + x.exercicios.length, 0), series: lido.sessoes.reduce((s, x) => s + x.exercicios.reduce((n, e) => n + e.series.length, 0), 0), semBiblioteca: 0, semSeries: 0 }
    : null;

  return (
    <Folha
      visivel
      titulo="Trazer treino de arquivo"
      aoFechar={aoFechar}
      rodape={
        <>
          <Botao rotulo="Cancelar" tipo="secundario" aoTocar={aoFechar} />
          <Botao rotulo="Trazer para o editor" aoTocar={() => lido && aoTrazer(lido.sessoes)} desabilitado={!lido} motivo={lido ? undefined : 'Escolha um arquivo primeiro.'} />
        </>
      }>
      <ListaComIcones itens={comoFunciona} />
      {foraDoTeste ? <AvisoForaDoTeste /> : null}
      <AvisoDePrivacidade />
      <View>
        <Botao
          rotulo={lido ? 'Escolher outro arquivo' : 'Escolher o arquivo'}
          tipo="secundario"
          Icone={FileUp}
          aoTocar={() => void escolher()}
          carregando={lendo}
          desabilitado={foraDoTeste}
          motivo={foraDoTeste ? MENSAGEM_FORA_DO_TESTE : undefined}
        />
      </View>
      {erro && !foraDoTeste ? <MensagemErro texto={ehRecusaDaLeitura(erro) ? erro.message : textoDoErro(erro)} /> : null}
      {lido && total ? (
        <View accessibilityRole="summary" accessibilityLabel="O que foi lido do arquivo" style={{ gap: espaco(1) }}>
          <Texto variante="bloco">{textoDoResumo(total)}</Texto>
          {lido.avisos.slice(0, AVISOS_MOSTRADOS).map((aviso) => <Texto key={aviso} variante="suave">{aviso}</Texto>)}
          {lido.avisos.length > AVISOS_MOSTRADOS ? <Texto variante="suave">{`E mais ${lido.avisos.length - AVISOS_MOSTRADOS} aviso(s) da leitura.`}</Texto> : null}
        </View>
      ) : null}
    </Folha>
  );
}
