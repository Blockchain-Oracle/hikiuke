import { forward } from '@/lib/server/old-route';

export default async function RoutinesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string>>;
}) {
  forward('/home', await searchParams, 'routines');
}
