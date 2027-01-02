import { useLocalSearchParams } from 'expo-router';

import { TelaDoCiclo } from '../../aluno/ciclo/TelaDoCiclo';

export default function CicloDaAluna() {
  const { revisar } = useLocalSearchParams<{ revisar?: string }>();
  return <TelaDoCiclo revisar={revisar === '1'} />;
}
