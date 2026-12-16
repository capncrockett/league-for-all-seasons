import { test as base, type APIRequest, type BrowserContext } from '@playwright/test';

export { expect } from '@playwright/test';

/**
 * Gives a browser context access to a deployment behind Vercel's "Protection Bypass for
 * Automation" without the secret ever entering the browser.
 *
 * One request from Node goes to the deployment's own origin with the secret and asks
 * Vercel to set its bypass cookie. Redirects are not followed, so the secret can't be
 * carried to another origin. Only the cookies that response set for the deployment's host
 * are copied into the context. The browser scopes those cookies to that host, so Sleeper,
 * ESPN, CDNs, and anything a redirect points at never see the secret or the cookie.
 *
 * It throws if Vercel refuses the secret, or if the cookie doesn't open the deployment,
 * so tests never run against a sign-in page. That check sends only the cookie, and follows
 * no redirect either, because a sign-in page can answer 200.
 *
 * Without a secret this does nothing, so local runs and public deployments are unchanged.
 */
export async function grantVercelBypass(
  context: BrowserContext,
  request: APIRequest,
  deploymentURL: string,
  secret: string | undefined,
): Promise<void> {
  if (!secret) return;
  const { origin, hostname } = new URL(deploymentURL);
  const api = await request.newContext();
  try {
    const granted = await api.get(`${origin}/`, {
      headers: {
        'x-vercel-protection-bypass': secret,
        'x-vercel-set-bypass-cookie': 'samesitenone',
      },
      maxRedirects: 0,
    });
    if (granted.status() >= 400) {
      throw new Error(
        `Vercel refused the bypass secret for ${origin}: HTTP ${granted.status().toString()}`,
      );
    }
    const opened = await api.get(`${origin}/`, { maxRedirects: 0 });
    if (!opened.ok()) {
      throw new Error(
        `The Vercel bypass cookie did not open ${origin}: HTTP ${opened.status().toString()}`,
      );
    }
    const { cookies } = await api.storageState();
    // Defence in depth: keep only cookies the browser would send to the deployment's host.
    const deploymentCookies = cookies.filter((cookie) => {
      const domain = cookie.domain.replace(/^\./, '');
      return hostname === domain || hostname.endsWith(`.${domain}`);
    });
    if (deploymentCookies.length) await context.addCookies(deploymentCookies);
  } finally {
    await api.dispose();
  }
}

type BypassOptions = {
  /** The bypass secret; `.env` and CI supply it as VERCEL_AUTOMATION_BYPASS_SECRET. */
  vercelBypassSecret: string | undefined;
};

/** Every spec imports `test` from here, so the bypass is set up the same way everywhere. */
export const test = base.extend<BypassOptions>({
  vercelBypassSecret: [process.env.VERCEL_AUTOMATION_BYPASS_SECRET || undefined, { option: true }],
  context: async ({ context, baseURL, vercelBypassSecret, playwright }, use) => {
    if (baseURL) await grantVercelBypass(context, playwright.request, baseURL, vercelBypassSecret);
    await use(context);
  },
});
