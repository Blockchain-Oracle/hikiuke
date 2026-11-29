import { forward } from '@/lib/server/old-route';

/** Everything the agent did is now the thread list. */
export default async function ActivityPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  forward('/home', await searchParams);
}
