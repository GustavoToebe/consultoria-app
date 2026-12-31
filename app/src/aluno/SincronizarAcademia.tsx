import NetInfo from '@react-native-community/netinfo';
import { useCallback, useEffect, useRef } from 'react';

import { doMesmoDono } from '../api/dono';
import { academiaDoAluno, enviarAcademiaDoAluno } from '../api/rotas';
import { mesmaAcademia } from '../dominio/academiaSincronizada';
import { criarSincronizacaoDaAcademia } from '../offline/academiaNaConta';
import { useTema } from '../tema/TemaProvider';

/**
 * Leva a academia do aluno à conta e traz a de outro celular: ao abrir, quando a rede volta e quando ele muda algo aqui.
 * Não desenha nada.
 */
export function SincronizarAcademia() {
  const { preferencias, preferenciasLidas, escolherPreferencia } = useTema();
  const atual = useRef({ preferencias, escolherPreferencia });
  useEffect(() => {
    atual.current = { preferencias, escolherPreferencia };
  });
  const envio = useRef<(() => Promise<void>) | null>(null);
  const vivo = useRef(true);
  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);
  const sincronizar = useCallback(() => {
    if (envio.current) return envio.current();
    const meu = doMesmoDono();
    envio.current = criarSincronizacaoDaAcademia({
      buscar: () => meu(academiaDoAluno),
      enviar: (corpo) => meu(() => enviarAcademiaDoAluno(corpo)),
      ler: () => atual.current.preferencias,
      guardar: (parcial) => {
        atual.current.preferencias = { ...atual.current.preferencias, ...parcial };
        atual.current.escolherPreferencia(parcial);
      },
      vivo: () => vivo.current,
    });
    return envio.current();
  }, []);
  useEffect(() => {
    if (!preferenciasLidas) return;
    void sincronizar();
    return NetInfo.addEventListener((estado) => {
      if (estado.isConnected) void sincronizar();
    });
  }, [preferenciasLidas, sincronizar]);
  const { academia, tipoDeEquipamentoPorExercicio: equipamentos, academiaNaConta: base } = preferencias;
  useEffect(() => {
    if (preferenciasLidas && base && !mesmaAcademia({ academia, equipamentos }, base)) void sincronizar();
  }, [preferenciasLidas, academia, equipamentos, base, sincronizar]);
  return null;
}
