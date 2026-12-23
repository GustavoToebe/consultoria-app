import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { salvarIdentidadeDoAgente } from '../../api/rotas';
import type { IdentidadeDoAgente } from '../../api/tipos';
import { erroDoNomeDoAgente, NOME_MAXIMO_DO_AGENTE, TONS_DO_AGENTE } from '../../dominio/agente';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { gravarNaSessao } from '../../ui/cacheDaSessao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { errosPorCampo, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { Texto } from '../../ui/Texto';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { CHAVE_DA_IDENTIDADE } from './agente';
import { SimboloDoOver } from './SimboloDoOver';

type Editavel = Pick<IdentidadeDoAgente, 'nome' | 'tom'>;

/**
 * Nome e jeito de responder; o símbolo é sempre o do Overtraining. O rascunho guarda só o que mudou, e o que se salva vai ao
 * cache da sessão: o balão e a conversa mudam juntos.
 */
export function FormularioDaIdentidade({ dados, podeAlterar }: { dados: IdentidadeDoAgente; podeAlterar: boolean }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const [rascunho, setRascunho] = useState<Partial<Editavel>>({});
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const campoDoNome = useRef<TextInput>(null);

  const atual: IdentidadeDoAgente = { ...dados, ...rascunho };
  const alterado = atual.nome.trim() !== dados.nome || atual.tom !== dados.tom;
  const erroDoNome = erroDoNomeDoAgente(atual.nome);
  const doServidor = errosPorCampo(erro);
  const mudar = (parte: Partial<Editavel>) => { setRascunho((r) => ({ ...r, ...parte })); setErro(null); };
  const tom = TONS_DO_AGENTE.find((t) => t.valor === atual.tom);

  const salvar = async () => {
    if (salvando || erroDoNome) return;
    setSalvando(true);
    setErro(null);
    try {
      // A API ainda guarda uma aparência, que a tela não usa: volta a que veio.
      gravarNaSessao(CHAVE_DA_IDENTIDADE, await salvarIdentidadeDoAgente({ nome: atual.nome.trim(), estiloAvatar: dados.estiloAvatar, tom: atual.tom }));
      setRascunho({});
      avisar('Assistente salvo.', 'sucesso');
    } catch (e) {
      setErro(e);
      focarPrimeiroComErro(errosPorCampo(e), [['nome', campoDoNome]]);
    } finally {
      setSalvando(false);
    }
  };

  const previa = (
    <View testID="previa-do-agente" style={[estilos.previa, { backgroundColor: cores.superficie2 }]}>
      <SimboloDoOver tamanho={56} />
      <View style={estilos.previaTextos}>
        <Texto variante="bloco" numberOfLines={1}>{atual.nome.trim() || 'Sem nome'}</Texto>
        <Texto variante="suave">{tom?.descricao}</Texto>
      </View>
    </View>
  );

  if (!podeAlterar) {
    return (
      <Cartao titulo="Identidade" descricao="Para mudar o nome ou o jeito de responder, peça a quem administra a consultoria.">
        {previa}
        <CampoLeitura rotulo="Nome" valor={dados.nome} />
        <CampoLeitura rotulo="Jeito de responder" valor={tom?.rotulo} />
      </Cartao>
    );
  }

  const geral = erro && !doServidor.nome && !doServidor.tom ? textoDoErro(erro) : null;
  return (
    <>
      <Cartao titulo="Identidade">
        {previa}
        <Campo ref={campoDoNome} rotulo="Nome" valor={atual.nome} aoMudar={(nome) => mudar({ nome })} maxLength={NOME_MAXIMO_DO_AGENTE}
          autoCorrect={false} autoComplete="off" ajuda={`Até ${NOME_MAXIMO_DO_AGENTE} caracteres.`} erro={doServidor.nome ?? erroDoNome} />
        <EscolhaEmCartoes rotulo="Jeito de responder" valor={atual.tom} aoMudar={(novo) => mudar({ tom: novo })}
          opcoes={TONS_DO_AGENTE.map((t) => ({ valor: t.valor, titulo: t.rotulo, descricao: t.descricao }))} />
        {geral ? <MensagemDeErro erro={geral} /> : null}
      </Cartao>
      <RodapeDeSalvar alterado={alterado} rotulo="Salvar assistente" aoSalvar={() => void salvar()} salvando={salvando}
        motivo={erroDoNome ? 'Confira o nome do assistente.' : null}
        aoCancelar={() => { setRascunho({}); setErro(null); }} />
    </>
  );
}

const estilos = StyleSheet.create({
  previa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
  previaTextos: { flexShrink: 1, minWidth: 0, gap: espaco(0.25) },
});
