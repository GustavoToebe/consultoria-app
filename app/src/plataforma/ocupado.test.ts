/* eslint-disable @typescript-eslint/no-require-imports */
import { emMemoria } from '../offline/armazenamento';
import { RepositorioChaveValor } from '../offline/repositorioLocal';
import { motivosDeOcupacao, ocupadoAte, registrarOcupacao } from './ocupado';

jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

describe('sinal de ocupado', () => {
  it('soma as marcas lidas na hora e solta a promessa que termina bem ou mal', async () => {
    let descansando = true;
    const soltar = registrarOcupacao(() => (descansando ? 'descanso' : null));
    expect(motivosDeOcupacao()).toEqual(['descanso']);
    descansando = false;
    expect(motivosDeOcupacao()).toEqual([]);
    soltar();
    const falha = ocupadoAte('envio', Promise.reject(new Error('sem rede')));
    expect(motivosDeOcupacao()).toEqual(['envio']);
    await expect(falha).rejects.toThrow('sem rede');
    expect(motivosDeOcupacao()).toEqual([]);
  });

  it('gravação no aparelho em curso conta como ocupado até terminar', async () => {
    let gravar!: () => void;
    const kv = emMemoria();
    const lenta = { ...kv, gravar: (c: string, v: string) => new Promise<void>((ok) => { gravar = () => void kv.gravar(c, v).then(ok); }) };
    const repo = new RepositorioChaveValor(lenta, 'aluno-ficticio', () => 'id');
    const escrita = repo.salvarListaDeCompras(null as never);
    await new Promise((ok) => setImmediate(ok));
    expect(motivosDeOcupacao()).toContain('gravando');
    gravar();
    await escrita;
    await new Promise((ok) => setImmediate(ok));
    expect(motivosDeOcupacao()).toEqual([]);
  });
});
