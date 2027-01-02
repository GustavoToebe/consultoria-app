import { router } from 'expo-router';
import { useState } from 'react';

import { configDoCiclo, textoDeHoje } from '../dominio/cicloMenstrual';
import { Botao } from '../ui/Botao';
import { MensagemErro } from '../ui/Estados';
import { textoDoErro } from '../ui/erros';
import { Texto } from '../ui/Texto';
import { BaixarOuApagar } from './ciclo/BaixarOuApagar';
import { FolhaDeLigar } from './ciclo/FolhaDeLigar';
import { CUIDADO_DO_MOMENTO, OferecerCuidado } from './ciclo/OferecerCuidado';
import { BlocoDaConta, SecaoDaConta } from './conta/SecaoDaConta';
import { useCicloDaAluna } from './useCicloDaAluna';

/**
 * Cartão da Conta. Some quando o sexo não é Feminino (o servidor decide em `disponivel`). O sexo mora em "Meus dados"
 * (`conta/DetalheMeusDados`); salvar um sexo diferente faz este cartão consultar de novo (`versaoDoSexo`). Ligar pede o
 * consentimento, o momento e o que o treinador vê (`FolhaDeLigar`). Desde 23/11 é uma seção da Conta, depois de "Meus dados".
 */
export function CartaoCiclo() {
  const ciclo = useCicloDaAluna();
  if (!ciclo.habilitado) return null;
  return <CartaoCicloLigado ciclo={ciclo} />;
}

function CartaoCicloLigado({ ciclo }: { ciclo: ReturnType<typeof useCicloDaAluna> }) {
  const [ativar, setAtivar] = useState(false);
  const [oferecer, setOferecer] = useState<string | null>(null);
  if (!ciclo.dados) return ciclo.erro ? <MensagemErro texto={textoDoErro(ciclo.erro)} tentarDeNovo={ciclo.recarregar} /> : null;
  if (!ciclo.dados.disponivel) return null;
  if (!ciclo.online) {
    return (
      <SecaoDaConta chave="ciclo" titulo="Ciclo menstrual">
        <BlocoDaConta><Texto>Precisa de conexão.</Texto></BlocoDaConta>
      </SecaoDaConta>
    );
  }
  const ligado = ciclo.dados.ativo === true;
  const { momentos, registros, dias } = ciclo.dados;
  return (
    <SecaoDaConta chave="ciclo" titulo="Ciclo menstrual">
      <BlocoDaConta>
      {ligado ? (
        <>
          <Texto>{textoDeHoje(ciclo.dados.registros ?? [], configDoCiclo(ciclo.dados))}</Texto>
          <Botao rotulo="Abrir" aoTocar={() => router.push('/aluno/ciclo')} />
        </>
      ) : (
        <>
          <Texto>O acompanhamento é opcional, e você escolhe o que o seu treinador vê.</Texto>
          <Texto variante="pequeno">Você pode desligar e apagar quando quiser.</Texto>
          <Botao rotulo="Ativar acompanhamento" aoTocar={() => setAtivar(true)} />
          {[momentos, registros, dias].some((lista) => (lista ?? []).length > 0) ? (
            <>
              <Texto variante="pequeno">Seus registros continuam guardados, e o seu treinador não vê.</Texto>
              <BaixarOuApagar aoApagar={ciclo.recarregar} />
            </>
          ) : null}
        </>
      )}
      {ativar ? (
        <FolhaDeLigar dados={ciclo.dados} aoFechar={() => setAtivar(false)}
          aoSalvar={(dados) => { setAtivar(false); ciclo.definir(dados); ciclo.recarregar(); }}
          aoEscolherMomento={(tipo) => setOferecer(CUIDADO_DO_MOMENTO[tipo] ?? null)} />
      ) : null}
      {oferecer ? <OferecerCuidado oQue={oferecer} aoFechar={() => setOferecer(null)} /> : null}
      </BlocoDaConta>
    </SecaoDaConta>
  );
}
