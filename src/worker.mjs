/**
 * Cloudflare Workers entry point. Generated bundle target: dist/worker.mjs.
 */

import { handleRequest } from './app.mjs';

const worker = {
  async fetch(request, env, ctx) {
    return handleRequest(request, env, ctx);
  },
};

export default worker;
