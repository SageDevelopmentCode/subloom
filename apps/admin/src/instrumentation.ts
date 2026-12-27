import type { Instrumentation } from 'next';

/** Next.js calls this for anything a page, action or route throws. Redirects don't count. */
export const onRequestError: Instrumentation.onRequestError = async (error, _request, context) => {
  const { report } = await import('@/lib/report');
  const doing = context.routeType === 'action' ? 'running an action on' : 'opening';
  await report(error, `${doing} ${context.routePath}`);
};
