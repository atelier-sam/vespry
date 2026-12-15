/**
 * vespry-donors — Worker du mur des soutiens.
 *
 * Routes :
 *   GET  /donors           → flux public (DonorFeed), CORS ouvert, cache 60 s.
 *                            `?project=<id>` : mur d'un autre projet (défaut vespry).
 *   GET  /donate           → renvoie vers la page de soutien du site.
 *   POST /checkout         → crée une session Stripe Checkout → { url },
 *                            ou { clientSecret } avec `embedded: true`.
 *                            `project` (facultatif, liste fermée de projects.ts).
 *   POST /stripe/webhook   → ingestion Stripe (auth : signature HMAC).
 *   GET  /checkout/success → page de retour (don réussi).
 *   GET  /checkout/cancel  → page de retour (don annulé).
 *   POST /kofi/webhook     → ingestion Ko-Fi (auth : verification_token).
 *   POST /github/webhook   → ingestion GitHub Sponsors (auth : HMAC-SHA256).
 *   GET  /admin/list       → liste complète, masqués inclus (auth : ADMIN_SECRET).
 *   POST /admin/hide       → masque une entrée { seq } (auth : ADMIN_SECRET).
 *
 * Aucune donnée nominative n'est exposée sans le consentement du donateur
 * (`is_public`). Les montants ne sont jamais stockés ni renvoyés.
 */
import { getFeed, hideDonor, insertDonor, listAll } from './donors';
import { parseGithub, verifyGithubSignature } from './github';
import { parseKofi } from './kofi';
import { cleanText, MAX_MESSAGE, MAX_NAME } from './moderation';
import { DEFAULT_CENTS, donatePage, parseDonateForm, presetFromQuery } from './donate-page';
import { cancelPage, successPage } from './pages';
import { DEFAULT_PROJECT, resolveProject, resolveReturnUrl, VESPRY } from './projects';
import { handleSchemaReport, listReportedFields } from './schema-reports';
import {
  createCheckoutSession,
  parseStripeEvent,
  validAmount,
  verifyStripeSignature,
} from './stripe';

export interface Env {
  DB: D1Database;
  /** Jeton fourni par Ko-Fi (réglages Webhooks). */
  KOFI_VERIFICATION_TOKEN: string;
  /** Secret partagé du webhook GitHub Sponsors. */
  GITHUB_WEBHOOK_SECRET: string;
  /** Jeton d'administration (masquage manuel d'entrées). */
  ADMIN_SECRET: string;
  /** Clé secrète Stripe (`sk_live_…`). */
  STRIPE_SECRET_KEY: string;
  /** Secret de signature du webhook Stripe (`whsec_…`). */
  STRIPE_WEBHOOK_SECRET: string;
  /** PAT GitHub avec `issues:write` — pour la création auto d'issues
   *  depuis les rapports de schéma. Optionnel : si absent, on stocke
   *  la signature en base mais on n'ouvre pas d'issue. */
  GITHUB_TOKEN?: string;
  /** `owner/repo` cible des issues automatiques. Défaut : atelier-sam/vespry. */
  GITHUB_REPO?: string;
}

const CORS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization',
};

function json(
  data: unknown,
  status = 200,
  extra: Record<string, string> = {},
): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS, ...extra },
  });
}

/** Ingestion d'un don Ko-Fi. */
async function handleKofi(req: Request, env: Env): Promise<Response> {
  const payload = parseKofi(await req.text());
  if (!payload) return json({ error: 'bad payload' }, 400);
  if (
    !env.KOFI_VERIFICATION_TOKEN
    || payload.verificationToken !== env.KOFI_VERIFICATION_TOKEN
  ) {
    return json({ error: 'unauthorized' }, 401);
  }
  // Abonnement déjà en cours : ne compter QUE le premier paiement, pas les
  // renouvellements mensuels (sinon le même soutien réapparaît chaque mois).
  if (payload.isSubscriptionPayment && !payload.isFirstSubscriptionPayment) {
    return json({ ok: true, skipped: 'recurring' });
  }
  await insertDonor(env.DB, {
    source: 'kofi',
    externalId: `kofi:${payload.messageId}`,
    name: payload.isPublic ? cleanText(payload.fromName, MAX_NAME) : null,
    message: payload.isPublic ? cleanText(payload.message, MAX_MESSAGE) : null,
    isPublic: payload.isPublic,
    createdAt: Date.parse(payload.timestamp) || Date.now(),
    // Ko-Fi ne dit pas quel projet est soutenu : la page mène à Vespry.
    project: DEFAULT_PROJECT,
  });
  return json({ ok: true });
}

