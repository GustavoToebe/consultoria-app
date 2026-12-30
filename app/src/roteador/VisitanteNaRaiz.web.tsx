import AsyncStorage from '@react-native-async-storage/async-storage';
import { Redirect } from 'expo-router';
import { useEffect, useState } from 'react';

import { apresentacaoPara } from '../dominio/apresentacao';
import { estaInstalado } from '../pwa/estadoPwa.web';
import { CHAVE_PERFIL } from '../sessao/chavePerfil';
import { Carregando } from '../ui/Estados';
import { Tela } from '../ui/Tela';

/** `/` sem sessão na web: em overtraining.app, a página de apresentação; nos outros casos (`apresentacaoPara`), a escolha de onde entrar. */
export function VisitanteNaRaiz() {
  const [fica, setFica] = useState(false);
  useEffect(() => {
    let ativo = true;
    void AsyncStorage.getItem(CHAVE_PERFIL).catch(() => null).then((perfil) => {
      if (!ativo) return;
      const { hostname, search } = window.location;
      const destino = apresentacaoPara({ hostname, search, instalado: estaInstalado(), temConta: !!perfil });
      // `replace`: o Voltar do navegador não cai de novo nesta tela.
      if (destino) window.location.replace(destino);
      else setFica(true);
    });
    return () => { ativo = false; };
  }, []);
  return fica ? <Redirect href="/entrar" /> : <Tela><Carregando /></Tela>;
}
