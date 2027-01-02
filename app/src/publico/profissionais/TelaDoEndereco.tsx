import { router, useLocalSearchParams } from 'expo-router';
import { useEffect } from 'react';

import { enderecoPublico } from '../../api/profissionais';
import { NAO_ENCONTRADA, ROTULO_TENTAR_DE_NOVO } from '../../dominio/loja';
import { caminhoDoEndereco, enderecoDigitado, erroDoEndereco } from '../../dominio/paginaDoProfissional';
import { CAMINHO_DA_BUSCA, falhaPublica } from '../../dominio/profissionais';
import { LARGURA_LEITURA_DO_ALUNO } from '../../tema/tokens';
import { Esqueleto } from '../../ui/Esqueleto';
import { LinksDosTermos } from '../../ui/LinksDosTermos';
import { LinkTexto } from '../../ui/LinkTexto';
import { Tela } from '../../ui/Tela';
import { BotaoPublico, TelaPublica } from '../../ui/TelaPublica';
import { useCarregar } from '../../ui/useCarregar';
import TelaDoProfissional from './TelaDoProfissional';

/**
 * `/t/<nome>`: descobre o perfil do nome e mostra a página dele. Link antigo troca o endereço para o nome atual; nome
 * desconhecido, retirado ou suspenso dá a mesma "Página não encontrada.".
 */
export default function TelaDoEndereco() {
  const { nome: bruto } = useLocalSearchParams<{ nome?: string }>();
  // Quem digita com maiúscula ou acento chega ao mesmo lugar; fora do formato não chama a API.
  const digitado = enderecoDigitado(bruto ?? '');
  const nome = erroDoEndereco(digitado) ? null : digitado;
  const destino = useCarregar(nome ? `endereco:${nome}` : null, () => enderecoPublico(nome ?? ''));
  const achado = destino.dadosDeOutraChave ? undefined : destino.dados;

  useEffect(() => {
    if (achado && achado.endereco !== bruto) router.replace(caminhoDoEndereco(achado.endereco));
  }, [achado, bruto]);

  if (!nome || destino.erro) {
    const falha = nome ? falhaPublica(destino.erro) : { ...NAO_ENCONTRADA, podeTentarDeNovo: false };
    return (
      <TelaPublica titulo={falha.titulo} subtitulo={falha.texto}>
        {falha.podeTentarDeNovo ? <BotaoPublico rotulo={ROTULO_TENTAR_DE_NOVO} aoTocar={destino.recarregar} /> : null}
        <LinkTexto href={CAMINHO_DA_BUSCA} texto="Ver outros profissionais" />
        <LinksDosTermos />
      </TelaPublica>
    );
  }
  if (!achado) return <Tela largura={LARGURA_LEITURA_DO_ALUNO}><Esqueleto texto="Carregando o perfil" /></Tela>;
  return <TelaDoProfissional codigoDoEndereco={achado.codigo} />;
}
