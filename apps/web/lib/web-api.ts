import { createApi } from '@hikiuke/api-client/client';

/** Same-origin client for the web app; the session cookie authenticates it. */
export const api = createApi({ baseUrl: '' });
