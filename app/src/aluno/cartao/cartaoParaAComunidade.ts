import type Svg from 'react-native-svg';

import { ErroApi } from '../../api/cliente';
import { doMesmoDono } from '../../api/dono';
import { enviarImagemAoMural } from '../../comunidade/fotosDoMural';
import { dimensoesDoCartao, type Proporcao } from '../../dominio/cartaoDoTreino';
import { textoDoErro } from '../../ui/erros';
import { textoDoErroDoCartao } from './erroDoCartao';
import { pngDoCartao } from './exportarCartao';

/**
 * O cartão da tela para o "Publicar na comunidade": o PNG e, sem foto da pessoa, a imagem já enviada ao mural como pendente
 * (com foto, quem anexa é ela). Falhou: `motivo` diz por quê e a publicação abre só com o texto; a conta sem permissão de foto
 * (403) não é erro.
 */
export async function cartaoParaAComunidade(svg: Svg | null, proporcao: Proporcao, comFoto: boolean): Promise<{ cartao: string | null; cartaoId: string | null; motivo: string | null }> {
  const meu = doMesmoDono();
  let cartao: string | null = null;
  try {
    cartao = await pngDoCartao(svg, dimensoesDoCartao(proporcao));
    return { cartao, cartaoId: comFoto ? null : await enviarImagemAoMural(cartao, 'aluno', meu), motivo: null };
  } catch (erro) {
    return { cartao, cartaoId: null, motivo: erro instanceof ErroApi ? (erro.status === 403 ? null : textoDoErro(erro)) : textoDoErroDoCartao(erro) };
  }
}
