import dotenv from 'dotenv';
dotenv.config();

import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import express, { type Request, type Response, type NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import multer from 'multer';
import mammoth from 'mammoth';
import Stripe from 'stripe';
import { z } from 'zod';
import { createRemoteJWKSet, jwtVerify, type JWTPayload } from 'jose';
import { GoogleGenAI } from '@google/genai';

const PORT = Number(process.env.PORT) || 3000;
const IS_VERCEL = Boolean(
  process.env.VERCEL || process.env.VERCEL_ENV || process.env.AWS_LAMBDA_FUNCTION_NAME,
);
const BOOTSTRAPPED_ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'towheedbegum136@gmail.com').toLowerCase();

const CURRENT_DIR =
  typeof import.meta?.url === 'string' && import.meta.url
    ? path.dirname(fileURLToPath(import.meta.url))
    : process.cwd();

// Non-secret public Firebase identifiers (mirrors firebase-applet-config.json)
const DEFAULT_FIREBASE_PROJECT_ID = 'hypnic-dispatcher-m6gf7';
const DEFAULT_FIRESTORE_DB_ID = 'ai-studio-01a0f53d-8be5-4841-8d4e-556bb2813fd3';

// Load Firebase config from firebase-applet-config.json (works both locally and in Vercel bundle)
let firebaseProjectId = process.env.FIREBASE_PROJECT_ID?.trim() || '';
let firestoreDatabaseId = process.env.FIRESTORE_DATABASE_ID?.trim() || '';
for (const candidate of [
  path.resolve(process.cwd(), 'firebase-applet-config.json'),
  path.resolve(CURRENT_DIR, 'firebase-applet-config.json'),
  path.resolve(CURRENT_DIR, '..', 'firebase-applet-config.json'),
]) {
  try {
    if (!fs.existsSync(candidate)) continue;
    const raw = JSON.parse(fs.readFileSync(candidate, 'utf-8')) as {
      projectId?: string;
      firestoreDatabaseId?: string;
    };
    if (!firebaseProjectId && raw.projectId) firebaseProjectId = raw.projectId;
    if (!firestoreDatabaseId && raw.firestoreDatabaseId) {
      firestoreDatabaseId = raw.firestoreDatabaseId;
    }
    break;
  } catch {
    // Try next candidate
  }
}
if (!firebaseProjectId) firebaseProjectId = DEFAULT_FIREBASE_PROJECT_ID;
if (!firestoreDatabaseId) firestoreDatabaseId = DEFAULT_FIRESTORE_DB_ID;

// Uploads directory for admin-uploaded interviewer avatars (/tmp on Vercel read-only filesystem)
const AVATAR_UPLOAD_DIR = IS_VERCEL
  ? path.join('/tmp', 'uploads', 'avatars')
  : path.resolve(process.cwd(), 'uploads', 'avatars');
try {
  fs.mkdirSync(AVATAR_UPLOAD_DIR, { recursive: true });
} catch {
  console.warn('Warning: Avatar upload directory could not be initialized.');
}

// Google's public JWKS endpoint for verifying Firebase ID tokens (zero IAM required)
const firebaseJWKS = createRemoteJWKSet(
  new URL('https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'),
);

function resolveGeminiApiKey(): string {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GOOGLE_API_KEY,
    process.env.GOOGLE_GENAI_API_KEY,
    process.env.VITE_GEMINI_API_KEY,
  ];
  for (const raw of candidates) {
    const cleaned = (raw || '').trim().replace(/^["']+|["']+$/g, '').trim();
    if (cleaned && cleaned !== 'MY_GEMINI_API_KEY') {
      return cleaned;
    }
  }
  return '';
}

// Lazy server-side Gemini client so cold starts never fail if env vars are missing
let cachedAiClient: GoogleGenAI | null = null;
let cachedAiKey = '';
function getAi(): GoogleGenAI {
  const key = resolveGeminiApiKey();
  if (!key) {
    throw new Error('GEMINI_API_KEY_MISSING');
  }
  if (!cachedAiClient || cachedAiKey !== key) {
    cachedAiKey = key;
    cachedAiClient = new GoogleGenAI({
      apiKey: key,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
  }
  return cachedAiClient;
}

function getStripeClient(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key);
}

const DEFAULT_PLAN_PRICES = {
  currency: 'usd',
  plans: {
    pro: { name: 'Pro Plan', monthlyPrice: 19, yearlyPrice: 180 },
    premium: { name: 'Premium Plan', monthlyPrice: 39, yearlyPrice: 372 },
  },
};

// Fetch authoritative admin-configured pricing directly from public Firestore REST doc
async function getAuthoritativePricing(): Promise<{
  currency: string;
  plans: Record<'pro' | 'premium', { name: string; monthlyPrice: number; yearlyPrice: number }>;
}> {
  if (!firebaseProjectId) return DEFAULT_PLAN_PRICES;
  try {
    const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(firebaseProjectId)}/databases/${encodeURIComponent(firestoreDatabaseId)}/documents/settings/pricing`;
    const res = await fetch(url, { method: 'GET' });
    if (!res.ok) return DEFAULT_PLAN_PRICES;
    const json = (await res.json()) as {
      fields?: {
        currency?: { stringValue?: string };
        plans?: {
          arrayValue?: {
            values?: Array<{
              mapValue?: {
                fields?: {
                  id?: { stringValue?: string };
                  name?: { stringValue?: string };
                  monthlyPrice?: { integerValue?: string; doubleValue?: number };
                  yearlyPrice?: { integerValue?: string; doubleValue?: number };
                };
              };
            }>;
          };
        };
      };
    };

    const currency = (json.fields?.currency?.stringValue || 'usd').toLowerCase();
    const out = {
      currency,
      plans: { ...DEFAULT_PLAN_PRICES.plans },
    };

    const vals = json.fields?.plans?.arrayValue?.values || [];
    for (const v of vals) {
      const f = v.mapValue?.fields;
      const id = f?.id?.stringValue;
      if (id === 'pro' || id === 'premium') {
        const monthly = Number(f?.monthlyPrice?.doubleValue ?? f?.monthlyPrice?.integerValue ?? out.plans[id].monthlyPrice);
        const yearly = Number(f?.yearlyPrice?.doubleValue ?? f?.yearlyPrice?.integerValue ?? out.plans[id].yearlyPrice);
        out.plans[id] = {
          name: f?.name?.stringValue || out.plans[id].name,
          monthlyPrice: Number.isFinite(monthly) && monthly >= 1 ? monthly : out.plans[id].monthlyPrice,
          yearlyPrice: Number.isFinite(yearly) && yearly >= 1 ? yearly : out.plans[id].yearlyPrice,
        };
      }
    }
    return out;
  } catch {
    return DEFAULT_PLAN_PRICES;
  }
}

function resolveSafeAppOrigin(req: Request): string {
  const configured = process.env.APP_URL?.trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, '');
  }
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  const proto = req.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

const ALLOWED_MODELS = new Set(['gemini-helium', 'gemini-4-neon', 'gemini-3.5-flash-lite']);
function resolveModel(requested?: string): string {
  if (requested && ALLOWED_MODELS.has(requested)) {
    return requested;
  }
  return 'gemini-helium';
}

interface AuthenticatedRequest extends Request {
  user?: {
    uid: string;
    email: string;
    emailVerified: boolean;
  };
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token || !firebaseProjectId) {
    res.status(401).json({ error: 'Invalid authentication context.' });
    return;
  }
  try {
    const { payload } = await jwtVerify(token, firebaseJWKS, {
      issuer: `https://securetoken.google.com/${firebaseProjectId}`,
      audience: firebaseProjectId,
    });
    const uid = typeof payload.sub === 'string' ? payload.sub : '';
    const email = typeof payload.email === 'string' ? payload.email : '';
    const emailVerified = Boolean((payload as JWTPayload & { email_verified?: boolean }).email_verified);
    if (!uid) {
      res.status(401).json({ error: 'Invalid user token.' });
      return;
    }
    req.user = { uid, email, emailVerified };
    next();
  } catch {
    res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
  }
}

