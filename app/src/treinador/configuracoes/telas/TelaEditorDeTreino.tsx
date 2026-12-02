import { useState } from 'react';

import type { ModoDoEditor } from '../../../dominio/preferencias';
import { LARGURA_FORMULARIO } from '../../../tema/tokens';
import { Escolha } from '../../../ui/Escolha';
import { MensagemErro } from '../../../ui/Estados';
import { textoDoErro } from '../../../ui/erros';
import { LinhaDeConfiguracao, SecaoDeConfiguracao } from '../../../ui/LinhaDeConfiguracao';
import { useSalvarConsultoria } from '../../marca/useSalvarConsultoria';
import { TelaDaConsultoria, type PropsDoFormulario } from './TelaDaConsultoria';

/** Nome do grupo para o leitor de tela (a linha mostra só "Modo padrão", sob o título da seção). */
const NOME = 'Modo padrão do editor de treino';
const OPCOES: { valor: ModoDoEditor; rotulo: string }[] = [
  { valor: 'SIMPLES', rotulo: 'Simples' },
  { valor: 'AVANCADO', rotulo: 'Avançado' },
];

/**
 * Editor de treino (3.3 de `docs/planos/modo-simples-padrao-e-conta.md`): o modo em que o editor abre para quem ainda não
 * escolheu o próprio (a preferência pessoal fica em Aparência e preferências). Só administrador com `MARCA_ALTERAR` chega
 * aqui (a guarda da Marca). Grava na hora pelo `PUT /consultoria/marca` com o corpo gravado e só `modoDoEditor` por cima
 * (`useSalvarConsultoria`: a versão lida, 409 recarrega); só esta tela manda o campo (3.1: ausente mantém).
 */
export function TelaEditorDeTreino() {
  return (
    <TelaDaConsultoria titulo="Editor de treino" descricao="Como o editor de treino abre para quem ainda não escolheu o próprio modo."
      largura={LARGURA_FORMULARIO} formulario={(p) => <FormEditorDeTreino {...p} />} />
  );
}

function FormEditorDeTreino({ consultoria: c, aoSalvar, aoConflito }: PropsDoFormulario) {
  // A API sempre manda o padrão; ausente (API antiga) é o Avançado, o mesmo que o editor usa.
  const gravado: ModoDoEditor = c.modoDoEditor ?? 'AVANCADO';
  const [pedido, setPedido] = useState<ModoDoEditor | null>(null);
  const { salvar, salvando, erro } = useSalvarConsultoria({ consultoria: c, aoSalvar, aoConflito, sucesso: 'Padrão do editor de treino salvo.' });
  // Durante o envio mostra o que foi tocado; no erro, volta ao gravado.
  const valor = salvando && pedido ? pedido : gravado;
  return (
    <>
      <SecaoDeConfiguracao titulo="Como o editor abre" linhas={[
        <LinhaDeConfiguracao key="modo" nome="Modo padrão"
          descricao="Vale para quem ainda não escolheu o próprio modo. Simples mostra uma linha por exercício; Avançado, a tabela completa. Nenhum treino muda.">
          <Escolha descricao={NOME} opcoes={OPCOES} valor={valor} aoMudar={(modoDoEditor) => {
            if (salvando || modoDoEditor === gravado) return;
            setPedido(modoDoEditor);
            salvar({ modoDoEditor });
          }} />
        </LinhaDeConfiguracao>,
      ]} />
      {erro ? <MensagemErro texto={textoDoErro(erro)} erro={erro} /> : null}
    </>
  );
}