/** Ingestion d'un nouveau parrainage GitHub Sponsors. */
async function handleGithub(req: Request, env: Env): Promise<Response> {
  const body = await req.text();
  const signature = req.headers.get('X-Hub-Signature-256') ?? '';
  if (!(await verifyGithubSignature(env.GITHUB_WEBHOOK_SECRET, body, signature))) {
    return json({ error: 'bad signature' }, 401);
  }
  const sponsorship = parseGithub(body);
  // Événement non pertinent (changement de palier, annulation…) : 200 quand même.
  if (!sponsorship) return json({ ok: true, skipped: 'event' });
  await insertDonor(env.DB, {
    source: 'github',
    externalId: `github:${sponsorship.login}:${sponsorship.createdAt}`,
    name: sponsorship.isPublic
      ? cleanText(sponsorship.name ?? sponsorship.login, MAX_NAME)
      : null,
    // GitHub Sponsors ne transmet pas de message public.
    message: null,
    isPublic: sponsorship.isPublic,
    createdAt: sponsorship.createdAt,
    // Idem GitHub Sponsors : le bouton Sponsor est celui du dépôt Vespry.
    project: DEFAULT_PROJECT,
  });
  return json({ ok: true });
}

/** Crée une session de paiement Stripe Checkout pour un don. */
async function handleCheckout(req: Request, env: Env): Promise<Response> {
  if (!env.STRIPE_SECRET_KEY) {
    return json({ error: 'stripe not configured' }, 503);
  }
  const parsed = (await req.json().catch(() => null)) as {
    amountCents?: unknown;
    donorName?: unknown;
    message?: unknown;
    isPublic?: unknown;
    project?: unknown;
    returnUrl?: unknown;
    embedded?: unknown;
    locale?: unknown;
  } | null;
  if (!parsed || !validAmount(parsed.amountCents)) {
    return json({ error: 'invalid amount' }, 400);
  }
  const project = resolveProject(parsed.project);
  if (!project) return json({ error: 'unknown project' }, 400);
  const returnUrl = resolveReturnUrl(parsed.returnUrl);
  if (returnUrl === null) return json({ error: 'invalid returnUrl' }, 400);
  const isPublic = parsed.isPublic === true;
  const embedded = parsed.embedded === true;
  const result = await createCheckoutSession(env.STRIPE_SECRET_KEY, {
    amountCents: parsed.amountCents,
    // Coupé en longueur ici ; le filtre de modération s'applique au webhook.
    donorName:
      isPublic && typeof parsed.donorName === 'string'
        ? parsed.donorName.trim().slice(0, MAX_NAME)
        : null,
    message:
      isPublic && typeof parsed.message === 'string'
        ? parsed.message.trim().slice(0, MAX_MESSAGE)
        : null,
    isPublic,
    origin: new URL(req.url).origin,
    project,
    ...(returnUrl ? { returnUrl } : {}),
    ...(embedded ? { embedded, locale: parsed.locale === 'fr' ? 'fr' : 'en' } : {}),
  });
  if (!result) return json({ error: 'stripe error' }, 502);
  return json(embedded ? { clientSecret: result } : { url: result });
}

const HTML_HEADERS = { 'Content-Type': 'text/html; charset=utf-8' };

/** Flux du mur pour la page de don ; une panne de D1 ne doit pas la casser. */
async function feedOrNull(env: Env): Promise<Awaited<ReturnType<typeof getFeed>> | null> {
  try {
    // La page /donate est celle de Vespry : elle montre son mur.
    return await getFeed(env.DB, DEFAULT_PROJECT);
  } catch {
    return null;
  }
}

/**
 * Page de soutien du site : la seule page de don depuis le 15/12/2026. Les
 * anciens liens (README, bouton Sponsor, versions installées) y arrivent avec
 * leur montant. `?here=1` garde l'ancienne page, secours si le site tombe.
 */
export function siteSupportUrl(req: Request): string | null {
  const from = new URL(req.url);
  if (from.searchParams.has('here')) return null;
  const fr = /^\s*fr\b/i.test(req.headers.get('Accept-Language') ?? '');
  const to = new URL(fr ? '/fr/soutenir/' : '/support/', VESPRY.site);
  const amount = from.searchParams.get('amount');
  if (amount && /^\d{1,4}$/.test(amount)) to.searchParams.set('amount', amount);
  return to.toString();
}

/** `GET /donate` : page de don publique (lien du README et bouton Sponsor de GitHub). */
async function handleDonatePage(req: Request, env: Env): Promise<Response> {
  const page = donatePage(req, await feedOrNull(env), {
    selectedCents: presetFromQuery(new URL(req.url)),
  });
  return new Response(page, { headers: { ...HTML_HEADERS, 'Cache-Control': 'public, max-age=60' } });
}

/**
 * `POST /donate` : formulaire de la page publique. Crée la session Stripe et
 * redirige (303) ; montant invalide ou Stripe en panne → la page revient avec
 * un message, sans rien perdre de ce qui a été choisi.
 */