function requireAdmin(req: AuthenticatedRequest, res: Response, next: NextFunction): void {
  if (!req.user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (!req.user.emailVerified || req.user.email.toLowerCase() !== BOOTSTRAPPED_ADMIN_EMAIL) {
    res.status(403).json({ error: 'Administrator privileges required for this server action.' });
    return;
  }
  next();
}

function extractGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error);
  if (raw.includes('GEMINI_API_KEY_MISSING')) {
    return {
      status: 503,
      message:
        'GEMINI_API_KEY was not found in this deployment. In Vercel → Settings → Environment Variables, add GEMINI_API_KEY (checked for Production), then trigger a Redeploy.',
    };
  }
  if (raw.includes('PERMISSION_DENIED') || raw.includes('API_KEY_INVALID') || raw.includes('403')) {
    return {
      status: 502,
      message: 'The AI service key is missing or invalid. Please check your GEMINI_API_KEY environment variable.',
    };
  }
  if (raw.includes('RESOURCE_EXHAUSTED') || raw.includes('429')) {
    return {
      status: 429,
      message: 'AI usage quota reached. Please wait a moment and try again.',
    };
  }
  if (raw.includes('NOT_FOUND') || raw.includes('404')) {
    return {
      status: 502,
      message: 'Selected AI model was not found. Ask an administrator to verify AI Settings.',
    };
  }
  return {
    status: 500,
    message: 'AI request failed. Please try again shortly.',
  };
}

function isGeminiConfigured(): boolean {
  return Boolean(resolveGeminiApiKey());
}

async function callGeminiWithRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const raw = err instanceof Error ? err.message : String(err);
      const isTransient =
        raw.includes('503') ||
        raw.includes('500') ||
        raw.includes('UNAVAILABLE') ||
        raw.includes('ECONNRESET') ||
        raw.includes('ETIMEDOUT') ||
        raw.includes('fetch failed');
      if (!isTransient || attempt >= maxAttempts) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw lastError;
}

function safeParseJson<T>(raw: string | undefined, fallbackError: string): T {
  if (!raw) throw new Error(fallbackError);
  const trimmed = raw.trim();
  const stripped = trimmed
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  return JSON.parse(stripped) as T;
}

function detectImageExtension(buffer: Buffer): '.jpg' | '.png' | '.webp' | null {
  if (buffer.length < 12) return null;
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return '.jpg';
  if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return '.png';
  if (buffer.toString('ascii', 0, 4) === 'RIFF' && buffer.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  return null;
}

const cvUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

const avatarUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 },
});

// Zod schemas
const interviewStartSchema = z.object({
  jobTitle: z.string().min(2).max(120),
  industry: z.string().min(2).max(100),
  experienceLevel: z.string().min(1).max(60),
  interviewType: z.enum(['HR', 'Technical', 'Behavioral', 'Practical', 'Managerial', 'Expert', 'Complete Mock']),
  difficulty: z.enum(['Beginner', 'Intermediate', 'Advanced', 'Executive']),
  language: z.string().min(2).max(50),
  durationMinutes: z.number().int().min(5).max(120),
  cvContextSummary: z.string().max(4000).optional(),
  customInstructions: z.string().max(4000).optional(),
  interviewerName: z.string().max(80).optional(),
  modelName: z.string().max(60).optional(),
});

const interviewRespondSchema = z.object({
  jobTitle: z.string().min(2).max(120),
  industry: z.string().min(2).max(100),
  experienceLevel: z.string().min(1).max(60),
  interviewType: z.string().min(2).max(40),
  difficulty: z.string().min(2).max(40),
  language: z.string().min(2).max(50),
  inputMode: z.enum(['text', 'voice']),
  turnNumber: z.number().int().min(1).max(40),
  targetQuestionCount: z.number().int().min(1).max(40),
  currentQuestion: z.string().min(1).max(2000),
  candidateAnswer: z.string().min(1).max(8000),
  history: z
    .array(z.object({ question: z.string().max(2000), answer: z.string().max(4000) }))
    .max(25)
    .optional(),
  cvContextSummary: z.string().max(4000).optional(),
  customInstructions: z.string().max(4000).optional(),
  modelName: z.string().max(60).optional(),
});

const interviewReportSchema = z.object({
  jobTitle: z.string().min(2).max(120),
  industry: z.string().min(2).max(100),
  experienceLevel: z.string().min(1).max(60),
  interviewType: z.string().min(2).max(40),
  difficulty: z.string().min(2).max(40),
  language: z.string().min(2).max(50),
  turns: z
    .array(
      z.object({
        turnNumber: z.number().int(),
        question: z.string().max(2000),
        answer: z.string().max(8000),
        scoreOverall: z.number().min(0).max(10).optional(),
        feedback: z.string().max(3000).optional(),
      }),
    )
    .min(1)
    .max(40),
  modelName: z.string().max(60).optional(),
});

const careerPlanSchema = z.object({
  targetRole: z.string().min(2).max(140),
  industry: z.string().min(2).max(100),
  currentLevel: z.string().min(1).max(60),
  weaknesses: z.array(z.string().max(400)).max(15).optional(),
  skills: z.array(z.string().max(120)).max(40).optional(),
  averageScore: z.number().min(0).max(100).optional(),
  goals: z.string().max(1200).optional(),
  modelName: z.string().max(60).optional(),
});

const supportChatSchema = z.object({
  message: z.string().min(2).max(1500),
  faqs: z
    .array(
      z.object({
        question: z.string().max(300),
        answer: z.string().max(1200),
      }),
    )
    .max(25)
    .optional(),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(1000),
      }),
    )
    .max(10)
    .optional(),
});

const checkoutSchema = z.object({
  planId: z.enum(['pro', 'premium']),
  billingCycle: z.enum(['monthly', 'yearly']),
});

const profileImproveSchema = z.object({
  targetRole: z.string().max(140).optional(),
  industry: z.string().max(100).optional(),
  experienceLevel: z.string().max(80).optional(),
  headline: z.string().max(300).optional(),
  aboutMe: z.string().max(3000).optional(),
  workExperience: z.string().max(6000).optional(),
  skillsAndAchievements: z.string().max(3000).optional(),
  careerObjectives: z.string().max(1500).optional(),
  professionalSummary: z.string().max(2500).optional(),
  modelName: z.string().max(60).optional(),
});

const cvMakerAssistSchema = z.object({
  action: z.enum(['summary', 'experience', 'skills']),
  targetRole: z.string().max(180).optional(),
  fullName: z.string().max(140).optional(),
  summary: z.string().max(3000).optional(),
  experienceRole: z.string().max(140).optional(),
  experienceCompany: z.string().max(140).optional(),
  experienceBullets: z.string().max(4000).optional(),
  allExperience: z.string().max(4000).optional(),
  education: z.string().max(1500).optional(),
  existingSkills: z.array(z.string().max(80)).max(60).optional(),
  modelName: z.string().max(60).optional(),
});

