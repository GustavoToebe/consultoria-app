import { router } from 'expo-router';
import { ImagePlus, ListChecks, PenLine, UserPlus, UserX, X } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  avisosDoFeedback, feedbacksGuardados, guardarFeedbacks, motivoDosFeedbacks, type RespostaParaOPost,
} from '../../dominio/feedbackEmPost';
import { LIMITES_DO_POST } from '../../dominio/post';
import { useTema } from '../../tema/TemaProvider';
import { espaco, LARGURA_FOLHA_LARGA, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CaixaSelecao } from '../../ui/CaixaSelecao';
import { Campo } from '../../ui/Campo';
import { Folha } from '../../ui/Folha';
import { depoisDeFecharAsFolhas } from '../../ui/historicoDasFolhas';
import { IconeBotao } from '../../ui/IconeBotao';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';

const COMO_FUNCIONA = [
  { Icone: ListChecks, texto: 'Marque as respostas que vão para o post.' },
  { Icone: PenLine, texto: 'Ajuste o texto: a resposta do aluno não muda.' },
  { Icone: UserX, texto: 'Tire nome, saúde e o que identifique o aluno.' },
];

/**
 * "Usar em um post": o que o aluno escreveu na atualização vira os balões da página Feedbacks. Dá para juntar o de vários alunos:
 * o que se guarda fica só na memória (`dominio/feedbackEmPost`) até o post ser criado. Só abre para quem autorizou, e nada sai daqui
 * sem a pessoa conferir o trecho; mudar a escolha ou o texto pede de novo.
 */
export function FolhaFeedbackEmPost({ usuarioId, atualizacaoId, nomeDoAluno, disponiveis, escolhida, aoFechar }: {
  usuarioId: string;
  atualizacaoId: string;
  nomeDoAluno: string | null;
  disponiveis: readonly RespostaParaOPost[];
  /** A resposta do botão tocado: já vem marcada. */
  escolhida: string;
  aoFechar: () => void;
}) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [guardados, setGuardados] = useState(() => feedbacksGuardados(usuarioId));
  const [marcadas, setMarcadas] = useState<readonly string[]>([escolhida]);
  const [textos, setTextos] = useState<Record<string, string>>(() => Object.fromEntries(disponiveis.map((r) => [r.id, r.texto])));
  const [conferiu, setConferiu] = useState(false);

  const escolhidos = disponiveis.filter((r) => marcadas.includes(r.id)).map((r) => textos[r.id]);
  const motivo = motivoDosFeedbacks({ textos: escolhidos, guardados: guardados.length, conferiu });
  const tirar = (i: number) => {
    const restantes = guardados.filter((_, j) => j !== i);
    guardarFeedbacks(usuarioId, restantes);
    setGuardados(restantes);
  };
  const guardar = () => guardarFeedbacks(usuarioId, [...guardados, ...escolhidos.map((texto) => ({ texto, origem: atualizacaoId }))]);
  const escolherOutro = () => {
    guardar();
    aoFechar();
    avisar('Guardado. Abra a atualização de outro aluno para juntar mais.', 'sucesso');
  };
  const criar = () => {
    guardar();
    aoFechar();
    depoisDeFecharAsFolhas(() => router.push('/treinador/posts/novo?feedback=1'));
  };
  return (
    <Folha visivel titulo="Usar em um post" largura={LARGURA_FOLHA_LARGA} aoFechar={aoFechar} telaCheiaNoCelular
      // Uma vez só, para os dois botões.
      statusDoRodape={motivo ? <Texto variante="suave" aria-live="polite">{motivo}</Texto> : null}
      rodape={(
        <LinhaDeAcoes>
          <Botao rotulo="Juntar outro aluno" Icone={UserPlus} tipo="secundario" desabilitado={motivo !== null} aoTocar={escolherOutro} />
          <Botao rotulo="Criar o post" Icone={ImagePlus} desabilitado={motivo !== null} aoTocar={criar} />
        </LinhaDeAcoes>
      )}>
      <View style={estilos.corpo}>
        <View role="list" aria-label="Como funciona" style={estilos.grupo}>
          {COMO_FUNCIONA.map(({ Icone, texto }) => (
            <View role="listitem" key={texto} style={estilos.passo}>
              <Icone size={18} color={cores.textoSuave} strokeWidth={2} aria-hidden />
              <Texto variante="suave" style={estilos.textos}>{texto}</Texto>
            </View>
          ))}
        </View>
        {guardados.length ? (
          <View role="list" aria-label="Já guardados" style={estilos.grupo}>
            <Texto variante="rotulo" cor={cores.texto}>Já guardados</Texto>
            {guardados.map(({ texto }, i) => (
              <View role="listitem" key={`${i}:${texto}`} style={[estilos.guardado, { borderColor: cores.divisor, backgroundColor: cores.superficie2 }]}>
                <Texto numberOfLines={2} style={estilos.textos}>{texto}</Texto>
                <IconeBotao Icone={X} rotulo={`Tirar o feedback ${i + 1}`} dica="Tirar" aoTocar={() => tirar(i)} />
              </View>
            ))}
          </View>
        ) : null}
        <View role="group" aria-label="Respostas do aluno" style={estilos.grupo}>
          {disponiveis.map((r) => {
            const marcada = marcadas.includes(r.id);
            const letras = textos[r.id].trim().length;
            const passou = letras > LIMITES_DO_POST.feedback;
            const avisos = avisosDoFeedback(textos[r.id], nomeDoAluno);
            return (
              <View key={r.id} style={estilos.grupo}>
                <CaixaSelecao rotulo={r.pergunta} marcado={marcada} aoMudar={(sim) => { setConferiu(false); setMarcadas((m) => (sim ? [...m, r.id] : m.filter((x) => x !== r.id))); }} />
                {marcada ? (
                  <View style={estilos.grupo}>
                    <Campo rotulo="Texto no post" rotuloAcessivel={`Texto no post: ${r.pergunta}`} valor={textos[r.id]} linhas={4}
                      aoMudar={(t) => { setConferiu(false); setTextos((atuais) => ({ ...atuais, [r.id]: t })); }}
                      erro={passou ? `Tem ${letras} letras. Deixe com até ${LIMITES_DO_POST.feedback}.` : null} ajuda={`${letras} de ${LIMITES_DO_POST.feedback} letras.`} />
                    {avisos.length ? <Texto variante="suave" cor={cores.atencao} aria-live="polite">{`${avisos.join(' ')} Confira antes de publicar.`}</Texto> : null}
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
        <CaixaSelecao rotulo="Conferi: o trecho não fala de saúde, medicação ou exame, nem identifica o aluno" ajuda="Você pode encurtar o texto, sem mudar o sentido." marcado={conferiu} aoMudar={setConferiu} />
      </View>
    </Folha>
  );
}

const estilos = StyleSheet.create({
  corpo: { gap: espaco(3) },
  grupo: { gap: espaco(1) },
  passo: { flexDirection: 'row', alignItems: 'center', gap: espaco(1) },
  guardado: { flexDirection: 'row', alignItems: 'center', gap: espaco(1), paddingLeft: espaco(1.5), paddingVertical: espaco(0.75), borderWidth: 1, borderRadius: RAIO_CONTROLE },
  textos: { flexGrow: 1, flexShrink: 1, flexBasis: 0, minWidth: 0 },
});
