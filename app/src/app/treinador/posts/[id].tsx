import { useLocalSearchParams } from 'expo-router';

import { TelaDoPost } from '../../../treinador/posts/TelaDoPost';

export default function PostAberto() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <TelaDoPost key={id} id={id} />;
}
