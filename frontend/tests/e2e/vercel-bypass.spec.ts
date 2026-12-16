import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { inspect } from 'node:util';
import { expect, grantVercelBypass, test } from './fixtures';

// Two local servers on different hosts stand in for a protected deployment and a
// third-party API. Nothing leaves the machine, and the secret is a dummy.
const SECRET = 'dummy-bypass-secret';
const BYPASS_HEADERS = ['x-vercel-protection-bypass', 'x-vercel-set-bypass-cookie'];

type Seen = { path: string; headers: IncomingHttpHeaders };

let deployment: Server;
let other: Server;
let deploymentURL = '';
let otherURL = '';
let deploymentSeen: Seen[] = [];
let otherSeen: Seen[] = [];
// When set, the deployment's root redirects off-origin, as a hostile or misconfigured
// deployment might when the setup request arrives, or Vercel does to its sign-in page.
let rootRedirectsAway = false;
// When set, the deployment drops the connection of the numbered request without answering.
let dropRequest: number | null = null;

const listen = (server: Server) =>
  new Promise<number>((resolve) => {
    server.listen(0, () => {
      resolve((server.address() as AddressInfo).port);
    });
  });

test.beforeAll(async () => {
  deployment = createServer((req, res) => {
    const path = req.url ?? '/';
    deploymentSeen.push({ path, headers: req.headers });
    if (deploymentSeen.length === dropRequest) {
      req.socket.destroy();
      return;
    }
    if (path === '/' && rootRedirectsAway) {
      res.writeHead(302, { location: `${otherURL}/stolen` }).end();
      return;
    }
    if (path === '/' && req.headers['x-vercel-protection-bypass'] === SECRET) {
      // Like Vercel: a valid secret plus x-vercel-set-bypass-cookie sets the bypass cookie.
      res.writeHead(200, { 'set-cookie': '_vercel_jwt=granted; Path=/; HttpOnly' }).end('ok');
      return;
    }
    if (path === '/' && !req.headers.cookie?.includes('_vercel_jwt=granted')) {
      res.writeHead(401).end();
      return;
    }
    if (path === '/hop') {
      res.writeHead(302, { location: '/redirect' }).end();
      return;
    }
    if (path === '/redirect') {
      res.writeHead(302, { location: `${otherURL}/landing` }).end();
      return;
    }
    res
      .writeHead(200, { 'content-type': 'text/html' })
      .end(`<script>fetch('${otherURL}/api').then(() => { document.title = 'loaded'; });</script>`);
  });
  other = createServer((req, res) => {
    otherSeen.push({ path: req.url ?? '/', headers: req.headers });
    res
      .writeHead(200, { 'content-type': 'text/html', 'access-control-allow-origin': '*' })
      .end('<title>other origin</title>');
  });
  // Different hostnames, so cookies set for one are never sent to the other.
  deploymentURL = `http://localhost:${(await listen(deployment)).toString()}`;
  otherURL = `http://127.0.0.1:${(await listen(other)).toString()}`;
});

test.afterAll(async () => {
  await Promise.all(
    [deployment, other].map((server) => new Promise((resolve) => server.close(resolve))),
  );
});

test.beforeEach(() => {
  deploymentSeen = [];
  otherSeen = [];
  rootRedirectsAway = false;
  dropRequest = null;
});

const leaked = (seen: Seen[]) =>
  seen.filter(({ headers }) => BYPASS_HEADERS.some((name) => name in headers) || headers.cookie);

