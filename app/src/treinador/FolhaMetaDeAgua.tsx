import { useState } from 'react';

import { definirMetaDeAgua, removerMetaDeAgua } from '../api/rotas';
import type { MetaDeAguaDoTreinador } from '../api/tipos';
import { useFecharComAviso } from '../comunidade/useFecharComAviso';
import { litrosParaTela } from '../dominio/aguaDoDia';
import { AGUA_MAXIMA, AGUA_MINIMA, aguaValida } from '../dominio/dieta';
import { mascaraDeNumero, numeroParaTela } from '../dominio/formatos';
import { useAviso } from '../ui/Aviso';
import { Botao } from '../ui/Botao';
import { CampoNumerico } from '../ui/Campos';
import { Alerta, MensagemErro } from '../ui/Estados';
import { errosPorCampo, textoDoErro } from '../ui/erros';
import { Folha } from '../ui/Folha';
import { PainelConfirmacao } from '../ui/PainelConfirmacao';

const ERRO_DA_FAIXA = `De ${numeroParaTela(AGUA_MINIMA, 1)} a ${AGUA_MAXIMA} L, com uma casa decimal.`;

/**
 * Meta de água do treinador no cadastro (docs/planos/agua-meta-do-treinador-21-12.md, decisões 1 e 2): litros com uma casa,
 * de 0,1 a 20 L, a mesma faixa da "Água por dia" da dieta (`aguaValida`). Com a dieta definindo a água, o aviso diz que esta
 * meta só vale quando a dieta não tiver. "Remover meta" pergunta no `PainelConfirmacao`. Fechar com mudança pergunta "Sair
 * sem salvar?"; o 422 do servidor aparece no campo. Quem abre já conferiu `DIETA_ALTERAR`.
 */
export function FolhaMetaDeAgua({ alunoId, atual, dietaLitros, aoFechar, aoMudar }: {
  alunoId: string;
  atual: MetaDeAguaDoTreinador;
  /** A "Água por dia" da dieta publicada em uso, quando há: ela vale no lugar desta. */
  dietaLitros: number | null;
  aoFechar: () => void;
  aoMudar: (meta: MetaDeAguaDoTreinador) => void;
}) {
  const { avisar } = useAviso();
  const salvo = atual.metaMl === null ? null : atual.metaMl / 1000;
  const [litros, setLitros] = useState<number | null>(salvo);
  const [legivel, setLegivel] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const [removendo, setRemovendo] = useState(false);
  const [erroDaRemocao, setErroDaRemocao] = useState<unknown>(null);
  const mudou = litros !== salvo || !legivel;
  const { fechar, aviso } = useFecharComAviso(true, mudou, aoFechar);
  const valido = legivel && litros !== null && aguaValida(litros);
  const doCampo = errosPorCampo(erro).metaMl;
  // O erro da faixa só depois de mexer: abrir sem meta não começa em vermelho.
  const erroDoCampo = doCampo ?? (mudou && (!legivel || (litros !== null && !aguaValida(litros))) ? ERRO_DA_FAIXA : null);
  const motivo = !mudou ? 'Nada mudou.' : litros === null && legivel ? 'Informe a meta em litros.' : null;

  const salvar = () => {
    if (!mudou || !valido || salvando || litros === null) return;
    setSalvando(true);
    setErro(null);
    definirMetaDeAgua(alunoId, Math.round(litros * 1000)).then(
      (meta) => { avisar('Meta de água salva.', 'sucesso'); aoMudar(meta); },
      (e: unknown) => { setSalvando(false); setErro(e); },
    );
  };

  const remover = () => {
    if (removendo) return;
    setRemovendo(true);
    setErroDaRemocao(null);
    removerMetaDeAgua(alunoId).then(
      () => { avisar('Meta de água removida.', 'sucesso'); aoMudar({ metaMl: null, atualizadaEm: null }); },
      (e: unknown) => { setRemovendo(false); setErroDaRemocao(e); },
    );
  };

  return (
    <Folha visivel titulo={salvo === null ? 'Definir meta de água' : 'Alterar meta de água'} aoFechar={fechar}
      rodape={<>
        {salvo === null ? null : <Botao rotulo="Remover meta" tipo="perigo" aoTocar={() => setConfirmarRemocao(true)} desabilitado={salvando} />}
        <Botao rotulo="Cancelar" tipo="secundario" aoTocar={fechar} />
        <Botao rotulo="Salvar meta" aoTocar={salvar} carregando={salvando} desabilitado={!valido || !mudou}
          motivo={erroDoCampo ? undefined : (motivo ?? undefined)} />
      </>}>
      {dietaLitros !== null ? (
        <Alerta tom="atencao" texto={`A dieta atual já define a água (${litrosParaTela(Math.round(dietaLitros * 1000))}); esta meta vale quando a dieta não tiver.`} />
      ) : null}
      <CampoNumerico rotulo="Água por dia" sufixo="L" sufixoNaCaixa valor={litros} aoMudar={(v) => { setLitros(v); setErro(null); }} aoValidade={setLegivel}
        mascara={(t) => mascaraDeNumero(t, 1)} erro={erroDoCampo}
        ajuda="O aluno vê no Início e na Dieta, no lugar da meta dele." autoFocus />
      {erro && !doCampo ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
      {aviso}
      <PainelConfirmacao
        visivel={confirmarRemocao}
        titulo="Remover a meta de água?"
        mensagem={dietaLitros !== null
          ? 'A dieta atual continua definindo a água. Sem ela, vale a meta do próprio aluno, se ele tiver uma.'
          : 'Vale a meta do próprio aluno, se ele tiver uma; sem ela, o aluno vê só o que tomou.'}
        rotuloConfirmar="Remover meta"
        perigo
        carregando={removendo}
        erro={erroDaRemocao ? textoDoErro(erroDaRemocao) : null}
        aoConfirmar={remover}
        aoCancelar={() => { if (!removendo) { setConfirmarRemocao(false); setErroDaRemocao(null); } }}
      />
    </Folha>
  );
}
