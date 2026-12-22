import { ImagePlus, Trash2 } from 'lucide-react-native';
import { useRef, useState } from 'react';
import { StyleSheet, View, type TextInput } from 'react-native';

import { enviarAvatarDoAgente, removerAvatarDoAgente, salvarIdentidadeDoAgente } from '../../api/rotas';
import type { IdentidadeDoAgente } from '../../api/tipos';
import { FotoRecusada } from '../../aluno/atualizacao/fotos/prepararFoto';
import { erroDoNomeDoAgente, FORMAS_DO_AGENTE, formasDisponiveis, NOME_MAXIMO_DO_AGENTE, TONS_DO_AGENTE } from '../../dominio/agente';
import { useSessao } from '../../sessao/SessaoProvider';
import { useTema } from '../../tema/TemaProvider';
import { espaco, RAIO_CONTROLE } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { gravarNaSessao } from '../../ui/cacheDaSessao';
import { Campo, MensagemDeErro } from '../../ui/Campo';
import { CampoLeitura } from '../../ui/CampoLeitura';
import { Cartao } from '../../ui/Cartao';
import { Escolha } from '../../ui/Escolha';
import { EscolhaEmCartoes } from '../../ui/EscolhaEmCartoes';
import { errosPorCampo, focarPrimeiroComErro, textoDoErro } from '../../ui/erros';
import { PainelConfirmacao } from '../../ui/PainelConfirmacao';
import { Texto } from '../../ui/Texto';
import { RodapeDeSalvar } from '../marca/RodapeDeSalvar';
import { CHAVE_DA_IDENTIDADE } from './agente';
import { AvatarDoAgente } from './AvatarDoAgente';
import { escolherImagemDoAgente } from './escolherImagemDoAgente';

type Editavel = Pick<IdentidadeDoAgente, 'nome' | 'estiloAvatar' | 'tom'>;

const erroDaImagem = (e: unknown): string => (e instanceof FotoRecusada ? e.message : errosPorCampo(e).arquivo ?? textoDoErro(e));

/**
 * Nome, aparência e jeito de responder. O rascunho guarda só o que mudou: a imagem é salva no envio (a API já passa a usá-la)
 * e não apaga o nome que está sendo escrito. O que se salva vai ao cache da sessão, e o botão do topo e o painel mudam juntos.
 */
