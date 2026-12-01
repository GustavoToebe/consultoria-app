'use strict';

/**
 * Apoio de teste (nunca importado pelo app): o ambiente do React Native com `trocarFusoDoAparelho(fuso)` no global do teste. O
 * `process.env` de dentro do teste é uma cópia do Jest e trocar o `TZ` ali não muda o relógio; este arquivo roda fora da
 * caixa de areia e troca o `TZ` do processo de verdade (o Node relê o fuso na hora). Volta ao fuso de antes no fim do arquivo.
 * Uso: `/** @jest-environment ./src/dominio/ambienteComFuso.apoioTeste.js *\/` na primeira linha do teste.
 */
const AmbienteDoReactNative = require('@react-native/jest-preset/jest/react-native-env');

module.exports = class AmbienteComFuso extends AmbienteDoReactNative {
  async setup() {
    await super.setup();
    this.fusoAnterior = process.env.TZ;
    this.global.trocarFusoDoAparelho = (fuso) => { process.env.TZ = fuso; };
  }

  async teardown() {
    if (this.fusoAnterior === undefined) delete process.env.TZ;
    else process.env.TZ = this.fusoAnterior;
    await super.teardown();
  }
};
