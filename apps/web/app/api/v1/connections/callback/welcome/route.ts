import { finishConnection } from '@/lib/server/connection-callback';

/** Composio's return address for connects started inside the welcome steps. */
export function GET(request: Request) {
  return finishConnection(request, '/welcome');
}
