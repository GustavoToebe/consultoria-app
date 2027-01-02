import { Archive } from 'lucide-react-native';
import { useState } from 'react';

import { exportarMeuCiclo } from '../../api/rotas';
import { useSessao } from '../../sessao/SessaoProvider';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro } from '../../ui/Estados';
import { textoDoErro } from '../../ui/erros';
import { Folha } from '../../ui/Folha';
import { Texto } from '../../ui/Texto';
import { useCarregar } from '../../ui/useCarregar';
import { BaixarOuApagar } from '../ciclo/BaixarOuApagar';
import { LinhaDaConta } from './SecaoDaConta';

/**
 * Quem registrou o ciclo e hoje não vê o módulo (outro sexo no cadastro, ou o módulo desligado) ainda pode levar embora ou apagar (LGPD). O perfil não diz se há registro, então
 * a linha é neutra e só consulta depois do toque: nada na Conta sugere o ciclo a quem nunca usou.
 */
export function LinhaRegistrosGuardados({ online }: { online: boolean }) {
  const { cicloHabilitado, cicloPeloSexo, femininoNoCadastro, offline } = useSessao();
  const [aberta, setAberta] = useState(false);
  // shortcut: com o módulo desligado, quem trocou o sexo no cadastro depois de registrar não vê a linha (pede pelo canal da LGPD); rever se o módulo for desligado de verdade.
  if (!online || offline || (cicloHabilitado ? cicloPeloSexo : !femininoNoCadastro)) return null;
  return (
    <>
      <LinhaDaConta titulo="Registros de recursos desligados" resumo="Baixe ou apague o que ficou guardado" Icone={Archive} aoTocar={() => setAberta(true)} />
      {aberta ? <FolhaDosRegistros aoFechar={() => setAberta(false)} /> : null}
    </>
  );
}

function FolhaDosRegistros({ aoFechar }: { aoFechar: () => void }) {
  const { dados, erro, recarregar } = useCarregar('aluno-registros-guardados', () => exportarMeuCiclo());
  // O aceite também é dado guardado: ela pode ter ativado sem nunca registrar um dia.
  const tem = dados?.consentimentoVersao != null || [dados?.momentos, dados?.registros, dados?.dias].some((lista) => (lista ?? []).length > 0);
  return (
    <Folha visivel titulo="Registros guardados" aoFechar={aoFechar}>
      {!dados ? (erro ? <MensagemErro texto={textoDoErro(erro)} tentarDeNovo={recarregar} /> : <Esqueleto texto="Procurando registros" cartoes={1} />)
        : tem ? (
          <>
            <Texto>Você tem registros do ciclo menstrual. Seu treinador não vê.</Texto>
            <BaixarOuApagar aoApagar={recarregar} />
          </>
        ) : <Texto>Não há nada guardado.</Texto>}
    </Folha>
  );
}
