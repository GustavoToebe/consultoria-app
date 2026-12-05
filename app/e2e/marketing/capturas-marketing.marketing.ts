import { test } from '@playwright/test';

import { registrarCapturasTreinoDieta } from './fatia-01-treino-dieta';
import { registrarCapturasAcompanhamento } from './fatia-02-acompanhamento';
import { registrarCapturasGestao } from './fatia-03-gestao';
import { registrarCapturasAlunoMobile } from './fatia-04-aluno';

test.describe('Painel da Consultoria Aurora (Desktop)', () => {
  test.use({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 2,
    colorScheme: 'dark',
    contextOptions: { reducedMotion: 'reduce' },
  });

  registrarCapturasTreinoDieta(test);
  registrarCapturasAcompanhamento(test);
  registrarCapturasGestao(test);
});

test.describe('App do Aluno — Consultoria Aurora (Mobile)', () => {
  test.use({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    colorScheme: 'dark',
    contextOptions: { reducedMotion: 'reduce' },
  });

  registrarCapturasAlunoMobile(test);
});