const careerAssistantSchema = z.object({
  message: z.string().min(1).max(2500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(3000),
      }),
    )
    .max(20)
    .optional(),
  userContext: z
    .object({
      displayName: z.string().max(120).optional(),
      targetRole: z.string().max(140).optional(),
      industry: z.string().max(100).optional(),
      experienceLevel: z.string().max(80).optional(),
      headline: z.string().max(240).optional(),
      averageScore: z.number().min(0).max(100).optional(),
      skills: z.array(z.string().max(100)).max(25).optional(),
      recentWeaknesses: z.array(z.string().max(300)).max(10).optional(),
    })
    .optional(),
  modelName: z.string().max(60).optional(),
});

function createApiApp() {
  const app = express();
  app.set('trust proxy', 1);

  // IMPORTANT: Stripe webhook MUST receive the exact raw body before express.json()
  app.post('/api/billing/webhook', express.raw({ type: 'application/json' }), (req: Request, res: Response) => {
    const stripe = getStripeClient();
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
    if (!stripe || !webhookSecret) {
      res.status(503).json({ error: 'Stripe webhook is not configured.' });
      return;
    }
    const sig = req.headers['stripe-signature'];
    if (typeof sig !== 'string') {
      res.status(400).json({ error: 'Missing stripe-signature header.' });
      return;
    }
    try {
      const event = stripe.webhooks.constructEvent(req.body as Buffer, sig, webhookSecret);
      // Event verified cryptographically; live subscription reads query Stripe API directly
      console.log(`Stripe webhook verified: ${event.type} (${event.id})`);
      res.json({ received: true });
    } catch {
      res.status(400).json({ error: 'Webhook signature verification failed.' });
    }
  });

  app.use(express.json({ limit: '2mb' }));

  const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 150,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many requests. Please wait a few minutes and try again.' },
  });

  const aiLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 45,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'AI request rate limit reached. Please slow down briefly.' },
  });

  const supportChatLimiter = rateLimit({
    windowMs: 5 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Support chat rate limit reached. Please wait briefly or submit a ticket.' },
  });

  app.use('/api', apiLimiter);

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Safe AI readiness status (never exposes API keys)
  app.get('/api/ai/status', (_req, res) => {
    res.json({
      configured: isGeminiConfigured(),
      defaultModel: 'gemini-helium',
      supportedModels: Array.from(ALLOWED_MODELS),
    });
  });

  // Public billing configuration (never exposes secrets)
  app.get('/api/billing/config', (_req, res) => {
    res.json({ stripeConfigured: Boolean(process.env.STRIPE_SECRET_KEY?.trim()) });
  });

  // Live Stripe subscription status for authenticated user (verified directly against Stripe API)
  app.get('/api/billing/status', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const stripe = getStripeClient();
    if (!stripe || !req.user?.email) {
      res.json({
        stripeConfigured: Boolean(stripe),
        planId: 'free',
        billingCycle: 'monthly',
        status: 'active',
        source: 'default',
      });
      return;
    }
    try {
      const customers = await stripe.customers.list({
        email: req.user.email,
        limit: 5,
      });
      for (const customer of customers.data) {
        const subs = await stripe.subscriptions.list({
          customer: customer.id,
          status: 'active',
          limit: 5,
        });
        if (subs.data.length > 0) {
          const active = subs.data[0];
          const metaPlan = active.metadata?.planId;
          const metaCycle = active.metadata?.billingCycle;
          const planId = metaPlan === 'premium' ? 'premium' : metaPlan === 'pro' ? 'pro' : 'pro';
          const billingCycle = metaCycle === 'yearly' ? 'yearly' : 'monthly';
          const periodEnd = active.items.data[0]?.current_period_end;
          res.json({
            stripeConfigured: true,
            planId,
            billingCycle,
            status: 'active',
            source: 'stripe',
            stripeCustomerId: customer.id,
            stripeSubscriptionId: active.id,
            currentPeriodEnd: periodEnd ? new Date(periodEnd * 1000).toISOString() : undefined,
          });
          return;
        }
      }
      res.json({
        stripeConfigured: true,
        planId: 'free',
        billingCycle: 'monthly',
        status: 'active',
        source: 'default',
      });
    } catch {
      res.status(502).json({ error: 'Unable to check live subscription status with Stripe.' });
    }
  });

  // Create live Stripe Checkout Session using authoritative server-fetched pricing
  app.post('/api/billing/create-checkout-session', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const stripe = getStripeClient();
    if (!stripe) {
      res.status(503).json({
        error: 'Live Stripe Checkout is not configured yet. Add STRIPE_SECRET_KEY in AI Studio Settings > Secrets to enable card payments.',
      });
      return;
    }
    const parsed = checkoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid plan or billing cycle selected.' });
      return;
    }
    const { planId, billingCycle } = parsed.data;
    const pricing = await getAuthoritativePricing();
    const plan = pricing.plans[planId];
    const unitAmount = Math.round((billingCycle === 'yearly' ? plan.yearlyPrice : plan.monthlyPrice) * 100);
    if (!Number.isFinite(unitAmount) || unitAmount < 100) {
      res.status(400).json({ error: 'Plan price must be at least 1.00 to start Stripe Checkout.' });
      return;
    }

    const origin = resolveSafeAppOrigin(req);
    try {
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription',
        customer_email: req.user?.email || undefined,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: pricing.currency,
              unit_amount: unitAmount,
              recurring: {
                interval: billingCycle === 'yearly' ? 'year' : 'month',
              },
              product_data: {
                name: `AI Interview Pro — ${plan.name} (${billingCycle === 'yearly' ? 'Yearly' : 'Monthly'})`,
              },
            },
          },
        ],
        metadata: {
          firebaseUid: req.user!.uid,
          planId,
          billingCycle,
        },
        subscription_data: {
          metadata: {
            firebaseUid: req.user!.uid,
            planId,
            billingCycle,
          },
        },
        success_url: `${origin}/pricing?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/pricing?checkout=canceled`,
      });
      res.json({ url: session.url, sessionId: session.id });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Stripe Checkout session failed.';
      res.status(502).json({ error: message });
    }
  });

  // Verify returned Stripe Checkout Session belongs to the authenticated user and is paid
  app.post('/api/billing/verify-session', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const stripe = getStripeClient();
    if (!stripe) {
      res.status(503).json({ error: 'Stripe is not configured.' });
      return;
    }
    const sessionId = typeof req.body?.sessionId === 'string' ? req.body.sessionId.trim() : '';
    if (!sessionId.startsWith('cs_')) {
      res.status(400).json({ error: 'Invalid checkout session identifier.' });
      return;
    }
    try {
      const session = await stripe.checkout.sessions.retrieve(sessionId);
      if (session.metadata?.firebaseUid !== req.user?.uid) {
        res.status(403).json({ error: 'Checkout session does not belong to this account.' });
        return;
      }
      const paid = session.payment_status === 'paid' || session.status === 'complete';
      res.json({
        verified: paid,
        planId: session.metadata?.planId === 'premium' ? 'premium' : 'pro',
        billingCycle: session.metadata?.billingCycle === 'yearly' ? 'yearly' : 'monthly',
      });
    } catch {
      res.status(400).json({ error: 'Could not verify Stripe Checkout session.' });
    }
  });

  // Stripe Billing Portal for managing/canceling an existing subscription
  app.post('/api/billing/portal', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    const stripe = getStripeClient();
    if (!stripe || !req.user?.email) {
      res.status(503).json({ error: 'Stripe billing portal is not configured.' });
      return;
    }
    try {
      const customers = await stripe.customers.list({ email: req.user.email, limit: 1 });
      if (!customers.data.length) {
        res.status(404).json({ error: 'No Stripe billing profile found for your account email.' });
        return;
      }
      const origin = resolveSafeAppOrigin(req);
      const portal = await stripe.billingPortal.sessions.create({
        customer: customers.data[0].id,
        return_url: `${origin}/pricing`,
      });
      res.json({ url: portal.url });
    } catch {
      res.status(502).json({ error: 'Unable to open Stripe billing portal.' });
    }
  });

  // Public FAQ-grounded Gemini support assistant (never touches private user data)
  app.post('/api/support/chat', supportChatLimiter, async (req: Request, res: Response) => {
    const parsed = supportChatSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a short support question.' });
      return;
    }
    const { message, faqs, history } = parsed.data;
    const faqContext = (faqs || [])
      .map((f) => `Q: ${f.question}\nA: ${f.answer}`)
      .join('\n\n');
    const historyContext = (history || [])
      .slice(-6)
      .map((h) => `${h.role === 'user' ? 'Visitor' : 'Assistant'}: ${h.text}`)
      .join('\n');

    const systemInstruction = [
      'You are the friendly, concise Help & Support assistant for AI Interview Pro.',
      'Answer basic questions about how the platform works, pricing tiers, CV analysis, voice/camera privacy, scoring estimates, support tickets, and WhatsApp support.',
      'Do NOT fabricate billing refunds, fake statistics, or claim to view private user accounts or tickets.',
      'If a question requires account inspection, payment changes, or unresolved technical issues, advise submitting a support ticket on this page or contacting the administrator via WhatsApp.',
      'Keep replies clear and under 120 words.',
    ].join(' ');

    const prompt = [
      faqContext ? `Official FAQ Reference:\n${faqContext}` : '',
      historyContext ? `Recent Chat:\n${historyContext}` : '',
      `Visitor Question: ${message}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await getAi().interactions.create({
        model: 'gemini-helium',
        system_instruction: systemInstruction,
        input: prompt,
        generation_config: { thinking_level: 'minimal' },
        store: false,
      });
      res.json({ reply: (interaction.output_text || '').trim() || 'Please submit a support ticket or reach out on WhatsApp for assistance.' });
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Serve uploaded avatar images safely with path confinement
  app.get('/api/uploads/avatars/:filename', (req, res) => {
    const filename = req.params.filename || '';
    if (!/^[a-zA-Z0-9_\-]+\.(jpg|png|webp)$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const resolvedPath = path.resolve(AVATAR_UPLOAD_DIR, filename);
    if (!resolvedPath.startsWith(AVATAR_UPLOAD_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ error: 'Avatar not found.' });
      return;
    }
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(resolvedPath);
  });

  // Admin avatar photo upload
  app.post(
    '/api/admin/upload-avatar',
    requireAuth,
    requireAdmin,
    avatarUpload.single('avatar'),
    (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please select an image file (JPEG, PNG, or WebP).' });
        return;
      }
      const ext = detectImageExtension(file.buffer);
      if (!ext) {
        res.status(400).json({ error: 'Invalid image file. Only genuine JPEG, PNG, and WebP images are permitted.' });
        return;
      }
      const safeName = `interviewer_${crypto.randomUUID()}${ext}`;
      const destination = path.resolve(AVATAR_UPLOAD_DIR, safeName);
      if (!destination.startsWith(AVATAR_UPLOAD_DIR + path.sep)) {
        res.status(400).json({ error: 'Invalid upload path.' });
        return;
      }
      fs.writeFileSync(destination, file.buffer);
      res.json({ url: `/api/uploads/avatars/${safeName}` });
    },
  );

  // Start interview: generate opening question
  app.post('/api/interview/start', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = interviewStartSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid interview setup parameters.', details: parsed.error.flatten() });
      return;
    }
    const data = parsed.data;
    const model = resolveModel(data.modelName);

    const systemInstruction = [
      `You are ${data.interviewerName || 'Clara Vance'}, a realistic, courteous human recruiter and hiring interviewer.`,
      `Conduct the interview strictly in ${data.language}.`,
      'Ask exactly ONE clear, natural opening question appropriate for the job role, industry, interview type, experience level, and difficulty.',
      'Do not include meta commentary, markdown headings, or multiple questions.',
      'Never invent facts about the candidate if CV context is not provided.',
      data.customInstructions ? `Additional administrator guidance: ${data.customInstructions}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const prompt = [
      `Role: ${data.jobTitle}`,
      `Industry: ${data.industry}`,
      `Experience Level: ${data.experienceLevel}`,
      `Interview Type: ${data.interviewType}`,
      `Difficulty: ${data.difficulty}`,
      `Planned Duration: ${data.durationMinutes} minutes`,
      data.cvContextSummary
        ? `Candidate CV context (reference strictly what is stated here, never fabricate): ${data.cvContextSummary}`
        : 'No CV uploaded for this session.',
      'Generate the opening interview question and its concise category label.',
    ].join('\n');

    try {
      const interaction = await getAi().interactions.create({
        model,
        system_instruction: systemInstruction,
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              question: { type: 'string' },
              questionCategory: { type: 'string' },
            },
            required: ['question', 'questionCategory'],
          },
        },
      });
      const result = safeParseJson<{ question: string; questionCategory: string }>(
        interaction.output_text,
        'Empty response from AI interviewer.',
      );
      res.json(result);
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Respond: evaluate candidate answer + generate next follow-up question
  app.post('/api/interview/respond', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = interviewRespondSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid interview answer payload.' });
      return;
    }
    const data = parsed.data;
    const model = resolveModel(data.modelName);
    const shouldAskNext = data.turnNumber < data.targetQuestionCount;

    const systemInstruction = [
      `You are a realistic, fair human recruiter conducting a ${data.interviewType} interview in ${data.language}.`,
      'Evaluate ONLY the substance, clarity, and structure of the written answer provided.',
      'CRITICAL INTEGRITY RULE: Do NOT claim to measure vocal tone, accent, eye contact, body language, or vocal confidence from text transcripts.',
      'Score each rubric criterion fairly from 0 to 10: accuracy, relevance, communication, technical, problemSolving, clarity, practical.',
      'Provide constructive feedback grounded in what the candidate actually wrote and a concise example improved answer.',
      shouldAskNext
        ? 'Ask ONE natural follow-up or next-stage recruiter question that builds on the candidate answer.'
        : 'This is the final question; leave nextQuestion and nextCategory as empty strings.',
      data.customInstructions ? `Additional administrator guidance: ${data.customInstructions}` : '',
    ]
      .filter(Boolean)
      .join(' ');

    const historyText = (data.history || [])
      .slice(-6)
      .map((h, idx) => `Prior Q${idx + 1}: ${h.question}\nPrior A${idx + 1}: ${h.answer}`)
      .join('\n\n');

    const prompt = [
      `Role: ${data.jobTitle} (${data.industry}) | Level: ${data.experienceLevel} | Difficulty: ${data.difficulty}`,
      `Question ${data.turnNumber} of ${data.targetQuestionCount} | Response Mode: ${data.inputMode}`,
      data.cvContextSummary ? `CV Context: ${data.cvContextSummary}` : '',
      historyText ? `Recent Transcript:\n${historyText}` : '',
      `Current Question:\n${data.currentQuestion}`,
      `Candidate Answer:\n${data.candidateAnswer}`,
      'Return structured JSON evaluation and next question (if applicable).',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await getAi().interactions.create({
        model,
        system_instruction: systemInstruction,
        input: prompt,
        generation_config: { thinking_level: 'low' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              scores: {
                type: 'object',
                properties: {
                  accuracy: { type: 'number' },
                  relevance: { type: 'number' },
                  communication: { type: 'number' },
                  technical: { type: 'number' },
                  problemSolving: { type: 'number' },
                  clarity: { type: 'number' },
                  practical: { type: 'number' },
                },
                required: ['accuracy', 'relevance', 'communication', 'technical', 'problemSolving', 'clarity', 'practical'],
              },
              scoreOverall: { type: 'number' },
              feedback: { type: 'string' },
              exampleAnswer: { type: 'string' },
              nextQuestion: { type: 'string' },
              nextCategory: { type: 'string' },
            },
            required: ['scores', 'scoreOverall', 'feedback', 'exampleAnswer', 'nextQuestion', 'nextCategory'],
          },
        },
      });
      const result = safeParseJson<{
        scores: Record<string, number>;
        scoreOverall: number;
        feedback: string;
        exampleAnswer: string;
        nextQuestion: string;
        nextCategory: string;
      }>(interaction.output_text, 'Empty evaluation from AI.');

      const clamp10 = (n: number) => Math.max(0, Math.min(10, Math.round((Number(n) || 0) * 10) / 10));
      result.scoreOverall = clamp10(result.scoreOverall);
      for (const k of Object.keys(result.scores)) {
        result.scores[k] = clamp10(result.scores[k]);
      }
      res.json(result);
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Final Performance Report (includes confidence estimate, grammar feedback, suggested practice questions)
  app.post('/api/interview/report', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = interviewReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid interview report request.' });
      return;
    }
    const data = parsed.data;
    const model = resolveModel(data.modelName);

    const systemInstruction = [
      `You are a senior career coach and hiring committee evaluator generating a detailed interview performance report in ${data.language}.`,
      'Base EVERY score, strength, weakness, grammar note, and recommendation strictly on the actual transcript below. Never invent facts.',
      'For confidenceRating (0-100), evaluate ONLY written decisiveness, clarity of ownership, and hedging language in the transcript—explicitly note this is a text-based estimate, not acoustic vocal confidence or facial analysis.',
      'All six ratings (technicalKnowledge, communication, confidenceRating, problemSolving, answerQuality, roleSuitability) and overallScore must be integers 0-100.',
    ].join(' ');

    const transcript = data.turns
      .map(
        (t) =>
          `Q${t.turnNumber}: ${t.question}\nAnswer: ${t.answer}\nTurn Score: ${t.scoreOverall ?? 'N/A'}/10\nTurn Feedback: ${t.feedback ?? ''}`,
      )
      .join('\n\n');

    const prompt = [
      `Role: ${data.jobTitle} | Industry: ${data.industry} | Level: ${data.experienceLevel} | Type: ${data.interviewType} | Difficulty: ${data.difficulty}`,
      `Completed Turns:\n${transcript}`,
      'Generate the comprehensive final performance report including grammarFeedback, languageNotes, and suggestedPracticeQuestions.',
    ].join('\n\n');

    try {
      const interaction = await getAi().interactions.create({
        model,
        system_instruction: systemInstruction,
        input: prompt,
        generation_config: { thinking_level: 'medium' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overallScore: { type: 'integer' },
              technicalKnowledge: { type: 'integer' },
              communication: { type: 'integer' },
              confidenceRating: { type: 'integer' },
              problemSolving: { type: 'integer' },
              answerQuality: { type: 'integer' },
              roleSuitability: { type: 'integer' },
              summary: { type: 'string' },
              grammarFeedback: { type: 'string' },
              languageNotes: { type: 'string' },
              strengths: { type: 'array', items: { type: 'string' } },
              weaknesses: { type: 'array', items: { type: 'string' } },
              questionsToImprove: { type: 'array', items: { type: 'string' } },
              recommendations: { type: 'array', items: { type: 'string' } },
              suggestedPracticeQuestions: { type: 'array', items: { type: 'string' } },
            },
            required: [
              'overallScore',
              'technicalKnowledge',
              'communication',
              'confidenceRating',
              'problemSolving',
              'answerQuality',
              'roleSuitability',
              'summary',
              'grammarFeedback',
              'languageNotes',
              'strengths',
              'weaknesses',
              'questionsToImprove',
              'recommendations',
              'suggestedPracticeQuestions',
            ],
          },
        },
      });
      const result = safeParseJson<Record<string, unknown>>(interaction.output_text, 'Empty report from AI.');
      const clamp100 = (n: unknown) => Math.max(0, Math.min(100, Math.round(Number(n) || 0)));
      res.json({
        overallScore: clamp100(result.overallScore),
        technicalKnowledge: clamp100(result.technicalKnowledge),
        communication: clamp100(result.communication),
        confidenceRating: clamp100(result.confidenceRating),
        problemSolving: clamp100(result.problemSolving),
        answerQuality: clamp100(result.answerQuality),
        roleSuitability: clamp100(result.roleSuitability),
        summary: String(result.summary || ''),
        grammarFeedback: String(result.grammarFeedback || ''),
        languageNotes: String(result.languageNotes || ''),
        strengths: Array.isArray(result.strengths) ? result.strengths.slice(0, 8).map(String) : [],
        weaknesses: Array.isArray(result.weaknesses) ? result.weaknesses.slice(0, 8).map(String) : [],
        questionsToImprove: Array.isArray(result.questionsToImprove) ? result.questionsToImprove.slice(0, 10).map(String) : [],
        recommendations: Array.isArray(result.recommendations) ? result.recommendations.slice(0, 8).map(String) : [],
        suggestedPracticeQuestions: Array.isArray(result.suggestedPracticeQuestions)
          ? result.suggestedPracticeQuestions.slice(0, 8).map(String)
          : [],
        scoreDisclaimer:
          'AI-generated scores and confidence ratings are estimates based strictly on response content and structure; they are not guaranteed predictions of hiring outcomes and do not measure live acoustic tone or facial expressions.',
      });
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // CV Analysis (PDF / DOCX / TXT)
  app.post(
    '/api/cv/analyze',
    requireAuth,
    aiLimiter,
    cvUpload.single('cv'),
    async (req: AuthenticatedRequest, res: Response) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({ error: 'Please upload a PDF, DOCX, or TXT CV file.' });
        return;
      }
      const targetJobTitle = typeof req.body.targetJobTitle === 'string' ? req.body.targetJobTitle.slice(0, 140) : '';
      const jobDescription = typeof req.body.jobDescription === 'string' ? req.body.jobDescription.slice(0, 6000) : '';
      const model = resolveModel(typeof req.body.modelName === 'string' ? req.body.modelName : undefined);

      const ext = path.extname(file.originalname || '').toLowerCase();
      const mime = file.mimetype;

      const contentBlocks: Array<Record<string, unknown>> = [];
      let detectedType = 'document';

      try {
        if (ext === '.pdf' || mime === 'application/pdf') {
          detectedType = 'PDF';
          contentBlocks.push({
            type: 'document',
            mime_type: 'application/pdf',
            data: file.buffer.toString('base64'),
          });
        } else if (
          ext === '.docx' ||
          mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
        ) {
          detectedType = 'DOCX';
          const extracted = await mammoth.extractRawText({ buffer: file.buffer });
          if (!extracted.value.trim()) {
            res.status(400).json({ error: 'No readable text could be extracted from this DOCX file.' });
            return;
          }
          contentBlocks.push({
            type: 'text',
            text: `EXTRACTED CV CONTENT:\n${extracted.value.slice(0, 30000)}`,
          });
        } else if (ext === '.txt' || ext === '.md' || mime === 'text/plain') {
          detectedType = 'TXT';
          const text = file.buffer.toString('utf-8').slice(0, 30000);
          if (!text.trim()) {
            res.status(400).json({ error: 'The uploaded text file is empty.' });
            return;
          }
          contentBlocks.push({
            type: 'text',
            text: `EXTRACTED CV CONTENT:\n${text}`,
          });
        } else {
          res.status(400).json({ error: 'Unsupported file type. Please upload a PDF, DOCX, or TXT file.' });
          return;
        }
      } catch {
        res.status(400).json({ error: 'Failed to parse the uploaded document. Please verify it is not corrupted or password-protected.' });
        return;
      }

      const systemInstruction = [
        'You are an expert technical recruiter, ATS optimization specialist, and career editor.',
        'Analyze ONLY facts explicitly stated in the uploaded CV document. NEVER invent degrees, employers, projects, dates, certifications, metrics, or achievements.',
        'If a section is absent from the CV, return an empty array for that section.',
        'Detect concrete grammar, spelling, or phrasing mistakes found in the CV.',
        'Suggest stronger, action-oriented professional wording using ONLY real duties and facts from the CV.',
        'Suggest a stronger career summary grounded strictly in the candidate CV.',
        'Provide practical ATS compatibility recommendations (formatting, keywords, section headers, readability).',
        'Generate an improved, clean, ATS-friendly plain-text CV (improvedCvText) preserving strictly the candidate real qualifications, roles, dates, and education—use placeholders like [Add metric if applicable] instead of fabricating numbers.',
        'Generate targeted, realistic interview questions grounded directly in the candidate CV.',
        jobDescription
          ? 'Compare the CV accurately against the supplied job description and provide an honest jobMatchScore (0-100) and jobMatchSummary.'
          : 'If no job description is provided, set jobMatchScore to 0 and leave jobMatchSummary concise explaining that a job description can be added for comparison.',
      ].join(' ');

      const promptText = [
        targetJobTitle ? `Target Job Title: ${targetJobTitle}` : '',
        jobDescription ? `Job Description for Comparison:\n${jobDescription}` : 'No job description provided.',
        'Extract education, experience, skills, projects, certifications, achievements, strengths, missingQualifications, suggestedQuestions, concise summary, jobMatchScore, jobMatchSummary, plus grammarIssues, wordingImprovements, improvedCareerSummary, atsRecommendations, and improvedCvText.',
      ]
        .filter(Boolean)
        .join('\n\n');

      contentBlocks.push({ type: 'text', text: promptText });

      try {
        const interaction = await callGeminiWithRetry(() =>
          getAi().interactions.create({
            model,
            system_instruction: systemInstruction,
            input: contentBlocks as never,
            generation_config: { thinking_level: 'medium' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  summary: { type: 'string' },
                  education: { type: 'array', items: { type: 'string' } },
                  experience: { type: 'array', items: { type: 'string' } },
                  skills: { type: 'array', items: { type: 'string' } },
                  projects: { type: 'array', items: { type: 'string' } },
                  certifications: { type: 'array', items: { type: 'string' } },
                  achievements: { type: 'array', items: { type: 'string' } },
                  strengths: { type: 'array', items: { type: 'string' } },
                  missingQualifications: { type: 'array', items: { type: 'string' } },
                  suggestedQuestions: { type: 'array', items: { type: 'string' } },
                  grammarIssues: { type: 'array', items: { type: 'string' } },
                  wordingImprovements: { type: 'array', items: { type: 'string' } },
                  improvedCareerSummary: { type: 'string' },
                  atsRecommendations: { type: 'array', items: { type: 'string' } },
                  improvedCvText: { type: 'string' },
                  jobMatchScore: { type: 'integer' },
                  jobMatchSummary: { type: 'string' },
                },
                required: [
                  'summary',
                  'education',
                  'experience',
                  'skills',
                  'projects',
                  'certifications',
                  'achievements',
                  'strengths',
                  'missingQualifications',
                  'suggestedQuestions',
                  'grammarIssues',
                  'wordingImprovements',
                  'improvedCareerSummary',
                  'atsRecommendations',
                  'improvedCvText',
                  'jobMatchScore',
                  'jobMatchSummary',
                ],
              },
            },
          }),
        );
        const result = safeParseJson<Record<string, unknown>>(interaction.output_text, 'Empty CV analysis from AI.');
        res.json({
          fileName: path.basename(file.originalname || 'resume').slice(0, 200),
          fileType: detectedType,
          targetJobTitle,
          summary: String(result.summary || '').slice(0, 2500),
          education: Array.isArray(result.education) ? result.education.slice(0, 15).map(String) : [],
          experience: Array.isArray(result.experience) ? result.experience.slice(0, 20).map(String) : [],
          skills: Array.isArray(result.skills) ? result.skills.slice(0, 40).map(String) : [],
          projects: Array.isArray(result.projects) ? result.projects.slice(0, 15).map(String) : [],
          certifications: Array.isArray(result.certifications) ? result.certifications.slice(0, 15).map(String) : [],
          achievements: Array.isArray(result.achievements) ? result.achievements.slice(0, 15).map(String) : [],
          strengths: Array.isArray(result.strengths) ? result.strengths.slice(0, 12).map(String) : [],
          missingQualifications: Array.isArray(result.missingQualifications)
            ? result.missingQualifications.slice(0, 12).map(String)
            : [],
          suggestedQuestions: Array.isArray(result.suggestedQuestions)
            ? result.suggestedQuestions.slice(0, 12).map(String)
            : [],
          grammarIssues: Array.isArray(result.grammarIssues) ? result.grammarIssues.slice(0, 15).map(String) : [],
          wordingImprovements: Array.isArray(result.wordingImprovements)
            ? result.wordingImprovements.slice(0, 15).map(String)
            : [],
          improvedCareerSummary: String(result.improvedCareerSummary || '').slice(0, 2000),
          atsRecommendations: Array.isArray(result.atsRecommendations)
            ? result.atsRecommendations.slice(0, 15).map(String)
            : [],
          improvedCvText: String(result.improvedCvText || '').slice(0, 12000),
          jobMatchScore: Math.max(0, Math.min(100, Math.round(Number(result.jobMatchScore) || 0))),
          jobMatchSummary: String(result.jobMatchSummary || '').slice(0, 2000),
        });
      } catch (error) {
        const mapped = extractGeminiError(error);
        res.status(mapped.status).json({ error: mapped.message });
      }
    },
  );

  // Career Improvement Plan
  app.post('/api/career/plan', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = careerPlanSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid career plan input.' });
      return;
    }
    const data = parsed.data;
    const model = resolveModel(data.modelName);

    const systemInstruction =
      'You are an experienced career strategist across all industries. Provide practical, specific, structured skill-gap analysis, job role recommendations, learning roadmaps, realistic portfolio project ideas, weekly preparation schedules, and practice focus areas. Never invent past achievements.';

    const prompt = [
      `Target Role: ${data.targetRole}`,
      `Industry: ${data.industry}`,
      `Current Level: ${data.currentLevel}`,
      typeof data.averageScore === 'number' ? `Recent Average Interview Score: ${data.averageScore}/100` : '',
      data.skills?.length ? `Known Skills: ${data.skills.join(', ')}` : '',
      data.weaknesses?.length ? `Observed Interview Weaknesses: ${data.weaknesses.join('; ')}` : '',
      data.goals ? `Candidate Goals: ${data.goals}` : '',
      'Generate a comprehensive, actionable career improvement plan.',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      const interaction = await getAi().interactions.create({
        model,
        system_instruction: systemInstruction,
        input: prompt,
        generation_config: { thinking_level: 'medium' },
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              skillGaps: { type: 'array', items: { type: 'string' } },
              recommendedRoles: { type: 'array', items: { type: 'string' } },
              learningRoadmap: { type: 'array', items: { type: 'string' } },
              portfolioProjects: { type: 'array', items: { type: 'string' } },
              weeklyPlan: { type: 'array', items: { type: 'string' } },
              practiceRecommendations: { type: 'array', items: { type: 'string' } },
              careerSuggestions: { type: 'string' },
            },
            required: [
              'skillGaps',
              'recommendedRoles',
              'learningRoadmap',
              'portfolioProjects',
              'weeklyPlan',
              'practiceRecommendations',
              'careerSuggestions',
            ],
          },
        },
      });
      const result = safeParseJson<Record<string, unknown>>(interaction.output_text, 'Empty career plan from AI.');
      res.json({
        skillGaps: Array.isArray(result.skillGaps) ? result.skillGaps.slice(0, 12).map(String) : [],
        recommendedRoles: Array.isArray(result.recommendedRoles) ? result.recommendedRoles.slice(0, 10).map(String) : [],
        learningRoadmap: Array.isArray(result.learningRoadmap) ? result.learningRoadmap.slice(0, 12).map(String) : [],
        portfolioProjects: Array.isArray(result.portfolioProjects) ? result.portfolioProjects.slice(0, 8).map(String) : [],
        weeklyPlan: Array.isArray(result.weeklyPlan) ? result.weeklyPlan.slice(0, 8).map(String) : [],
        practiceRecommendations: Array.isArray(result.practiceRecommendations)
          ? result.practiceRecommendations.slice(0, 10).map(String)
          : [],
        careerSuggestions: String(result.careerSuggestions || '').slice(0, 2500),
      });
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // AI Profile Improver (polishes headline, About Me, experience, skills, objectives, summary)
  app.post('/api/profile/improve', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = profileImproveSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid profile improvement input.' });
      return;
    }
    const data = parsed.data;
    const hasContent = [
      data.headline,
      data.aboutMe,
      data.workExperience,
      data.skillsAndAchievements,
      data.careerObjectives,
      data.professionalSummary,
      data.targetRole,
    ].some((v) => typeof v === 'string' && v.trim().length > 0);

    if (!hasContent) {
      res.status(400).json({ error: 'Please enter at least one profile field or target role to improve.' });
      return;
    }

    const model = resolveModel(data.modelName);
    const systemInstruction = [
      'You are an executive recruiter and LinkedIn/profile optimization specialist.',
      'Rewrite and elevate the user profile sections into polished, clear, recruiter-friendly language.',
      'STRICT FACTUAL INTEGRITY: Never invent employers, degrees, dates, certifications, or fabricated numbers/metrics. If a section is empty, provide a clean fill-in-the-blank template tailored to the target role using brackets like [X%] or [Key tool].',
      'Keep improvedHeadline concise (under 180 characters) and punchy.',
    ].join(' ');

    const prompt = [
      data.targetRole ? `Target Role: ${data.targetRole}` : '',
      data.industry ? `Industry: ${data.industry}` : '',
      data.experienceLevel ? `Experience Level: ${data.experienceLevel}` : '',
      data.headline ? `Current Headline:\n${data.headline}` : 'Current Headline: (not provided)',
      data.aboutMe ? `Current About Me / Bio:\n${data.aboutMe}` : 'Current About Me / Bio: (not provided)',
      data.workExperience ? `Current Work Experience Descriptions:\n${data.workExperience}` : 'Current Work Experience: (not provided)',
      data.skillsAndAchievements
        ? `Current Skills & Achievements:\n${data.skillsAndAchievements}`
        : 'Current Skills & Achievements: (not provided)',
      data.careerObjectives ? `Current Career Objectives:\n${data.careerObjectives}` : 'Current Career Objectives: (not provided)',
      data.professionalSummary
        ? `Current Professional Summary:\n${data.professionalSummary}`
        : 'Current Professional Summary: (not provided)',
      'Generate polished suggestions for every section plus 3-6 concise recruiter tips.',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const interaction = await callGeminiWithRetry(() =>
        getAi().interactions.create({
          model,
          system_instruction: systemInstruction,
          input: prompt,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                improvedHeadline: { type: 'string' },
                improvedAboutMe: { type: 'string' },
                improvedWorkExperience: { type: 'string' },
                improvedSkillsAndAchievements: { type: 'string' },
                improvedCareerObjectives: { type: 'string' },
                improvedProfessionalSummary: { type: 'string' },
                tips: { type: 'array', items: { type: 'string' } },
              },
              required: [
                'improvedHeadline',
                'improvedAboutMe',
                'improvedWorkExperience',
                'improvedSkillsAndAchievements',
                'improvedCareerObjectives',
                'improvedProfessionalSummary',
                'tips',
              ],
            },
          },
        }),
      );
      const result = safeParseJson<Record<string, unknown>>(interaction.output_text, 'Empty profile suggestions from AI.');
      res.json({
        improvedHeadline: String(result.improvedHeadline || '').slice(0, 220),
        improvedAboutMe: String(result.improvedAboutMe || '').slice(0, 2500),
        improvedWorkExperience: String(result.improvedWorkExperience || '').slice(0, 4000),
        improvedSkillsAndAchievements: String(result.improvedSkillsAndAchievements || '').slice(0, 2500),
        improvedCareerObjectives: String(result.improvedCareerObjectives || '').slice(0, 1500),
        improvedProfessionalSummary: String(result.improvedProfessionalSummary || '').slice(0, 2500),
        tips: Array.isArray(result.tips) ? result.tips.slice(0, 8).map(String) : [],
      });
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // AI CV Maker assistant (summary polish, experience bullet rewrite, skill suggestions)
  app.post('/api/cv/make-assist', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = cvMakerAssistSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid CV assistant request.' });
      return;
    }
    const data = parsed.data;
    const model = resolveModel(data.modelName);

    const strictRules = [
      'You are a senior CV writer and ATS optimization expert.',
      'STRICT FACTUAL INTEGRITY: Never invent employers, degrees, dates, certifications, tools the candidate did not mention, or fabricated metrics/percentages.',
      'Use clean bracket placeholders like [X%] or [team size] only when suggesting where the candidate could add their own real number.',
    ].join(' ');

    try {
      if (data.action === 'summary') {
        if (!data.targetRole?.trim() && !data.summary?.trim() && !data.allExperience?.trim()) {
          res.status(400).json({ error: 'Enter a target job title, summary draft, or experience before generating a summary.' });
          return;
        }
        const prompt = [
          data.targetRole ? `Target Role / Headline: ${data.targetRole}` : '',
          data.summary ? `Current Summary Draft:\n${data.summary}` : '',
          data.allExperience ? `Experience Highlights:\n${data.allExperience}` : '',
          data.education ? `Education:\n${data.education}` : '',
          data.existingSkills?.length ? `Skills: ${data.existingSkills.join(', ')}` : '',
          'Write one crisp, ATS-friendly 2-4 sentence professional summary grounded strictly in the provided facts.',
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await callGeminiWithRetry(() =>
          getAi().interactions.create({
            model,
            system_instruction: strictRules,
            input: prompt,
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: { summary: { type: 'string' } },
                required: ['summary'],
              },
            },
          }),
        );
        const result = safeParseJson<{ summary?: string }>(interaction.output_text, 'Empty summary returned.');
        res.json({ summary: String(result.summary || '').trim().slice(0, 2000) });
        return;
      }

      if (data.action === 'experience') {
        if (!data.experienceBullets?.trim() && !data.experienceRole?.trim()) {
          res.status(400).json({ error: 'Enter a job title or rough responsibilities before improving bullets.' });
          return;
        }
        const prompt = [
          `Role: ${data.experienceRole || 'Not specified'}`,
          `Company: ${data.experienceCompany || 'Not specified'}`,
          data.targetRole ? `Candidate Target Headline: ${data.targetRole}` : '',
          data.experienceBullets
            ? `Draft Duties / Bullets:\n${data.experienceBullets}`
            : 'No draft bullets provided yet — write 3-4 clean starter bullet templates tailored to this role using [bracket placeholders] for specifics.',
          'Return 3-5 concise, high-impact resume bullet points (plain text, one per line, starting with a strong action verb, NO leading dash or bullet character).',
        ]
          .filter(Boolean)
          .join('\n\n');

        const interaction = await callGeminiWithRetry(() =>
          getAi().interactions.create({
            model,
            system_instruction: strictRules,
            input: prompt,
            generation_config: { thinking_level: 'low' },
            store: false,
            response_format: {
              type: 'text',
              mime_type: 'application/json',
              schema: {
                type: 'object',
                properties: {
                  bullets: { type: 'array', items: { type: 'string' } },
                },
                required: ['bullets'],
              },
            },
          }),
        );
        const result = safeParseJson<{ bullets?: unknown[] }>(interaction.output_text, 'Empty bullets returned.');
        const bullets = Array.isArray(result.bullets)
          ? result.bullets
              .map((b) => String(b).replace(/^[•\-*\u2022]\s*/, '').trim())
              .filter(Boolean)
              .slice(0, 8)
          : [];
        res.json({ bullets });
        return;
      }

      // action === 'skills'
      if (!data.targetRole?.trim() && !data.allExperience?.trim()) {
        res.status(400).json({ error: 'Enter a target job title or experience so AI can suggest relevant skills.' });
        return;
      }
      const prompt = [
        data.targetRole ? `Target Role / Headline: ${data.targetRole}` : '',
        data.allExperience ? `Experience:\n${data.allExperience}` : '',
        data.existingSkills?.length ? `Already Listed Skills (do NOT repeat these): ${data.existingSkills.join(', ')}` : '',
        'Suggest 8-12 relevant, ATS-friendly technical and soft skills commonly expected for this role that the candidate can review and add ONLY if they genuinely possess them.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const interaction = await callGeminiWithRetry(() =>
        getAi().interactions.create({
          model,
          system_instruction: strictRules,
          input: prompt,
          generation_config: { thinking_level: 'low' },
          store: false,
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                skills: { type: 'array', items: { type: 'string' } },
              },
              required: ['skills'],
            },
          },
        }),
      );
      const result = safeParseJson<{ skills?: unknown[] }>(interaction.output_text, 'Empty skill suggestions returned.');
      const existingLower = new Set((data.existingSkills || []).map((s) => s.toLowerCase().trim()));
      const skills = Array.isArray(result.skills)
        ? result.skills
            .map((s) => String(s).trim())
            .filter((s) => s && s.length <= 60 && !existingLower.has(s.toLowerCase()))
            .slice(0, 14)
        : [];
      res.json({ skills });
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  // Session-aware AI Career Assistant chat (authenticated users)
  app.post('/api/career/assistant', requireAuth, aiLimiter, async (req: AuthenticatedRequest, res: Response) => {
    const parsed = careerAssistantSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Please enter a valid message for the career assistant.' });
      return;
    }
    const { message, history, userContext, modelName } = parsed.data;
    const model = resolveModel(modelName);

    const contextLines: string[] = [];
    if (userContext?.displayName) contextLines.push(`User Name: ${userContext.displayName}`);
    if (userContext?.targetRole) contextLines.push(`Target Role: ${userContext.targetRole}`);
    if (userContext?.industry) contextLines.push(`Industry: ${userContext.industry}`);
    if (userContext?.experienceLevel) contextLines.push(`Experience Level: ${userContext.experienceLevel}`);
    if (userContext?.headline) contextLines.push(`Current Headline: ${userContext.headline}`);
    if (typeof userContext?.averageScore === 'number') {
      contextLines.push(`Recent Mock Interview Average Score (AI estimate): ${userContext.averageScore}/100`);
    }
    if (userContext?.skills?.length) contextLines.push(`CV Skills: ${userContext.skills.slice(0, 20).join(', ')}`);
    if (userContext?.recentWeaknesses?.length) {
      contextLines.push(`Recent Interview Areas to Improve: ${userContext.recentWeaknesses.slice(0, 6).join('; ')}`);
    }

    const systemInstruction = [
      'You are a knowledgeable, practical, supportive AI Career Coach inside AI Interview Pro.',
      'Help the user with career development, interview preparation, CV improvement, professional communication, job-specific skills, and career goals.',
      'Remember and reference relevant details shared earlier in this conversation session and the user profile context below when provided.',
      'Never invent credentials, job offers, or fake statistics about the user. Be clear, direct, structured, and concise.',
      contextLines.length ? `Authenticated User Context:\n${contextLines.join('\n')}` : '',
    ]
      .filter(Boolean)
      .join('\n\n');

    const conversationInput: Array<{ type: string; content: Array<{ type: string; text: string }> }> = [];
    for (const turn of (history || []).slice(-16)) {
      if (!turn.text.trim()) continue;
      conversationInput.push({
        type: turn.role === 'user' ? 'user_input' : 'model_output',
        content: [{ type: 'text', text: turn.text.trim() }],
      });
    }
    conversationInput.push({
      type: 'user_input',
      content: [{ type: 'text', text: message.trim() }],
    });

    try {
      const interaction = await callGeminiWithRetry(() =>
        getAi().interactions.create({
          model,
          system_instruction: systemInstruction,
          input: conversationInput as never,
          generation_config: { thinking_level: 'low' },
          store: false,
        }),
      );
      const reply = (interaction.output_text || '').trim();
      if (!reply) {
        res.status(502).json({ error: 'The career assistant returned an empty response. Please try again.' });
        return;
      }
      res.json({ reply });
    } catch (error) {
      const mapped = extractGeminiError(error);
      res.status(mapped.status).json({ error: mapped.message });
    }
  });

  app.use((err: Error, _req: Request, res: Response, next: NextFunction) => {
    if (err instanceof multer.MulterError) {
      res.status(400).json({ error: `Upload error: ${err.message}` });
      return;
    }
    next(err);
  });

  // Return clean JSON 404 for unknown API paths instead of falling through to SPA HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  return app;
}

export const app = createApiApp();
export default app;

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vitePkg = 'vite';
    const { createServer: createViteServer } = await import(vitePkg);
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AI Interview Pro server running on http://localhost:${PORT}`);
  });
}

if (!IS_VERCEL) {
  startServer().catch((err) => {
    console.error('Failed to start server:', err);
    process.exit(1);
  });
}
