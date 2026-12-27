import type { Instrumentation } from 'next';

/** Next.js calls this for anything a page or action throws. `routePath` is /vouch/[token], never the real address. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  const { report } = await import('@/lib/report');
  await report(error, `${context.routeType === 'action' ? 'running an action on' : 'opening'} ${context.routePath}`);
};
