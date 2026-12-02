import { useState } from 'react';

import { ajustarPesoDaPlacaDoAluno } from '../api/rotas';
import type { PlacasDoExercicio } from '../api/tipos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { erroDoPesoDaPlaca, PESO_PADRAO_DA_PLACA_KG } from '../dominio/cargaEmPlacas';
import { mascaraDeNumero } from '../dominio/formatos';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CampoNumerico } from '../ui/Campos';
import { MensagemErro } from '../ui/Estados';
import { errosPorCampo, textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { Texto } from '../ui/Texto';
import { motivoDoSalvarPeso } from './placasNaFicha';

const EXPLICACAO = 'Vale daqui para frente; os registros antigos mantêm o peso que tinham.';

/**
 * Ajustar o peso da placa de um exercício do aluno (D6, ficha › Progresso por exercício; nunca no editor do plano). Campo em
 * kg de 0,5 a 50 (`erroDoPesoDaPlaca`); o Salvar desabilitado diz o motivo; fechar com mudança pergunta "Sair sem salvar?".
 * 403, 404, 409 e 422 mostram a mensagem da API (o 422 do campo, no campo). Quem abre confere `ALUNO_ALTERAR`.
 */
export function FolhaPesoDaPlaca({ alunoId, exercicioId, nome, atual, aoFechar, aoSalvar }: {
  alunoId: string; exercicioId: string; nome: string; atual: PlacasDoExercicio;
  aoFechar: () => void; aoSalvar: (p: PlacasDoExercicio) => void;
}) {
  const { avisar } = useAviso();
  const salvo = atual.pesoDaPlacaKg;
  const [peso, setPeso] = useState<number | null>(salvo);
  const [legivel, setLegivel] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const mudou = peso !== salvo || !legivel;
  const { fechar, aviso } = useFecharComAviso(true, mudou, aoFechar);
  const motivo = legivel ? motivoDoSalvarPeso(peso, salvo) : 'Número inválido.';
  const doCampo = errosPorCampo(erro).pesoDaPlacaKg;
  // O erro da regra só depois de mexer: abrir sem peso informado não começa em vermelho.
  const erroDoCampo = doCampo ?? (mudou && legivel ? erroDoPesoDaPlaca(peso) : null);

  const salvar = () => {
    if (motivo !== null || peso === null || salvando) return;
    setSalvando(true);
    setErro(null);
    ajustarPesoDaPlacaDoAluno(alunoId, exercicioId, peso).then(
      (p) => { avisar('Peso da placa salvo.', 'sucesso'); aoSalvar(p); },
      (e: unknown) => { setSalvando(false); setErro(e); },
    );
  };

  return (
    <Folha visivel titulo="Ajustar peso da placa" aoFechar={fechar}
      rodape={<>
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
        <Botao rotulo="Salvar" aoTocar={salvar} carregando={salvando} desabilitado={motivo !== null} motivo={erroDoCampo ? undefined : (motivo ?? undefined)} />
      </>}>
      <Texto variante="bloco" nivel={3}>{nome}</Texto>
      <CampoNumerico rotulo="Peso de cada placa" sufixo="kg" sufixoNaCaixa valor={peso} aoMudar={setPeso} aoValidade={setLegivel}
        mascara={(t) => mascaraDeNumero(t, 2)} erro={erroDoCampo}
        ajuda={salvo == null ? `Sem peso informado: a conta usa ${PESO_PADRAO_DA_PLACA_KG} kg por placa.` : 'De 0,5 a 50 kg.'} autoFocus />
      <Texto variante="pequeno">{EXPLICACAO}</Texto>
      {erro && !doCampo ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {aviso}
    </Folha>
  );
}
