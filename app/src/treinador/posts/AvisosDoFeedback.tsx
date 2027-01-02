import { SEM_AUTORIZACAO_DO_ALUNO, SEM_CONFERIR_O_TRECHO } from '../../dominio/feedbackEmPost';
import { Botao } from '../../ui/Botao';
import { Alerta } from '../../ui/Estados';
import { codigoApi } from '../../ui/erros';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';

/** Recusa da API pelo texto de aluno: o editor mostra o aviso com a saída, e não o erro cru. */
export const ehDoFeedback = (erro: unknown): boolean => [SEM_AUTORIZACAO_DO_ALUNO, SEM_CONFERIR_O_TRECHO].includes(codigoApi(erro) ?? '');

/** A API não diz qual aluno retirou: saem todas as páginas com texto de aluno. */
export function AvisoSemAutorizacao({ aoApagar }: { aoApagar: () => void }) {
  return (
    <Alerta tom="atencao" titulo="Há texto de aluno sem autorização"
      texto="O aluno retirou a autorização, está sem acesso ou não tem 18 anos no cadastro. Para baixar e copiar a legenda, apague as páginas com texto de aluno. Saem todas, porque o app não diz qual delas é.">
      <LinhaDeAcoes><Botao rotulo="Apagar páginas de aluno" tipo="secundario" aoTocar={aoApagar} /></LinhaDeAcoes>
    </Alerta>
  );
}

/** Uma página de aluno voltou ao post (gravada por cima do que outro aparelho salvou, por exemplo) sem passar pela caixa de "Usar em um post". */
export function AvisoDeConferirOTrecho({ carregando, aoConferir }: { carregando: boolean; aoConferir: () => void }) {
  return (
    <Alerta tom="atencao" titulo="Confira o trecho do aluno" texto="Ele não pode falar de saúde, medicação ou exame, nem identificar o aluno.">
      <LinhaDeAcoes><Botao rotulo="Conferi, salvar" tipo="secundario" carregando={carregando} aoTocar={aoConferir} /></LinhaDeAcoes>
    </Alerta>
  );
}

/** Suporte, sem permissão ou aluno fora do perfil: a página chega em branco, e a API não deixa salvar nem baixar por cima. */
export function AvisoDeTextoEscondido({ paginas }: { paginas: readonly number[] }) {
  return (
    <Alerta tom="atencao" titulo="Há texto de aluno que você não pode ver"
      texto={`${paginas.length === 1 ? `A página ${paginas[0]} aparece` : `As páginas ${paginas.join(', ')} aparecem`} em branco para você. Só quem pode ler as respostas do aluno salva e baixa este post.`} />
  );
}
