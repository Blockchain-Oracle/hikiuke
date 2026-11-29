import { forward } from '@/lib/server/old-route';

/** Connections live in Settings; provider returns (?connected=, ?installation_id=) are kept. */
export default async function ConnectionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  forward('/home', await searchParams, 'connections');
}