export function FormularioDaIdentidade({ dados, podeAlterar }: { dados: IdentidadeDoAgente; podeAlterar: boolean }) {
  const { cores } = useTema();
  const { avisar } = useAviso();
  const { marca } = useSessao();
  const [rascunho, setRascunho] = useState<Partial<Editavel>>({});
  const [ocupado, setOcupado] = useState<'salvar' | 'imagem' | 'remover' | null>(null);
  const [confirmarRemocao, setConfirmarRemocao] = useState(false);
  const [erro, setErro] = useState<unknown>(null);
  const [erroNaImagem, setErroNaImagem] = useState<string | null>(null);
  const campoDoNome = useRef<TextInput>(null);

  const atual: IdentidadeDoAgente = { ...dados, ...rascunho };
  const alterado = atual.nome.trim() !== dados.nome || atual.estiloAvatar !== dados.estiloAvatar || atual.tom !== dados.tom;
  const erroDoNome = erroDoNomeDoAgente(atual.nome);
  const doServidor = errosPorCampo(erro);
  const mudar = (parte: Partial<Editavel>) => { setRascunho((r) => ({ ...r, ...parte })); setErro(null); };
  const rotuloDaForma = FORMAS_DO_AGENTE.find((f) => f.valor === atual.estiloAvatar)?.rotulo;
  const tom = TONS_DO_AGENTE.find((t) => t.valor === atual.tom);

  const guardar = (nova: IdentidadeDoAgente) => gravarNaSessao(CHAVE_DA_IDENTIDADE, nova);
  const semForma = ({ estiloAvatar: _forma, ...resto }: Partial<Editavel>) => resto;

  const salvar = async () => {
    if (ocupado || erroDoNome) return;
    setOcupado('salvar');
    setErro(null);
    try {
      guardar(await salvarIdentidadeDoAgente({ nome: atual.nome.trim(), estiloAvatar: atual.estiloAvatar, tom: atual.tom }));
      setRascunho({});
      avisar('Assistente salvo.', 'sucesso');
    } catch (e) {
      setErro(e);
      focarPrimeiroComErro(errosPorCampo(e), [['nome', campoDoNome]]);
    } finally {
      setOcupado(null);
    }
  };

  const enviarImagem = async () => {
    if (ocupado) return;
    setErroNaImagem(null);
    setOcupado('imagem');
    try {
      const arquivo = await escolherImagemDoAgente();
      if (!arquivo) return;
      guardar(await enviarAvatarDoAgente(arquivo));
      setRascunho(semForma);
      avisar('Imagem do assistente salva.', 'sucesso');
    } catch (e) {
      setErroNaImagem(erroDaImagem(e));
    } finally {
      setOcupado(null);
    }
  };

  const removerImagem = async () => {
    setErroNaImagem(null);
    setOcupado('remover');
    try {
      guardar(await removerAvatarDoAgente());
      setRascunho(semForma);
      avisar('Imagem do assistente removida.', 'sucesso');
    } catch (e) {
      setErroNaImagem(erroDaImagem(e));
    } finally {
      setOcupado(null);
      setConfirmarRemocao(false);
    }
  };

  const previa = (
    <View testID="previa-do-agente" style={[estilos.previa, { backgroundColor: cores.superficie2 }]}>
      <AvatarDoAgente identidade={atual} tamanho={56} />
      <View style={estilos.previaTextos}>
        <Texto variante="bloco" numberOfLines={1}>{atual.nome.trim() || 'Sem nome'}</Texto>
        <Texto variante="suave">{tom?.descricao}</Texto>
      </View>
    </View>
  );

  if (!podeAlterar) {
    return (
      <Cartao titulo="Identidade" descricao="Para mudar o nome ou a aparência, peça a quem administra a consultoria.">
        {previa}
        <CampoLeitura rotulo="Nome" valor={dados.nome} />
        <CampoLeitura rotulo="Aparência" valor={rotuloDaForma} />
        <CampoLeitura rotulo="Jeito de responder" valor={tom?.rotulo} />
      </Cartao>
    );
  }

  const geral = erro && !doServidor.nome && !doServidor.estiloAvatar && !doServidor.tom ? textoDoErro(erro) : null;
  return (
    <>
      <Cartao titulo="Identidade">
        {previa}
        <Campo ref={campoDoNome} rotulo="Nome" valor={atual.nome} aoMudar={(nome) => mudar({ nome })} maxLength={NOME_MAXIMO_DO_AGENTE}
          autoCorrect={false} autoComplete="off" ajuda={`Até ${NOME_MAXIMO_DO_AGENTE} caracteres.`} erro={doServidor.nome ?? erroDoNome} />
        <View style={estilos.grupo}>
          <Escolha rotulo="Aparência" chips opcoes={formasDisponiveis(!!marca?.logoUrl, dados.temAvatarProprio)} valor={atual.estiloAvatar}
            aoMudar={(estiloAvatar) => mudar({ estiloAvatar })} erro={doServidor.estiloAvatar ?? null} />
          <View style={estilos.botoes}>
            <Botao rotulo={dados.temAvatarProprio ? 'Trocar imagem' : 'Enviar imagem'} tipo="secundario" tamanho="pequeno" Icone={ImagePlus}
              carregando={ocupado === 'imagem'} desabilitado={!!ocupado && ocupado !== 'imagem'} motivo="Aguarde a outra mudança terminar." aoTocar={() => void enviarImagem()} />
            {dados.temAvatarProprio ? (
              <Botao rotulo="Remover imagem" tipo="perigoTexto" tamanho="pequeno" Icone={Trash2} desabilitado={!!ocupado} motivo="Aguarde a outra mudança terminar."
                aoTocar={() => setConfirmarRemocao(true)} />
            ) : null}
          </View>
          <Texto variante="pequeno">A imagem é salva assim que é enviada. A que passar de 512 px é reduzida.</Texto>
          {erroNaImagem ? <MensagemDeErro erro={erroNaImagem} /> : null}
        </View>
        <EscolhaEmCartoes rotulo="Jeito de responder" valor={atual.tom} aoMudar={(novo) => mudar({ tom: novo })}
          opcoes={TONS_DO_AGENTE.map((t) => ({ valor: t.valor, titulo: t.rotulo, descricao: t.descricao }))} />
        {geral ? <MensagemDeErro erro={geral} /> : null}
      </Cartao>
      <RodapeDeSalvar alterado={alterado} rotulo="Salvar assistente" aoSalvar={() => void salvar()} salvando={ocupado === 'salvar'}
        motivo={erroDoNome ? 'Confira o nome do assistente.' : ocupado && ocupado !== 'salvar' ? 'Aguarde a imagem.' : null}
        aoCancelar={() => { setRascunho({}); setErro(null); }} />
      <PainelConfirmacao visivel={confirmarRemocao} titulo="Remover a imagem do assistente?" mensagem="Ele volta à forma Orbe, na cor da consultoria."
        rotuloConfirmar="Remover imagem" perigo carregando={ocupado === 'remover'} aoConfirmar={() => void removerImagem()} aoCancelar={() => setConfirmarRemocao(false)} />
    </>
  );
}

const estilos = StyleSheet.create({
  previa: { flexDirection: 'row', alignItems: 'center', gap: espaco(1.5), padding: espaco(1.5), borderRadius: RAIO_CONTROLE },
  previaTextos: { flexShrink: 1, minWidth: 0, gap: espaco(0.25) },
  grupo: { gap: espaco(1) },
  botoes: { flexDirection: 'row', flexWrap: 'wrap', gap: espaco(1) },
});
