import { forward } from '@/lib/server/old-route';

/** Decisions now wait in the right rail beside your agent. */
export default async function NeedsYouPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  forward('/home', await searchParams);
}
