import { test as base, type BrowserContext } from '@playwright/test';

export { expect } from '@playwright/test';

const BYPASS_SECRET_HEADER = 'x-vercel-protection-bypass';
const BYPASS_COOKIE_HEADER = 'x-vercel-set-bypass-cookie';

/**
 * Sends Vercel's "Protection Bypass for Automation" headers only on requests to the
 * deployment under test. Context-wide extraHTTPHeaders would also attach the secret
 * to Sleeper, ESPN and CDN requests. Without a secret this adds nothing, so public
 * deployments and local runs are untouched.
 */
export async function scopeVercelBypass(
  context: BrowserContext,
  deploymentOrigin: string,
  secret: string | undefined,
): Promise<void> {
  if (!secret) return;
  await context.route(
    (url) => url.origin === deploymentOrigin,
    (route) =>
      route.fallback({
        headers: {
          ...route.request().headers(),
          [BYPASS_SECRET_HEADER]: secret,
          [BYPASS_COOKIE_HEADER]: 'samesitenone',
        },
      }),
  );
}

type BypassOptions = {
  /** The bypass secret; `.env` and CI supply it as VERCEL_AUTOMATION_BYPASS_SECRET. */
  vercelBypassSecret: string | undefined;
};

/** Every spec imports `test` from here, so the bypass is scoped the same way everywhere. */
export const test = base.extend<BypassOptions>({
  vercelBypassSecret: [process.env.VERCEL_AUTOMATION_BYPASS_SECRET || undefined, { option: true }],
  context: async ({ context, baseURL, vercelBypassSecret }, use) => {
    if (baseURL) await scopeVercelBypass(context, new URL(baseURL).origin, vercelBypassSecret);
    await use(context);
  },
});
