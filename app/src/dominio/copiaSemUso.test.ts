import { copiaSemUsoDeveSair, DIAS_SEM_USO_DA_COPIA } from './copiaSemUso';

const DIA = 86_400_000;
const USO = Date.parse('2026-09-01T12:00:00Z');
const depois = (dias: number) => USO + dias * DIA;
const caso = (parte: Partial<Parameters<typeof copiaSemUsoDeveSair>[0]> = {}) =>
  copiaSemUsoDeveSair({ ultimoUso: USO, agoraPc: depois(120), agoraServidor: depois(120), esperandoEnvio: false, ...parte });

describe('copiaSemUsoDeveSair', () => {
  it('sai aos 90 dias sem uso, e não antes', () => {
    expect(DIAS_SEM_USO_DA_COPIA).toBe(90);
    expect(caso({ agoraPc: depois(90), agoraServidor: depois(90) })).toBe(true);
    expect(caso({ agoraPc: depois(90) - 1, agoraServidor: depois(90) - 1 })).toBe(false);
  });

  it('com algo esperando envio nunca sai, nem depois de anos', () => {
    expect(caso({ agoraPc: depois(900), agoraServidor: depois(900), esperandoEnvio: true })).toBe(false);
  });

  it('sem conseguir ler as pendências, fica', () => {
    expect(caso({ esperandoEnvio: null })).toBe(false);
  });

  it('relógio do PC adiantado: quem confirma é o servidor', () => {
    expect(caso({ agoraPc: depois(900), agoraServidor: depois(1) })).toBe(false);
    expect(caso({ agoraPc: depois(900), agoraServidor: null })).toBe(false);
    expect(caso({ agoraServidor: Number.NaN })).toBe(false);
  });

  it('relógio do PC atrasado também segura', () => {
    expect(caso({ agoraPc: depois(1) })).toBe(false);
  });

  it('último uso desconhecido, ilegível ou no futuro: fica', () => {
    expect(caso({ ultimoUso: null })).toBe(false);
    expect(caso({ ultimoUso: Number.NaN })).toBe(false);
    expect(caso({ ultimoUso: depois(500) })).toBe(false);
  });
});
