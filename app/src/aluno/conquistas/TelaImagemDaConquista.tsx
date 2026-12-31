import * as Clipboard from 'expo-clipboard';
import { router, useLocalSearchParams } from 'expo-router';
import { Copy, Users } from 'lucide-react-native';
import { useRef, useState } from 'react';
import type Svg from 'react-native-svg';

import { listarEmblemas } from '../../api/gamificacao';
import { guardarAnexosDoTreino } from '../../comunidade/anexosDoTreino';
import { diaDaConquista, podeCompartilhar } from '../../dominio/conquistasDoCartao';
import { dataParaTela } from '../../dominio/formatos';
import { mostrarViaOvertraining } from '../../dominio/viaOvertraining';
import { useAluno } from '../../offline/AlunoProvider';
import { logoComoDataUri } from '../../pdf/logo';
import { useSessao } from '../../sessao/SessaoProvider';
import { useAviso } from '../../ui/Aviso';
import { Cabecalho } from '../../ui/Cabecalho';
import { textoDoErro } from '../../ui/erros';
import { Esqueleto } from '../../ui/Esqueleto';
import { MensagemErro, Vazio } from '../../ui/Estados';
import { useCarregar } from '../../ui/useCarregar';
import { cartaoParaAComunidade } from '../cartao/cartaoParaAComunidade';
import { CompartilharComEstilo, type ImagemNaTela } from '../cartao/CompartilharComEstilo';
import { useFotoNoCartao } from '../cartao/useFotoNoCartao';
import { TelaDoAluno } from '../TelaDoAluno';

const CONQUISTAS = '/aluno/conquistas';

/** A imagem de um emblema já ganho (`?emblema=`), aberta pelo painel dele em Conquistas: as mesmas opções do treino, sem treino nem elo. */
export function TelaImagemDaConquista() {
  const { emblema: tipo } = useLocalSearchParams<{ emblema?: string }>();
  const { pacote, online } = useAluno();
  const { retornoHabilitado } = useSessao();
  const { avisar } = useAviso();
  const svg = useRef<Svg>(null);
  const [saindo, setSaindo] = useState<'copiar' | 'publicar' | null>(null);
  const emblemas = useCarregar(online && retornoHabilitado ? 'emblemas' : null, () => listarEmblemas());
  const marca = pacote?.pacote.marca ?? null;
  const logo = useCarregar(marca?.logoUrl ?? null, () => logoComoDataUri(marca));
  const foto = useFotoNoCartao(null);
  const emblema = emblemas.dados?.find((e) => e.tipo === tipo && podeCompartilhar(e)) ?? null;
  const cabecalho = <Cabecalho titulo="Imagem da conquista" subtitulo={emblema?.titulo} voltar={CONQUISTAS} />;

  if (!emblema) {
    const verConquistas = { rotulo: 'Ver conquistas', aoTocar: () => router.replace(CONQUISTAS) };
    return (
      <TelaDoAluno bordas={['top']}>
        {cabecalho}
        {!retornoHabilitado ? <Vazio texto="As conquistas não estão disponíveis." />
          : emblemas.dados ? <Vazio titulo="Este emblema não está aqui" texto="Só dá para compartilhar um emblema que você já ganhou. Escolha outro em Conquistas." acao={verConquistas} />
            : !online ? <Vazio texto="Sem conexão: as conquistas precisam de internet." />
              : emblemas.erro ? <MensagemErro texto={textoDoErro(emblemas.erro)} erro={emblemas.erro} tentarDeNovo={emblemas.recarregar} />
                : <Esqueleto texto="Carregando o emblema" cartoes={1} />}
      </TelaDoAluno>
    );
  }

  const data = diaDaConquista(emblema)!;
  const texto = `Nova conquista: ${emblema.titulo}. ${emblema.descricao}`;
  const copiar = async () => {
    setSaindo('copiar');
    try {
      // Na web o `setStringAsync` não rejeita quando o navegador recusa: resolve `false`.
      if ((await Clipboard.setStringAsync(texto)) === false) throw new Error('recusada');
      avisar('Texto copiado', 'sucesso');
    } catch {
      avisar('Não foi possível copiar o texto. Tente de novo.', 'perigo');
    } finally {
      setSaindo(null);
    }
  };
  const publicar = async ({ proporcao, comFoto }: ImagemNaTela) => {
    setSaindo('publicar');
    const { cartao, cartaoId, motivo } = await cartaoParaAComunidade(svg.current, proporcao, comFoto);
    setSaindo(null);
    if (motivo) avisar(`${motivo} A publicação abre sem o cartão.`, 'neutro');
    const treino = guardarAnexosDoTreino({ cartao, cartaoId, cartaoComFoto: comFoto, sessaoId: '', locais: [], noServidor: false });
    router.push({ pathname: '/aluno/comunidade', params: { publicar: 'RESULTADO', treino, texto } });
  };
  return (
    <TelaDoAluno bordas={['top']}>
      {cabecalho}
      <CompartilharComEstilo
        ladoALado
        svg={svg}
        dados={{
          nomeDaConsultoria: marca?.nome ?? '', corPrimaria: marca?.corPrimaria ?? null, logo: logo.dados ?? null, via: mostrarViaOvertraining(marca),
          titulo: emblema.titulo, linhaDoTreino: dataParaTela(data), resumo: '', resumoComVolume: '', numeros: [], exercicios: [], melhores: [], dias: [], sequencia: null,
        }}
        data={data}
        treino={null}
        conquistas={{ estado: 'pronto', emblemas: [emblema], elo: null }}
        foto={foto}
        rotulo="imagem da conquista"
        extras={(imagem) => [
          { rotulo: 'Copiar texto', Icone: Copy, carregando: saindo === 'copiar', aoTocar: () => void copiar() },
          { rotulo: 'Publicar na comunidade', Icone: Users, desabilitado: !online || imagem.transparente, carregando: saindo === 'publicar', aoTocar: () => void publicar(imagem) },
        ]}
        aviso={({ transparente }) => (!online ? 'Sem conexão: a comunidade precisa de internet.' : transparente ? 'A comunidade não aceita fundo transparente: escolha outro fundo.' : null)}
      />
    </TelaDoAluno>
  );
}
