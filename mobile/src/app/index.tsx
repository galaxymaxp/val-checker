import { Redirect } from 'expo-router';

import { config } from '@/lib/config';
import { useSession } from '@/lib/session';

/** The launch URL: send the app to the screen that fits its state. */
export default function Index() {
  const { session } = useSession();

  if (config === null) return <Redirect href="/setup" />;
  return <Redirect href={session ? '/collection' : '/sign-in'} />;
}
