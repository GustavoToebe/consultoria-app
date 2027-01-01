import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { avaliarConsultoria, type AvaliacaoDoAluno } from '../../api/paginaDaConsultoria';
import {
  avaliacaoMudou, LETRAS_DA_AVALIACAO, opcoesDeExibicao, rascunhoDaAvaliacao, type RascunhoDaAvaliacao,
} from '../../dominio/paginaDaConsultoria';
import { espaco } from '../../tema/tokens';
import { useAviso } from '../../ui/Aviso';
import { Botao } from '../../ui/Botao';
import { CampoQueCresce } from '../../ui/CampoQueCresce';
import { Interruptor } from '../../ui/Campos';
import { Cartao } from '../../ui/Cartao';
import { ContadorDeCaracteres } from '../../ui/ContadorDeCaracteres';
import { Escolha } from '../../ui/Escolha';
import { MensagemErro } from '../../ui/Estados';
import { EscolhaDeEstrelas } from '../../ui/Estrelas';
import { useGuardaDeSaida } from '../../ui/GuardaDeSaida';
import { LinhaDeAcoes } from '../../ui/LinhaDeAcoes';
import { Texto } from '../../ui/Texto';
import { separarErros } from '../../ui/erros';
import { BotaoRetirar } from './RetirarDaPagina';

const CAMPOS = ['nota', 'texto', 'publicar', 'exibicao'] as const;

/**
 * A nota de 1 a 5 e o texto. Nada vem ligado; quem não tem 18 anos (ou está sem a data de nascimento) só aparece anônimo. Quem pode
 * avaliar é o servidor que decide (`podeAvaliar` e a recusa do envio): o aviso aparece aqui, com o que foi escrito no lugar.
 */
export function BlocoDaAvaliacao({ dados, aoMudar }: { dados: AvaliacaoDoAluno; aoMudar: (d: AvaliacaoDoAluno) => void }) {
  const { avisar } = useAviso();
  const [inicial, setInicial] = useState(() => rascunhoDaAvaliacao(dados));
  const [r, setR] = useState<RascunhoDaAvaliacao>(inicial);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [geral, setGeral] = useState<string | null>(null);
  const [salvando, setSalvando] = useState(false);

  const mudar = (parte: Partial<RascunhoDaAvaliacao>) => {
    setR((atual) => ({ ...atual, ...parte }));
    setErros((atual) => Object.fromEntries(Object.entries(atual).filter(([campo]) => !(campo in parte))));
    setGeral(null);
  };
  const recomecar = (d: AvaliacaoDoAluno) => {
    const novo = rascunhoDaAvaliacao(d);
    setInicial(novo);
    setR(novo);
    setErros({});
    setGeral(null);
    aoMudar(d);
  };

  const salvar = async (): Promise<boolean> => {
    if (r.nota === null) { setErros({ nota: 'Escolha de 1 a 5 estrelas.' }); return false; }
    setSalvando(true);
    setErros({});
    setGeral(null);
    try {
      recomecar(await avaliarConsultoria({ nota: r.nota, texto: r.texto.trim(), publicar: r.publicar, exibicao: r.exibicao }));
      avisar('Avaliação salva.', 'sucesso');
      return true;
    } catch (e) {
      const separados = separarErros(e, CAMPOS);
      setErros(separados.campos);
      setGeral(separados.geral);
      return false;
    } finally {
      setSalvando(false);
    }
  };
  useGuardaDeSaida(JSON.stringify(r) !== JSON.stringify(inicial), salvar, { nome: 'Avaliação da consultoria' });

  const opcoes = opcoesDeExibicao(dados);
  const semMudanca = !avaliacaoMudou(r, dados);
  return (
    <Cartao titulo="Sua avaliação">
      <View style={estilos.partes}>
        {dados.podeAvaliar ? null : (
          <Texto>Você ainda não pode avaliar. Para avaliar, você precisa ter pelo menos um plano publicado e 14 dias de acompanhamento.</Texto>
        )}
        <EscolhaDeEstrelas rotulo="Sua nota" valor={r.nota} aoMudar={(nota) => mudar({ nota })} erro={erros.nota} />
        <View style={estilos.campo}>
          <CampoQueCresce rotulo="Comentário (opcional)" linhas={3} maximoDeLinhas={10} valor={r.texto} aoMudar={(texto) => mudar({ texto })}
            maxLength={LETRAS_DA_AVALIACAO} erro={erros.texto} ajuda="Não escreva telefone, e-mail nem documento." />
          <ContadorDeCaracteres usados={r.texto.length} maximo={LETRAS_DA_AVALIACAO} />
        </View>
        <Interruptor rotulo="Mostrar na página pública" valor={r.publicar} aoMudar={(publicar) => mudar({ publicar })}
          ajuda="A nota entra na média e o texto pode aparecer, se a consultoria o escolher." />
        {r.publicar ? null : (
          <Texto variante="pequeno">Mesmo fora da página, a consultoria pode ver a sua avaliação ao exportar os seus dados.</Texto>
        )}
        {erros.publicar ? <MensagemErro texto={erros.publicar} /> : null}
        {r.publicar ? (
          <View style={estilos.campo}>
            {opcoes.length > 1 ? (
              <Escolha rotulo="Como você aparece" opcoes={opcoes} valor={r.exibicao} aoMudar={(exibicao) => mudar({ exibicao })} erro={erros.exibicao} />
            ) : (
              <>
                <Texto variante="rotulo">Como você aparece: anônimo</Texto>
                <Texto variante="pequeno">Nome e iniciais são só para quem tem 18 anos ou mais, pela data de nascimento do cadastro.</Texto>
                {erros.exibicao ? <MensagemErro texto={erros.exibicao} /> : null}
              </>
            )}
            {r.exibicao === 'ANONIMO' ? (
              <Texto variante="pequeno">Anônimo vale para o público: a consultoria ainda pode saber que a avaliação é sua ao exportar os seus dados.</Texto>
            ) : null}
          </View>
        ) : null}
        {geral ? <MensagemErro texto={geral} /> : null}
        <LinhaDeAcoes>
          <Botao rotulo="Salvar avaliação" carregando={salvando} desabilitado={!dados.podeAvaliar || semMudanca}
            motivo={dados.podeAvaliar ? 'Nada mudou na avaliação.' : 'Você ainda não pode avaliar.'} aoTocar={() => { void salvar(); }} />
          {dados.avaliacao ? <BotaoRetirar oque="avaliacao" aoRetirar={() => recomecar({ ...dados, avaliacao: null })} /> : null}
        </LinhaDeAcoes>
      </View>
    </Cartao>
  );
}

const estilos = StyleSheet.create({ partes: { gap: espaco(2) }, campo: { gap: espaco(0.5) } });
