import { Images, Quote, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';

import { definirFeedbackEmPost, definirUsoDeImagem, type FeedbackEmPost } from '../api/rotas';
import { ErroApi } from '../api/cliente';
import { Switch } from '../components/ui/switch';
import { dataParaTela } from '../dominio/formatos';
import { MensagemErro } from '../ui/Estados';
import { Texto } from '../ui/Texto';
import { codigoApi, textoDoErro } from '../ui/erros';
import { LinhaDaConta } from './conta/SecaoDaConta';
import type { Carga } from './conta/tipos';

const TEXTO = 'Autorizo a consultoria a usar minhas fotos de evolução em comparações para divulgação. Posso desligar quando quiser.';
export const TITULO_DO_USO_DO_FEEDBACK = 'Uso do que você escreve';

/** A linha de privacidade só existe com a leitura feita (ou com erro que não é falta de conexão): sem internet ela some. */
export const escolhaAparece = (carga: Pick<Carga<unknown>, 'dados' | 'erro'>) =>
  !(carga.erro instanceof ErroApi && carga.erro.semConexao) && !!(carga.dados || carga.erro);

/**
 * Uma autorização do aluno na seção Privacidade da Conta (23/11; antes um cartão; 04/12 uma linha como as outras): só ele a
 * dá, com o termo em texto normal, o interruptor à direita e, em segundo plano, o estado ("Autorizado em …" / "Não
 * autorizado"). O interruptor salva na hora, para autorizar e para retirar.
 */
function LinhaDeAutorizacao<T extends { autorizadoEm: string | null }>({ titulo, Icone, texto, rotulo, carga, definir, impedimento }: {
  titulo: string; Icone: LucideIcon; texto: (dados: T) => string; rotulo: string; carga: Carga<T>; definir: (ligado: boolean) => Promise<T>;
  /** Por que este aluno não pode autorizar: entra no lugar do termo e do interruptor, que só ficam para retirar. */
  impedimento?: (dados: T) => string | null;
}) {
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);
  const { dados, erro, recarregar } = carga;
  const autorizadoEm = dados?.autorizadoEm ?? null;
  const motivo = (dados && impedimento?.(dados)) ?? null;
  const podeMexer = dados && (autorizadoEm || !motivo);
  const mudar = (ligado: boolean) => {
    setSalvando(true);
    setFalha(null);
    definir(ligado).then(recarregar, (e: unknown) => {
      setFalha(e);
      // O termo mudou com a Conta aberta: o novo aparece e o aluno decide de novo.
      if (codigoApi(e) === 'FEEDBACK_EM_POST_TEXTO_DESATUALIZADO') recarregar();
    }).finally(() => setSalvando(false));
  };
  return (
    <LinhaDaConta titulo={titulo} Icone={Icone}
      direita={podeMexer ? <Switch checked={autorizadoEm !== null} onCheckedChange={mudar} disabled={salvando} accessibilityLabel={rotulo} /> : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {podeMexer ? (
        <>
          <Texto>{texto(dados)}</Texto>
          <Texto variante="pequeno" aria-live="polite">{salvando ? 'Salvando…' : autorizadoEm ? `Autorizado em ${dataParaTela(autorizadoEm)}` : 'Não autorizado'}</Texto>
        </>
      ) : null}
      {motivo ? <Texto variante="suave">{motivo}</Texto> : null}
      {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
    </LinhaDaConta>
  );
}

/** "Uso das suas fotos": o nome do interruptor é o termo. */
export const CartaoUsoDeImagem = ({ carga }: { carga: Carga<{ autorizadoEm: string | null }> }) => (
  <LinhaDeAutorizacao titulo="Uso das suas fotos" Icone={Images} texto={() => TEXTO} rotulo={TEXTO} carga={carga} definir={definirUsoDeImagem} />
);

/** O que o aluno escreve nas atualizações, em posts (item 45): o termo e a versão vêm da API, e o aceite leva a versão lida. */
export const CartaoUsoDoFeedback = ({ carga }: { carga: Carga<FeedbackEmPost> }) => (
  <LinhaDeAutorizacao titulo={TITULO_DO_USO_DO_FEEDBACK} Icone={Quote} texto={(d) => d.texto} rotulo={`${TITULO_DO_USO_DO_FEEDBACK}, em posts da consultoria`} carga={carga}
    definir={(ligado) => definirFeedbackEmPost(ligado, carga.dados?.versao)}
    impedimento={(d) => (d.podeAutorizar ? null : 'Só para quem tem 18 anos ou mais. Se você já tem, confira a data de nascimento em Meus dados.')} />
);