test.describe('Vercel protection bypass', () => {
  test('keeps the secret out of the browser and its cookie on the deployment host', async ({
    browser,
    playwright,
  }) => {
    const context = await browser.newContext();
    await grantVercelBypass(context, playwright.request, deploymentURL, SECRET);
    // Only the first setup request, made from Node, carried the secret. The second
    // checked the cookie on its own.
    expect(deploymentSeen.map(({ headers }) => headers['x-vercel-protection-bypass'])).toEqual([
      SECRET,
      undefined,
    ]);
    expect(deploymentSeen[1].headers.cookie).toContain('_vercel_jwt=granted');
    deploymentSeen = [];

    const page = await context.newPage();
    await page.goto(`${deploymentURL}/standings`);
    await expect(page).toHaveTitle('loaded');

    const standings = deploymentSeen.find(({ path }) => path === '/standings');
    expect(standings?.headers.cookie).toContain('_vercel_jwt=granted');
    for (const name of BYPASS_HEADERS) expect(standings?.headers).not.toHaveProperty(name);
    expect(otherSeen.map(({ path }) => path)).toContain('/api');
    expect(leaked(otherSeen)).toEqual([]);
    await context.close();
  });

  test('sends nothing to another origin through a redirect chain', async ({
    browser,
    playwright,
  }) => {
    const context = await browser.newContext();
    await grantVercelBypass(context, playwright.request, deploymentURL, SECRET);
    deploymentSeen = [];

    const page = await context.newPage();
    // Same-origin hop first, then a redirect to the other origin.
    await page.goto(`${deploymentURL}/hop`);
    await expect(page).toHaveTitle('other origin');

    expect(deploymentSeen.map(({ path }) => path)).toEqual(['/hop', '/redirect']);
    for (const { headers } of deploymentSeen) {
      expect(headers.cookie).toContain('_vercel_jwt=granted');
      for (const name of BYPASS_HEADERS) expect(headers).not.toHaveProperty(name);
    }
    expect(otherSeen.map(({ path }) => path)).toEqual(['/landing']);
    expect(leaked(otherSeen)).toEqual([]);
    await context.close();
  });

  test('does not follow a redirect away from the deployment during setup', async ({
    browser,
    playwright,
  }) => {
    rootRedirectsAway = true;
    const context = await browser.newContext();
    await expect(
      grantVercelBypass(context, playwright.request, deploymentURL, SECRET),
    ).rejects.toThrow(`The Vercel bypass cookie did not open ${deploymentURL}: HTTP 302`);

    expect(otherSeen).toEqual([]);
    expect(await context.cookies()).toEqual([]);
    await context.close();
  });

  test('fails with the status, never the secret, when Vercel refuses it', async ({
    browser,
    playwright,
  }) => {
    const context = await browser.newContext();
    const refused = grantVercelBypass(context, playwright.request, deploymentURL, 'wrong-secret');

    await expect(refused).rejects.toThrow(
      `Vercel refused the bypass secret for ${deploymentURL}: HTTP 401`,
    );
    await expect(refused).rejects.not.toThrow(/wrong-secret/);
    expect(await context.cookies()).toEqual([]);
    await context.close();
  });

  for (const [request, sent] of [
    ['secret', SECRET],
    ['cookie', '_vercel_jwt=granted'],
  ]) {
    test(`keeps the ${request} out of the error when that request's connection fails`, async ({
      browser,
      playwright,
    }) => {
      dropRequest = request === 'secret' ? 1 : 2;
      const context = await browser.newContext();
      const error = await grantVercelBypass(
        context,
        playwright.request,
        deploymentURL,
        SECRET,
      ).catch((caught: unknown) => caught);

      expect(deploymentSeen).toHaveLength(dropRequest);
      expect(JSON.stringify(deploymentSeen.at(-1)?.headers)).toContain(sent);
      if (!(error instanceof Error)) throw new Error('Expected the setup to fail');
      expect(error.message).toBe(`Could not reach ${deploymentURL} to set up the Vercel bypass.`);
      expect(error.cause).toBeUndefined();
      expect(`${error.stack ?? ''}${inspect(error)}`).not.toContain(sent);
      await context.close();
    });
  }

  test('does nothing without a secret', async ({ browser, playwright }) => {
    const context = await browser.newContext();
    await grantVercelBypass(context, playwright.request, deploymentURL, undefined);
    expect(deploymentSeen).toEqual([]);

    const page = await context.newPage();
    await page.goto(`${deploymentURL}/hop`);
    await expect(page).toHaveTitle('other origin');

    expect(leaked(deploymentSeen)).toEqual([]);
    expect(leaked(otherSeen)).toEqual([]);
    await context.close();
  });
});
