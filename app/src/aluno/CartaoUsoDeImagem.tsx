import { Images } from 'lucide-react-native';
import { useState } from 'react';

import { definirUsoDeImagem } from '../api/rotas';
import { ErroApi } from '../api/cliente';
import { Switch } from '../components/ui/switch';
import { dataParaTela } from '../dominio/formatos';
import { MensagemErro } from '../ui/Estados';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { LinhaDaConta } from './conta/SecaoDaConta';
import type { Carga } from './conta/tipos';

const TEXTO = 'Autorizo a consultoria a usar minhas fotos de evolução em comparações para divulgação. Posso desligar quando quiser.';

/** A linha só existe com a leitura feita (ou com erro que não é falta de conexão): sem internet ela some, como antes. */
export const usoDeImagemAparece = (carga: Pick<Carga<unknown>, 'dados' | 'erro'>) =>
  !(carga.erro instanceof ErroApi && carga.erro.semConexao) && !!(carga.dados || carga.erro);

/**
 * "Uso das suas fotos", na seção Privacidade da Conta (23/11; antes um cartão; 04/12 uma linha como as outras): a
 * autorização de uso de imagem, só do aluno, com o termo em texto normal, o interruptor à direita (o nome dele é o termo) e,
 * em segundo plano, o estado ("Autorizado em …" / "Não autorizado"). O interruptor salva na hora.
 */
export function CartaoUsoDeImagem({ carga }: { carga: Carga<{ autorizadoEm: string | null }> }) {
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);
  const { dados, erro, recarregar } = carga;
  const autorizadoEm = dados?.autorizadoEm ?? null;
  const mudar = (ligado: boolean) => {
    setSalvando(true);
    setFalha(null);
    definirUsoDeImagem(ligado).then(recarregar, (e: unknown) => setFalha(e)).finally(() => setSalvando(false));
  };
  return (
    <LinhaDaConta titulo="Uso das suas fotos" Icone={Images}
      direita={dados ? <Switch checked={autorizadoEm !== null} onCheckedChange={mudar} disabled={salvando} accessibilityLabel={TEXTO} /> : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados ? (
        <>
          <Texto>{TEXTO}</Texto>
          <Texto variante="pequeno">{salvando ? 'Salvando…' : autorizadoEm ? `Autorizado em ${dataParaTela(autorizadoEm)}` : 'Não autorizado'}</Texto>
        </>
      ) : null}
      {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
    </LinhaDaConta>
  );
}
