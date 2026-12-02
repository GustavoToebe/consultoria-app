import { useState } from 'react';

import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { erroDoPesoDaPlaca, PESO_PADRAO_DA_PLACA_KG } from '../dominio/cargaEmPlacas';
import { mascaraDeNumero } from '../dominio/formatos';
import type { ResultadoDasPlacas } from '../offline/AlunoProvider';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CampoNumerico } from '../ui/Campos';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';

export const EXPLICACAO_DO_PESO_DA_PLACA = 'Vale daqui para frente; os registros antigos mantêm o peso que tinham.';

/** Por que o "Salvar" está desabilitado; `null` = pode salvar. */
export function motivoDoSalvarPesoDaPlaca(peso: number | null, salvo: number | null, legivel: boolean): string | null {
  if (!legivel) return 'Número inválido.';
  return erroDoPesoDaPlaca(peso) ?? (peso === salvo ? 'O peso é o mesmo de agora.' : null);
}

/**
 * Peso da placa do exercício, pelo aluno (D5 e D6 de `docs/planos/placas-no-aluno.md`): campo em kg de 0,5 a 50
 * (`erroDoPesoDaPlaca`), o "Salvar" desabilitado diz o motivo e fechar com mudança pergunta "Sair sem salvar?". Grava no
 * aparelho na hora e vai ao servidor quando houver internet (`definirPlacas`); vale em todos os aparelhos. Mesmo desenho da
 * folha do treinador (`treinador/FolhaPesoDaPlaca`). O peso da placa fica sempre em kg (os limites são em kg).
 */
export function FolhaPesoDaPlaca({ nome, salvo, definir, aoFechar }: {
  nome: string;
  /** O peso informado (nulo = nunca informado: a conta usa 5 kg). */
  salvo: number | null;
  definir: (mudanca: { pesoDaPlacaKg: number }) => Promise<ResultadoDasPlacas>;
  aoFechar: () => void;
}) {
  const { avisar } = useAviso();
  const [peso, setPeso] = useState<number | null>(salvo);
  const [legivel, setLegivel] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [problema, setProblema] = useState<string | null>(null);
  const mudou = peso !== salvo || !legivel;
  const { fechar, aviso } = useFecharComAviso(true, mudou, aoFechar);
  const motivo = motivoDoSalvarPesoDaPlaca(peso, salvo, legivel);
  // O erro da regra só depois de mexer: abrir sem peso informado não começa em vermelho.
  const erroDoCampo = problema ?? (mudou && legivel ? erroDoPesoDaPlaca(peso) : null);

  const salvar = () => {
    if (motivo !== null || peso === null || salvando) return;
    setSalvando(true);
    setProblema(null);
    definir({ pesoDaPlacaKg: peso }).then(
      (r) => {
        if (r.ok) {
          avisar('Peso da placa salvo.', 'sucesso');
          aoFechar();
          return;
        }
        setSalvando(false);
        setProblema(r.problema);
      },
      () => {
        setSalvando(false);
        setProblema('Não foi possível salvar o peso da placa. Tente de novo.');
      },
    );
  };

  return (
    <Folha visivel titulo="Peso da placa" aoFechar={fechar}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
        <Botao rotulo="Salvar" aoTocar={salvar} carregando={salvando} desabilitado={motivo !== null} motivo={erroDoCampo ? undefined : (motivo ?? undefined)} />
      </>}>
      <Texto variante="bloco" nivel={3}>{nome}</Texto>
      <CampoNumerico rotulo="Peso de cada placa" sufixo="kg" sufixoNaCaixa valor={peso} aoMudar={setPeso} aoValidade={setLegivel}
        mascara={(t) => mascaraDeNumero(t, 2)} erro={erroDoCampo}
        ajuda={salvo == null ? `Sem peso informado: cada placa conta como ${PESO_PADRAO_DA_PLACA_KG} kg.` : 'De 0,5 a 50 kg.'} autoFocus />
      <Texto variante="pequeno">{EXPLICACAO_DO_PESO_DA_PLACA}</Texto>
      {aviso}
    </Folha>
  );
}