async function handleDonateSubmit(req: Request, env: Env): Promise<Response> {
  const form = await req.formData().catch(() => null);
  const parsed = form ? parseDonateForm(form) : null;
  const retry = async (status: number): Promise<Response> =>
    new Response(
      donatePage(req, await feedOrNull(env), { selectedCents: parsed?.amountCents ?? DEFAULT_CENTS, error: true }),
      { status, headers: HTML_HEADERS },
    );
  if (!parsed) return retry(400);
  if (!env.STRIPE_SECRET_KEY) return retry(503);
  const url = await createCheckoutSession(env.STRIPE_SECRET_KEY, {
    ...parsed,
    origin: new URL(req.url).origin,
    via: 'web',
  });
  if (!url) return retry(502);
  return Response.redirect(url, 303);
}

/** Ingestion d'un don Stripe confirmé (`checkout.session.completed`). */
async function handleStripeWebhook(req: Request, env: Env): Promise<Response> {
  const body = await req.text();
  const signature = req.headers.get('Stripe-Signature') ?? '';
  if (!(await verifyStripeSignature(env.STRIPE_WEBHOOK_SECRET, body, signature))) {
    return json({ error: 'bad signature' }, 401);
  }
  const event = parseStripeEvent(body);
  if (!event) return json({ ok: true, skipped: 'event' });
  if (!event.paid) return json({ ok: true, skipped: 'unpaid' });
  await insertDonor(env.DB, {
    source: 'stripe',
    externalId: `stripe:${event.sessionId}`,
    name: event.isPublic ? cleanText(event.donorName, MAX_NAME) : null,
    message: event.isPublic ? cleanText(event.message, MAX_MESSAGE) : null,
    isPublic: event.isPublic,
    createdAt: Date.now(),
    project: event.project,
  });
  return json({ ok: true });
}

/** Endpoints d'administration — protégés par ADMIN_SECRET. */
async function handleAdmin(
  req: Request,
  env: Env,
  pathname: string,
): Promise<Response> {
  if (
    !env.ADMIN_SECRET
    || req.headers.get('Authorization') !== `Bearer ${env.ADMIN_SECRET}`
  ) {
    return json({ error: 'unauthorized' }, 401);
  }
  if (req.method === 'GET' && pathname === '/admin/list') {
    return json(await listAll(env.DB));
  }
  if (req.method === 'POST' && pathname === '/admin/hide') {
    const parsed = (await req.json().catch(() => null)) as { seq?: unknown } | null;
    if (!parsed || typeof parsed.seq !== 'number') {
      return json({ error: 'seq (number) required' }, 400);
    }
    await hideDonor(env.DB, parsed.seq);
    return json({ ok: true });
  }
  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: CORS });
    }
    const { pathname } = new URL(req.url);

    if (req.method === 'GET' && pathname === '/donors') {
      const project = resolveProject(new URL(req.url).searchParams.get('project'));
      if (!project) return json({ error: 'unknown project' }, 400);
      return json(await getFeed(env.DB, project.id), 200, {
        'Cache-Control': 'public, max-age=60',
      });
    }
    if (req.method === 'POST' && pathname === '/kofi/webhook') {
      return handleKofi(req, env);
    }
    if (req.method === 'POST' && pathname === '/github/webhook') {
      return handleGithub(req, env);
    }
    if (req.method === 'POST' && pathname === '/schema-report') {
      const res = await handleSchemaReport(req, env);
      // CORS pour permettre l'envoi depuis l'offscreen de l'extension.
      Object.entries(CORS).forEach(([k, v]) => res.headers.set(k, v));
      return res;
    }
    if (req.method === 'GET' && pathname === '/schema-reports') {
      return listReportedFields(env);
    }
    if (req.method === 'GET' && pathname === '/donate') {
      const site = siteSupportUrl(req);
      if (site) return Response.redirect(site, 302);
      return handleDonatePage(req, env);
    }
    if (req.method === 'POST' && pathname === '/donate') {
      return handleDonateSubmit(req, env);
    }
    if (req.method === 'POST' && pathname === '/checkout') {
      return handleCheckout(req, env);
    }
    if (req.method === 'POST' && pathname === '/stripe/webhook') {
      return handleStripeWebhook(req, env);
    }
    if (req.method === 'GET' && pathname === '/checkout/success') {
      return new Response(successPage(req), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    if (req.method === 'GET' && pathname === '/checkout/cancel') {
      return new Response(cancelPage(req), {
        headers: { 'Content-Type': 'text/html; charset=utf-8' },
      });
    }
    if (pathname.startsWith('/admin/')) {
      return handleAdmin(req, env, pathname);
    }
    return json({ error: 'not found' }, 404);
  },
} satisfies ExportedHandler<Env>;
