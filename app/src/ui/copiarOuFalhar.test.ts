import * as Clipboard from 'expo-clipboard';

import { copiarOuFalhar } from './copiarOuFalhar';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));

it('a recusa do navegador (resolve false) vira rejeição; copiado resolve', async () => {
  jest.mocked(Clipboard.setStringAsync).mockResolvedValueOnce(false);
  await expect(copiarOuFalhar('x')).rejects.toThrow('cópia recusada');
  jest.mocked(Clipboard.setStringAsync).mockResolvedValueOnce(true);
  await expect(copiarOuFalhar('x')).resolves.toBeUndefined();
});
