import {toNextJsHandler} from 'better-auth/next-js';
import {auth} from '../../../../../../packages/core/auth.mjs';
export const {GET,POST} = toNextJsHandler(auth);
