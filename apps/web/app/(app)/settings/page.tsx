import { forward } from '@/lib/server/old-route';

/** Settings live in the left column; `?added=` (a new sign-in method) opens Account. */
export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  const search = await searchParams;
  forward('/home', search, search.added ? 'account' : 'root');
}
