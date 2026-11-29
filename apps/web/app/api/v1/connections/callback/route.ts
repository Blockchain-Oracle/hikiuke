import { finishConnection } from '@/lib/server/connection-callback';

/** Composio's return address for connects started from the Connections page. */
export function GET(request: Request) {
  return finishConnection(request, '/connections');
}
