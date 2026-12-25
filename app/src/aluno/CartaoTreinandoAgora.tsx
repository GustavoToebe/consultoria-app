import { Activity } from 'lucide-react-native';
import { useState } from 'react';

import { definirEscolhaDoAoVivo } from '../api/treinoAoVivo';
import { Switch } from '../components/ui/switch';
import { MensagemErro } from '../ui/Estados';
import { Texto } from '../ui/Texto';
import { textoDoErro } from '../ui/erros';
import { LinhaDaConta } from './conta/SecaoDaConta';
import type { Carga } from './conta/tipos';

const TEXTO = 'Enquanto você treina, a equipe do seu treinador vê o treino, o exercício, as séries com carga e repetições, o volume, a duração e o horário da última atualização. Desligue quando quiser.';

/** "Treinando agora", na seção Privacidade da Conta: escolha só do aluno, ligada por padrão. O interruptor salva na hora. */
export function CartaoTreinandoAgora({ carga }: { carga: Carga<{ ligado: boolean }> }) {
  const [salvando, setSalvando] = useState(false);
  const [falha, setFalha] = useState<unknown>(null);
  const { dados, erro, recarregar } = carga;
  const mudar = (ligado: boolean) => {
    setSalvando(true);
    setFalha(null);
    definirEscolhaDoAoVivo(ligado).then(recarregar, (e: unknown) => setFalha(e)).finally(() => setSalvando(false));
  };
  return (
    <LinhaDaConta titulo="Treinando agora" Icone={Activity}
      direita={dados ? <Switch checked={dados.ligado} onCheckedChange={mudar} disabled={salvando} accessibilityLabel="Mostrar meu treino em andamento" /> : undefined}>
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} tentarDeNovo={recarregar} /> : null}
      {dados ? (
        <>
          <Texto>{TEXTO}</Texto>
          <Texto variante="pequeno">{salvando ? 'Salvando…' : dados.ligado ? 'Ligado' : 'Desligado'}</Texto>
        </>
      ) : null}
      {falha ? <MensagemErro texto={textoDoErro(falha)} erro={falha} /> : null}
    </LinhaDaConta>
  );
}
