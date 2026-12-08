import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { auth } from '../lib/firebase';
import { translateTriOrMulti } from '../lib/languages';
import {
  addNotificationToFirestore,
  createOrCompletePaymentInFirestore,
} from '../services/firestoreSync';
import { useSkillQuest } from '../context/SkillQuestContext';

export interface PiUser {
  uid: string;
  username: string;
}

export interface PiNotificationItem {
  id: string;
  title: string;
  body: string;
  category: 'pi_reward' | 'streak' | 'system';
  createdAt: string;
  read: boolean;
}

export interface PiRewardedAdResult {
  rewarded: boolean;
  adId?: string;
  reason?: string;
}

export interface PiInterstitialAdResult {
  shown: boolean;
  result?: string;
  reason?: string;
}

export type PiBenefitType =
  | 'supporter_badge'
  | 'streak_shield'
  | 'pro_pass'
  | 'wallet_deposit'
  | 'monthly_subscription';

export interface PiPaymentResult {
  success: boolean;
  paymentId?: string;
  txid?: string;
  error?: string;
}

interface PiAdReadyResponse {
  type: 'interstitial' | 'rewarded' | string;
  ready: boolean;
}

interface PiRequestAdResponse {
  type: 'interstitial' | 'rewarded' | string;
  result:
    | 'AD_LOADED'
    | 'AD_FAILED_TO_LOAD'
    | 'AD_NOT_AVAILABLE'
    | 'ADS_NOT_SUPPORTED'
    | string;
}

interface PiShowAdResponse {
  type: 'interstitial' | 'rewarded' | string;
  result:
    | 'AD_REWARDED'
    | 'AD_CLOSED'
    | 'AD_DISPLAY_ERROR'
    | 'AD_NETWORK_ERROR'
    | 'AD_NOT_AVAILABLE'
    | 'ADS_NOT_SUPPORTED'
    | 'USER_UNAUTHENTICATED';
  adId?: string;
}

interface PiIncompletePayment {
  identifier?: string;
  transaction?: { txid?: string };
}

interface PiPaymentCallbacks {
  onReadyForServerApproval: (paymentId: string) => void;
  onReadyForServerCompletion: (paymentId: string, txid: string) => void;
  onCancel: (paymentId: string) => void;
  onError: (error: Error, payment?: unknown) => void;
}

interface PiSdk {
  init: (options: { version: string; sandbox?: boolean }) => void;
  authenticate: (
    scopes: string[],
    onIncompletePaymentFound: (payment: PiIncompletePayment) => void
  ) => Promise<{ accessToken: string; user: { uid: string; username?: string } }>;
  createPayment?: (
    paymentData: {
      amount: number;
      memo: string;
      metadata: Record<string, unknown>;
    },
    callbacks: PiPaymentCallbacks
  ) => void;
  Ads?: {
    isAdReady: (adType: 'interstitial' | 'rewarded') => Promise<PiAdReadyResponse>;
    requestAd: (adType: 'interstitial' | 'rewarded') => Promise<PiRequestAdResponse>;
    showAd: (adType: 'interstitial' | 'rewarded') => Promise<PiShowAdResponse>;
  };
  nativeFeaturesList?: () => Promise<string[]>;
}

declare global {
  interface Window {
    Pi?: PiSdk;
    __sqPiSdkInitialized?: boolean;
  }
}

interface PiAuthContextValue {
  user: PiUser | null;
  busy: boolean;
  adBusy: boolean;
  paymentBusy: boolean;
  error: string | null;
  isSandboxMode: boolean;
  piSdkAvailable: boolean;
  piApiConfigured: boolean;
  nativeFeatures: string[];
  adsSupported: boolean;
  piNotifications: PiNotificationItem[];
  signIn: () => Promise<PiUser | null>;
  signOut: () => Promise<void>;
  showRewardedAd: (
    purpose?: 'repair' | 'bonus_xp' | 'mining' | 'wallet_bonus'
  ) => Promise<PiRewardedAdResult>;
  showInterstitialAd: () => Promise<PiInterstitialAdResult>;
  startPiPayment: (options: {
    amount: number;
    memo: string;
    benefit: PiBenefitType;
    metadata?: Record<string, unknown>;
  }) => Promise<PiPaymentResult>;
  markPiNotificationsRead: () => void;
  pushPiNotification: (
    title: string,
    body: string,
    category?: PiNotificationItem['category']
  ) => void;
  sessionToken: string | null;
}

const PiAuthContext = createContext<PiAuthContextValue | null>(null);

function detectSandboxMode(): boolean {
  if (typeof window !== 'undefined') {
    const params = new URLSearchParams(window.location.search);
    const sandboxParam = params.get('sandbox')?.toLowerCase();
    if (sandboxParam === 'true') return true;
    if (sandboxParam === 'false') return false;

    const referrer = (document.referrer || '').toLowerCase();
    const loc = window.location as Location & { ancestorOrigins?: DOMStringList };
    const ancestors = loc.ancestorOrigins ? Array.from(loc.ancestorOrigins).join(' ').toLowerCase() : '';
    if (
      referrer.includes('sandbox.minepi.com') ||
      ancestors.includes('sandbox.minepi.com') ||
      window.location.hostname.includes('sandbox')
    ) {
      return true;
    }
  }
  return false;
}

const PI_SANDBOX_ENABLED = detectSandboxMode();
const PI_NOTIF_STORAGE_KEY = 'skillquest_pi_notifications_v1';
const PI_USER_CACHE_KEY = 'skillquest_pi_verified_user_v1';
const PI_SESSION_TOKEN_KEY = 'sq_pi_session_token_v1';
const PI_OAUTH_STATE_KEY = 'sq_pi_oauth_state_v1';
const PI_OAUTH_RETURN_KEY = 'sq_pi_oauth_return_v1';
const RETIRED_PI_OAUTH_CLIENT_ID = 'bA4pH6uV7NrotsZNBbT4FOeXgRAs5M_A5-EQkecF29o';
const RAW_PI_OAUTH_CLIENT_ID = (import.meta.env.VITE_PI_OAUTH_CLIENT_ID || '').trim();
const PI_OAUTH_CLIENT_ID =
  RAW_PI_OAUTH_CLIENT_ID && RAW_PI_OAUTH_CLIENT_ID !== RETIRED_PI_OAUTH_CLIENT_ID
    ? RAW_PI_OAUTH_CLIENT_ID
    : '1aSEkPcVfFevlRcfJB1kVO-j2HhXwQGM946FzvoZF2k';
let sdkInitialized = false;
let sdkLoadPromise: Promise<PiSdk> | null = null;

function readStoredPiSessionToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(PI_SESSION_TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeStoredPiSessionToken(token: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (token) {
      window.localStorage.setItem(PI_SESSION_TOKEN_KEY, token);
    } else {
      window.localStorage.removeItem(PI_SESSION_TOKEN_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

function readCachedPiUser(): PiUser | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PI_USER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PiUser>;
    if (typeof parsed.uid === 'string' && parsed.uid && typeof parsed.username === 'string' && parsed.username) {
      return { uid: parsed.uid, username: parsed.username };
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedPiUser(user: PiUser | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (user) {
      window.localStorage.setItem(PI_USER_CACHE_KEY, JSON.stringify(user));
    } else {
      window.localStorage.removeItem(PI_USER_CACHE_KEY);
    }
  } catch {
    // Ignore storage issues
  }
}

function isPiBrowserOrSandboxHost(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = (navigator.userAgent || '').toLowerCase();
  const referrer = (document.referrer || '').toLowerCase();
  const host = (window.location.hostname || '').toLowerCase();
  const loc = window.location as Location & { ancestorOrigins?: DOMStringList };
  const ancestors = loc.ancestorOrigins ? Array.from(loc.ancestorOrigins).join(' ').toLowerCase() : '';
  return (
    ua.includes('pibrowser') ||
    ua.includes('pi browser') ||
    ua.includes('minepi') ||
    host.endsWith('.pinet.com') ||
    referrer.includes('minepi.com') ||
    referrer.includes('pinet.com') ||
    ancestors.includes('minepi.com') ||
    ancestors.includes('pinet.com')
  );
}

function generateOAuthState(): string {
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function buildPiOAuthAuthorizeUrl(state: string): string {
  const redirectUri = `${window.location.origin}/signin/callback`;
  const params = new URLSearchParams({
    response_type: 'token',
    client_id: PI_OAUTH_CLIENT_ID,
    redirect_uri: redirectUri,
    scope: 'username',
    state,
  });
  return `https://accounts.pinet.com/oauth/authorize?${params.toString()}`;
}

function ensurePiInitialized(pi: PiSdk): PiSdk {
  if (typeof window !== 'undefined' && window.__sqPiSdkInitialized) {
    sdkInitialized = true;
  }
  if (!sdkInitialized) {
    pi.init({ version: '2.0', sandbox: detectSandboxMode() });
    sdkInitialized = true;
    if (typeof window !== 'undefined') {
      window.__sqPiSdkInitialized = true;
    }
  }
  return pi;
}

function loadPiSdk(): Promise<PiSdk> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Pi SDK requires a browser environment.'));
  }

  if (window.Pi) {
    return Promise.resolve(ensurePiInitialized(window.Pi));
  }

  if (sdkLoadPromise) {
    return sdkLoadPromise;
  }

  sdkLoadPromise = new Promise<PiSdk>((resolve, reject) => {
    let settled = false;
    let pollTimer: number | null = null;
    let timeoutTimer: number | null = null;

    const cleanup = () => {
      if (pollTimer !== null) window.clearInterval(pollTimer);
      if (timeoutTimer !== null) window.clearTimeout(timeoutTimer);
    };

    const succeed = (pi: PiSdk) => {
      if (settled) return;
      settled = true;
      cleanup();
      resolve(ensurePiInitialized(pi));
    };

    const fail = (msg: string) => {
      if (settled) return;
      settled = true;
      cleanup();
      sdkLoadPromise = null;
      reject(new Error(msg));
    };

    const finalize = () => {
      if (window.Pi) {
        succeed(window.Pi);
      } else {
        fail('Pi SDK unavailable. Open SkillQuest inside Pi Browser or Pi Sandbox.');
      }
    };

    // Poll briefly in case the preloaded <script defer> finished right before listeners attached
    pollTimer = window.setInterval(() => {
      if (window.Pi) {
        succeed(window.Pi);
      }
    }, 100);

    timeoutTimer = window.setTimeout(() => {
      if (window.Pi) {
        succeed(window.Pi);
      } else {
        fail('Could not load Pi SDK script.');
      }
    }, 4500);

    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://sdk.minepi.com/pi-sdk.js"]'
    );

    if (existing) {
      existing.addEventListener('load', finalize, { once: true });
      existing.addEventListener(
        'error',
        () => fail('Could not load Pi SDK script.'),
        { once: true }
      );
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://sdk.minepi.com/pi-sdk.js';
    script.async = true;
    script.onload = finalize;
    script.onerror = () => fail('Could not load Pi SDK script.');
    document.head.appendChild(script);
  });

  return sdkLoadPromise;
}

export function PiAuthProvider({ children }: { children: React.ReactNode }) {
  const {
    preferredLanguage,
    showToast,
    linkPiAccountHandle,
    hydratePiCloudAccount,
    clearPiCloudAccount,
  } = useSkillQuest();
  const [user, setUser] = useState<PiUser | null>(() => readCachedPiUser());
  const [sessionToken, setSessionToken] = useState<string | null>(() => readStoredPiSessionToken());
  const [busy, setBusy] = useState(false);
  const [adBusy, setAdBusy] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [piApiConfigured, setPiApiConfigured] = useState<boolean>(false);
  const [nativeFeatures, setNativeFeatures] = useState<string[]>([]);
  const sdkUserAuthedRef = useRef(false);
  const sdkPaymentsAuthedRef = useRef(false);
  const lastInterstitialAtRef = useRef(0);
  const interstitialBusyRef = useRef(false);
  const [adsUnsupportedBySdk, setAdsUnsupportedBySdk] = useState(false);
  const [piSdkAvailable, setPiSdkAvailable] = useState<boolean>(
    () => typeof window !== 'undefined' && Boolean(window.Pi)
  );
  const [piNotifications, setPiNotifications] = useState<PiNotificationItem[]>(() => {
    if (typeof window === 'undefined') return [];
    try {
      const raw = window.localStorage.getItem(PI_NOTIF_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed.slice(0, 20) : [];
    } catch {
      return [];
    }
  });

  const pushPiNotification = useCallback(
    (title: string, body: string, category: PiNotificationItem['category'] = 'pi_reward') => {
      const item: PiNotificationItem = {
        id: `pi-n-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        title,
        body,
        category,
        createdAt: new Date().toISOString(),
        read: false,
      };
      setPiNotifications((prev) => {
        const next = [item, ...prev].slice(0, 20);
        try {
          window.localStorage.setItem(PI_NOTIF_STORAGE_KEY, JSON.stringify(next));
        } catch {
          // Ignore storage quota issues
        }
        return next;
      });

      const fbUid = auth.currentUser?.uid;
      if (fbUid && auth.currentUser?.emailVerified) {
        void addNotificationToFirestore(fbUid, {
          title,
          body,
          category,
          read: false,
        }).catch(() => {});
      }
    },
    []
  );

  const markPiNotificationsRead = useCallback(() => {
    setPiNotifications((prev) => {
      const next = prev.map((n) => ({ ...n, read: true }));
      try {
        window.localStorage.setItem(PI_NOTIF_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore
      }
      return next;
    });
  }, []);

  const handleIncompletePayment = useCallback(async (payment: PiIncompletePayment) => {
    const paymentId = payment?.identifier;
    const txid = payment?.transaction?.txid;
    if (!paymentId || !txid) return;
    try {
      await fetch('/api/pi/payments/complete', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'SkillQuest',
        },
        body: JSON.stringify({ paymentId, txid }),
      });
    } catch {
      // Passive recovery best-effort
    }
  }, []);

  useEffect(() => {
    let active = true;

    const verifyPiAccessToken = async (
      accessToken: string
    ): Promise<{ user: PiUser; sessionToken: string | null }> => {
      const verifyRes = await fetch('/api/pi/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'SkillQuest',
        },
        body: JSON.stringify({ accessToken }),
      });

      const body = (await verifyRes.json().catch(() => ({}))) as Partial<PiUser> & {
        sessionToken?: string;
        error?: string;
      };

      if (!verifyRes.ok || !body.uid || !body.username) {
        throw new Error(
          body.error || `Server verification for Pi sign-in failed (HTTP ${verifyRes.status}).`
        );
      }

      const token = typeof body.sessionToken === 'string' && body.sessionToken ? body.sessionToken : null;
      if (token) {
        writeStoredPiSessionToken(token);
      }

      return {
        user: {
          uid: body.uid,
          username: body.username,
        },
        sessionToken: token,
      };
    };

    const handleOAuthCallbackIfPresent = async (): Promise<boolean> => {
      if (typeof window === 'undefined') return false;
      const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      const queryParams = new URLSearchParams(window.location.search);
      const isCallbackPath = window.location.pathname.replace(/\/+$/, '') === '/signin/callback';
      const accessToken = hashParams.get('access_token') || queryParams.get('access_token');
      const oauthError = hashParams.get('error') || queryParams.get('error');
      const oauthErrorDesc =
        hashParams.get('error_description') || queryParams.get('error_description');
      const returnedState = hashParams.get('state') || queryParams.get('state');

      if (!isCallbackPath && !accessToken && !oauthError) {
        return false;
      }

      let returnPath = '/';
      let expectedState: string | null = null;
      try {
        expectedState = window.sessionStorage.getItem(PI_OAUTH_STATE_KEY);
        const savedReturn = window.sessionStorage.getItem(PI_OAUTH_RETURN_KEY);
        if (savedReturn && savedReturn.startsWith('/')) {
          returnPath = savedReturn;
        }
        window.sessionStorage.removeItem(PI_OAUTH_STATE_KEY);
        window.sessionStorage.removeItem(PI_OAUTH_RETURN_KEY);
      } catch {
        // Ignore storage restrictions
      }

      const cleanUrl = () => {
        try {
          window.history.replaceState({}, document.title, returnPath || '/');
        } catch {
          // Ignore history error
        }
      };

      if (oauthError) {
        cleanUrl();
        const message = oauthErrorDesc || `Pi Sign-In cancelled (${oauthError}).`;
        if (active) {
          setError(message);
          showToast('Pi Sign-In', message, 'info');
        }
        return true;
      }

      if (!accessToken) {
        if (isCallbackPath) cleanUrl();
        return false;
      }

      if (expectedState && returnedState && returnedState !== expectedState) {
        cleanUrl();
        const message = 'Pi Sign-In state mismatch. Please try signing in again.';
        if (active) {
          setError(message);
          showToast('Pi Sign-In', message, 'info');
        }
        return true;
      }

      cleanUrl();
      if (active) setBusy(true);
      try {
        const verified = await verifyPiAccessToken(accessToken);
        if (!active) return true;
        setUser(verified.user);
        setSessionToken(verified.sessionToken);
        writeCachedPiUser(verified.user);
        linkPiAccountHandle(verified.user.username);
        void hydratePiCloudAccount(verified.user, verified.sessionToken);
        const title = translateTriOrMulti(preferredLanguage, {
          en: 'Connected with Pi Network',
          ar: 'تم الاتصال بشبكة Pi',
          fr: 'Connecté avec Pi Network',
          es: 'Conectado con Pi Network',
          de: 'Mit Pi Network verbunden',
          tr: 'Pi Network ile bağlanıldı',
        });
        showToast(title, `@${verified.user.username}`, 'success');
        pushPiNotification(
          title,
          translateTriOrMulti(preferredLanguage, {
            en: `Signed in via Pi Sign-In as @${verified.user.username}.`,
            ar: `تم تسجيل الدخول عبر Pi Sign-In بالحساب @${verified.user.username}.`,
            fr: `Connecté via Pi Sign-In en tant que @${verified.user.username}.`,
            es: `Conectado mediante Pi Sign-In como @${verified.user.username}.`,
            de: `Über Pi Sign-In als @${verified.user.username} angemeldet.`,
            tr: `Pi Sign-In ile @${verified.user.username} olarak giriş yapıldı.`,
          }),
          'system'
        );
      } catch (err) {
        if (active) {
          const msg = err instanceof Error ? err.message : 'Pi Sign-In verification failed.';
          setError(msg);
          showToast('Pi Sign-In', msg, 'info');
        }
      } finally {
        if (active) setBusy(false);
      }
      return true;
    };

    const hydratePiSession = async () => {
      const handledCallback = await handleOAuthCallbackIfPresent();
      if (handledCallback || !active) return;

      const cachedToken = readStoredPiSessionToken();
      try {
        const headers: Record<string, string> = {};
        if (cachedToken) {
          headers['X-Pi-Session'] = cachedToken;
        }
        const res = await fetch('/api/pi/status', {
          method: 'GET',
          credentials: 'include',
          headers,
        });
        if (!res.ok || !active) return;
        const payload = (await res.json()) as {
          user?: PiUser | null;
          piApiConfigured?: boolean;
        };
        if (active) {
          setPiApiConfigured(Boolean(payload.piApiConfigured));
        }
        if (active && payload.user?.uid && payload.user?.username) {
          setUser(payload.user);
          writeCachedPiUser(payload.user);
          linkPiAccountHandle(payload.user.username);
          void hydratePiCloudAccount(payload.user, cachedToken);
        } else if (active) {
          const cached = readCachedPiUser();
          if (cached) {
            setUser(cached);
            linkPiAccountHandle(cached.username);
            void hydratePiCloudAccount(cached, cachedToken);
          }
        }
      } catch {
        // Ignore passive check errors
      }
    };

    void hydratePiSession();
    void loadPiSdk()
      .then(async (pi) => {
        if (!active) return;
        setPiSdkAvailable(true);
        if (typeof pi.nativeFeaturesList === 'function') {
          try {
            const features = await pi.nativeFeaturesList();
            if (active && Array.isArray(features)) {
              setNativeFeatures(features);
            }
          } catch {
            // Native features detection unavailable outside Pi Browser
          }
        }
      })
      .catch(() => {
        if (active) setPiSdkAvailable(false);
      });

    return () => {
      active = false;
    };
  }, [hydratePiCloudAccount, linkPiAccountHandle, preferredLanguage, pushPiNotification, showToast]);

  const startOAuthImplicitSignIn = useCallback((): boolean => {
    if (typeof window === 'undefined' || !PI_OAUTH_CLIENT_ID) return false;
    if (window.self !== window.top) {
      const msg = translateTriOrMulti(preferredLanguage, {
        en: 'Open the direct app URL or Pi Browser to complete Pi Sign-In.',
        ar: 'افتح رابط التطبيق مباشرة أو داخل متصفح Pi لإتمام تسجيل الدخول بـ Pi.',
        fr: 'Ouvrez l’URL directe ou Pi Browser pour terminer Pi Sign-In.',
        es: 'Abre la URL directa o Pi Browser para completar Pi Sign-In.',
        de: 'Öffne die direkte App-URL oder den Pi Browser für Pi Sign-In.',
        tr: 'Pi Sign-In için doğrudan uygulama bağlantısını veya Pi Browser’ı açın.',
      });
      setError(msg);
      showToast('Pi Sign-In', msg, 'info');
      return false;
    }

    const state = generateOAuthState();
    try {
      window.sessionStorage.setItem(PI_OAUTH_STATE_KEY, state);
      const currentRelative = `${window.location.pathname}${window.location.search}`;
      window.sessionStorage.setItem(
        PI_OAUTH_RETURN_KEY,
        currentRelative && currentRelative !== '/signin/callback' ? currentRelative : '/'
      );
    } catch {
      // Proceed even if sessionStorage is restricted
    }

    window.location.assign(buildPiOAuthAuthorizeUrl(state));
    return true;
  }, [preferredLanguage, showToast]);

  const runWithTimeout = useCallback(async <T,>(promise: Promise<T>, ms: number, timeoutMsg: string): Promise<T> => {
    let timer: number | undefined;
    try {
      return await Promise.race([
        promise,
        new Promise<T>((_, reject) => {
          timer = window.setTimeout(() => reject(new Error(timeoutMsg)), ms);
        }),
      ]);
    } finally {
      if (timer !== undefined) window.clearTimeout(timer);
    }
  }, []);

  const detectPiNativeRuntime = useCallback(
    async (pi: PiSdk): Promise<boolean> => {
      if (isPiBrowserOrSandboxHost() || nativeFeatures.length > 0) {
        return true;
      }
      if (typeof pi.nativeFeaturesList === 'function') {
        try {
          const features = await runWithTimeout(
            pi.nativeFeaturesList(),
            1600,
            'Pi native bridge unavailable outside Pi Browser.'
          );
          if (Array.isArray(features)) {
            if (features.length > 0) {
              setNativeFeatures(features);
            }
            return true;
          }
        } catch {
          // Outside Pi Browser native bridge
        }
      }
      return false;
    },
    [nativeFeatures.length, runWithTimeout]
  );

  const signIn = useCallback(async (): Promise<PiUser | null> => {
    setBusy(true);
    setError(null);
    try {
      let pi: PiSdk | null = null;
      try {
        pi = await loadPiSdk();
        setPiSdkAvailable(true);
      } catch {
        pi = null;
      }

      const inPiRuntime = pi ? await detectPiNativeRuntime(pi) : false;
      if (!pi || !inPiRuntime) {
        startOAuthImplicitSignIn();
        return null;
      }

      let authRes;
      let grantedPayments = false;
      const extractErrMsg = (e: unknown): string => {
        if (e instanceof Error && e.message) return e.message;
        if (typeof e === 'string' && e.trim()) return e.trim();
        if (e && typeof e === 'object' && 'message' in e && typeof (e as { message?: unknown }).message === 'string') {
          return String((e as { message: string }).message);
        }
        return '';
      };

      try {
        authRes = await runWithTimeout(
          pi.authenticate(['username', 'payments'], handleIncompletePayment),
          25_000,
          'Pi authentication timed out.'
        );
        grantedPayments = true;
      } catch (scopeErr) {
        const rawMsg = extractErrMsg(scopeErr);
        const scopeMsg = rawMsg.toLowerCase();
        const userCancelled =
          scopeMsg.includes('cancel') || scopeMsg.includes('denied') || scopeMsg.includes('declined');
        if (
          !isPiBrowserOrSandboxHost() &&
          (scopeMsg.includes('pi browser') || scopeMsg.includes('outside') || scopeMsg.includes('timeout')) &&
          typeof window !== 'undefined' &&
          window.self === window.top
        ) {
          startOAuthImplicitSignIn();
          return null;
        }
        if (!userCancelled) {
          try {
            authRes = await runWithTimeout(
              pi.authenticate(['username'], handleIncompletePayment),
              20_000,
              'Pi authentication timed out.'
            );
          } catch (fallbackErr) {
            throw fallbackErr instanceof Error
              ? fallbackErr
              : new Error(extractErrMsg(fallbackErr) || rawMsg || 'Pi authentication failed.');
          }
        } else {
          throw scopeErr instanceof Error
            ? scopeErr
            : new Error(rawMsg || 'Pi sign-in was cancelled.');
        }
      }

      sdkUserAuthedRef.current = true;
      sdkPaymentsAuthedRef.current = grantedPayments;

      const verifyRes = await fetch('/api/pi/verify', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'SkillQuest',
        },
        body: JSON.stringify({ accessToken: authRes.accessToken }),
      });

      const body = (await verifyRes.json().catch(() => ({}))) as Partial<PiUser> & {
        sessionToken?: string;
        error?: string;
      };

      if (!verifyRes.ok || !body.uid || !body.username) {
        throw new Error(
          body.error || `Server verification for Pi sign-in failed (HTTP ${verifyRes.status}).`
        );
      }

      const verifiedToken =
        typeof body.sessionToken === 'string' && body.sessionToken ? body.sessionToken : null;
      if (verifiedToken) {
        writeStoredPiSessionToken(verifiedToken);
        setSessionToken(verifiedToken);
      }

      const verifiedUser: PiUser = {
        uid: body.uid,
        username: body.username,
      };
      setUser(verifiedUser);
      writeCachedPiUser(verifiedUser);
      linkPiAccountHandle(verifiedUser.username);
      void hydratePiCloudAccount(verifiedUser, verifiedToken);

      const title = translateTriOrMulti(preferredLanguage, {
        en: 'Connected with Pi Network',
        ar: 'تم الاتصال بشبكة Pi',
        fr: 'Connecté avec Pi Network',
        es: 'Conectado con Pi Network',
        de: 'Mit Pi Network verbunden',
        tr: 'Pi Network ile bağlanıldı',
      });
      const desc = `@${verifiedUser.username}`;
      showToast(title, desc, 'success');
      pushPiNotification(
        title,
        translateTriOrMulti(preferredLanguage, {
          en: `Signed in via Pi Network as @${verifiedUser.username}.`,
          ar: `تم تسجيل الدخول عبر Pi Network بالحساب @${verifiedUser.username}.`,
          fr: `Connecté via Pi Network en tant que @${verifiedUser.username}.`,
          es: `Conectado mediante Pi Network como @${verifiedUser.username}.`,
          de: `Über Pi Network als @${verifiedUser.username} angemeldet.`,
          tr: `Pi Network ile @${verifiedUser.username} olarak giriş yapıldı.`,
        }),
        'system'
      );
      return verifiedUser;
    } catch (err) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : typeof err === 'string' && err.trim()
            ? err.trim()
            : 'Pi sign-in failed. Open SkillQuest inside Pi Browser or Pi Sandbox.';
      setError(message);
      showToast('Pi Network', message, 'info');
      return null;
    } finally {
      setBusy(false);
    }
  }, [
    detectPiNativeRuntime,
    handleIncompletePayment,
    hydratePiCloudAccount,
    linkPiAccountHandle,
    preferredLanguage,
    pushPiNotification,
    runWithTimeout,
    showToast,
    startOAuthImplicitSignIn,
  ]);

  const signOut = useCallback(async () => {
    setBusy(true);
    try {
      await fetch('/api/pi/logout', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'X-Requested-With': 'SkillQuest',
        },
      });
    } catch {
      // Ignore transient failure
    } finally {
      sdkUserAuthedRef.current = false;
      sdkPaymentsAuthedRef.current = false;
      writeCachedPiUser(null);
      writeStoredPiSessionToken(null);
      setSessionToken(null);
      setUser(null);
      setError(null);
      clearPiCloudAccount();
      setBusy(false);
      showToast('Pi Session Ended', 'Your Pi Network session has been disconnected.', 'info');
    }
  }, [clearPiCloudAccount, showToast]);

  const ensureSdkAuthenticatedForAds = useCallback(
    async (pi: PiSdk): Promise<boolean> => {
      if (sdkUserAuthedRef.current) return true;
      try {
        const authRes = await runWithTimeout(
          pi.authenticate(['username'], handleIncompletePayment),
          20_000,
          'Pi authentication timed out.'
        );
        sdkUserAuthedRef.current = true;
        if (!user && authRes?.accessToken) {
          const verifyRes = await fetch('/api/pi/verify', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'SkillQuest',
            },
            body: JSON.stringify({ accessToken: authRes.accessToken }),
          });
          const body = (await verifyRes.json().catch(() => ({}))) as Partial<PiUser> & {
            sessionToken?: string;
          };
          if (verifyRes.ok && body.uid && body.username) {
            if (typeof body.sessionToken === 'string' && body.sessionToken) {
              writeStoredPiSessionToken(body.sessionToken);
              setSessionToken(body.sessionToken);
            }
            const verifiedUser = { uid: body.uid, username: body.username };
            setUser(verifiedUser);
            writeCachedPiUser(verifiedUser);
            linkPiAccountHandle(verifiedUser.username);
            void hydratePiCloudAccount(verifiedUser, body.sessionToken ?? readStoredPiSessionToken());
          }
        }
        return true;
      } catch {
        return false;
      }
    },
    [handleIncompletePayment, hydratePiCloudAccount, linkPiAccountHandle, runWithTimeout, user]
  );

  const formatAdsUnsupportedReason = useCallback(() => {
    if (PI_SANDBOX_ENABLED) {
      return translateTriOrMulti(preferredLanguage, {
        en: 'Pi Developer Ad Network is not supported inside Pi Sandbox. Open the live app directly in Pi Browser.',
        ar: 'شبكة إعلانات Pi غير مدعومة داخل وضع Sandbox؛ افتح رابط التطبيق مباشرة في متصفح Pi Browser على الشبكة الرئيسية.',
        fr: 'Pi Ad Network n’est pas disponible en mode Sandbox. Ouvrez l’app directement dans Pi Browser.',
        es: 'Pi Ad Network no funciona en modo Sandbox. Abre la app directamente en Pi Browser.',
        de: 'Pi Ad Network wird im Sandbox-Modus nicht unterstützt. Öffne die App direkt im Pi Browser.',
        tr: 'Pi Reklam Ağı Sandbox modunda desteklenmez. Uygulamayı doğrudan Pi Browser içinde açın.',
      });
    }
    return translateTriOrMulti(preferredLanguage, {
      en: 'Pi Ads are not available in this Pi Browser build. Update Pi Browser or verify Dev Ad Network approval.',
      ar: 'إعلانات Pi غير متاحة في هذه النسخة من Pi Browser حالياً. حدّث Pi Browser وتأكد من تفعيل التطبيق في شبكة إعلانات Pi.',
      fr: 'Pi Ads indisponible dans cette version de Pi Browser. Mettez à jour Pi Browser ou vérifiez l’approbation Dev Ad Network.',
      es: 'Pi Ads no está disponible en esta versión de Pi Browser. Actualiza Pi Browser o verifica tu aprobación.',
      de: 'Pi Ads in dieser Pi-Browser-Version nicht verfügbar. Bitte aktualisieren oder Ad-Network-Freigabe prüfen.',
      tr: 'Pi Reklamları bu Pi Browser sürümünde kullanılamıyor. Pi Browser’ı güncelleyin veya Dev Ad Network onayını kontrol edin.',
    });
  }, [preferredLanguage]);

  const showRewardedAd = useCallback(
    async (
      purpose: 'repair' | 'bonus_xp' | 'mining' | 'wallet_bonus' = 'repair'
    ): Promise<PiRewardedAdResult> => {
      const isMining = purpose === 'mining';
      const isWalletBonus = purpose === 'wallet_bonus';
      const isBonusXp = purpose === 'bonus_xp';
      setAdBusy(true);
      try {
        const pi = await loadPiSdk();
        const inPiRuntime = await detectPiNativeRuntime(pi);
        if (!pi.Ads || typeof pi.Ads.showAd !== 'function' || !inPiRuntime) {
          return {
            rewarded: false,
            reason: translateTriOrMulti(preferredLanguage, {
              en: 'Open SkillQuest inside Pi Browser to watch Pi Rewarded Ads.',
              ar: 'افتح التطبيق داخل متصفح Pi Browser لمشاهدة إعلانات Pi بمكافأة.',
              fr: 'Ouvrez SkillQuest dans Pi Browser pour regarder les annonces Pi récompensées.',
              es: 'Abre SkillQuest dentro de Pi Browser para ver anuncios con recompensa Pi.',
              de: 'Öffne SkillQuest im Pi Browser, um Pi Rewarded Ads anzusehen.',
              tr: 'Ödüllü Pi reklamları için SkillQuest’i Pi Browser içinde açın.',
            }),
          };
        }

        const authed = await ensureSdkAuthenticatedForAds(pi);
        if (!authed) {
          return {
            rewarded: false,
            reason: translateTriOrMulti(preferredLanguage, {
              en: 'Sign in with Pi inside Pi Browser to verify rewarded ads.',
              ar: 'سجّل الدخول بحساب Pi داخل Pi Browser للتحقق من مكافآت الإعلانات.',
              fr: 'Connectez-vous avec Pi dans Pi Browser pour valider les annonces récompensées.',
              es: 'Inicia sesión con Pi en Pi Browser para validar anuncios con recompensa.',
              de: 'Melde dich im Pi Browser mit Pi an, um Rewarded Ads zu nutzen.',
              tr: 'Ödüllü reklamları doğrulamak için Pi Browser içinde Pi ile giriş yapın.',
            }),
          };
        }

        const readyState = await runWithTimeout(
          pi.Ads.isAdReady('rewarded'),
          12_000,
          'Timed out checking Pi Ad availability.'
        );
        if (!readyState.ready) {
          const reqRes = await runWithTimeout(
            pi.Ads.requestAd('rewarded'),
            15_000,
            'Timed out requesting Pi Ad.'
          );
          if (reqRes.result === 'ADS_NOT_SUPPORTED') {
            setAdsUnsupportedBySdk(true);
            return {
              rewarded: false,
              reason: formatAdsUnsupportedReason(),
            };
          }
          if (reqRes.result !== 'AD_LOADED') {
            return {
              rewarded: false,
              reason: translateTriOrMulti(preferredLanguage, {
                en: 'Pi Ad is not available right now. Please try again shortly.',
                ar: 'إعلان Pi غير متاح حالياً، حاول مرة أخرى بعد قليل.',
                fr: 'Annonce Pi temporairement indisponible, réessayez dans un instant.',
                es: 'El anuncio de Pi no está disponible ahora mismo. Inténtalo en un momento.',
                de: 'Pi-Anzeige derzeit nicht verfügbar. Bitte gleich erneut versuchen.',
                tr: 'Pi reklamı şu anda uygun değil. Lütfen biraz sonra tekrar deneyin.',
              }),
            };
          }
        }

        let showRes = await pi.Ads.showAd('rewarded');
        if (showRes.result === 'USER_UNAUTHENTICATED') {
          sdkUserAuthedRef.current = false;
          const reauthed = await ensureSdkAuthenticatedForAds(pi);
          if (reauthed) {
            showRes = await pi.Ads.showAd('rewarded');
          }
        }

        if (showRes.result === 'ADS_NOT_SUPPORTED') {
          setAdsUnsupportedBySdk(true);
          return {
            rewarded: false,
            reason: formatAdsUnsupportedReason(),
          };
        }

        if (showRes.result === 'USER_UNAUTHENTICATED') {
          return {
            rewarded: false,
            reason: translateTriOrMulti(preferredLanguage, {
              en: 'Pi authentication is required before watching a rewarded ad.',
              ar: 'يلزم تسجيل الدخول عبر Pi قبل مشاهدة إعلان بمكافأة.',
              fr: 'L’authentification Pi est requise avant de voir une annonce récompensée.',
              es: 'Se requiere autenticación Pi antes de ver un anuncio con recompensa.',
              de: 'Vor einer Rewarded Ad ist eine Pi-Anmeldung erforderlich.',
              tr: 'Ödüllü reklam izlemeden önce Pi kimlik doğrulaması gerekir.',
            }),
          };
        }

        if (showRes.result !== 'AD_REWARDED') {
          return {
            rewarded: false,
            reason:
              showRes.result === 'AD_CLOSED'
                ? isMining
                  ? translateTriOrMulti(preferredLanguage, {
                      en: 'Watch the full ad to claim your daily yield.',
                      ar: 'يرجى إكمال مشاهدة الإعلان لاستلام المكافأة اليومية.',
                      fr: 'Regardez l’annonce jusqu’à la fin pour réclamer la récompense.',
                      es: 'Mira el anuncio completo para reclamar tu recompensa.',
                      de: 'Sieh dir die Anzeige vollständig an, um die Belohnung zu erhalten.',
                      tr: 'Ödülü almak için reklamı sonuna kadar izleyin.',
                    })
                  : isBonusXp
                    ? translateTriOrMulti(preferredLanguage, {
                        en: 'Watch the full Pi Ad to unlock your Bonus XP.',
                        ar: 'شاهد إعلان Pi كاملاً للحصول على نقاط الخبرة الإضافية.',
                        fr: 'Regardez l’annonce Pi en entier pour débloquer le bonus XP.',
                        es: 'Mira el anuncio Pi completo para desbloquear tu XP extra.',
                        de: 'Sieh dir die Pi-Anzeige vollständig an, um Bonus-XP zu erhalten.',
                        tr: 'Bonus XP için Pi reklamını sonuna kadar izleyin.',
                      })
                    : translateTriOrMulti(preferredLanguage, {
                        en: 'Watch the full Pi Ad to repair the missed day.',
                        ar: 'يرجى إكمال مشاهدة الإعلان لإصلاح اليوم الفائت.',
                        fr: 'Regardez l’annonce jusqu’à la fin pour réparer le jour manqué.',
                        es: 'Mira el anuncio completo para reparar el día perdido.',
                        de: 'Sieh dir die Anzeige bis zum Ende an, um den Tag zu retten.',
                        tr: 'Kaçırılan günü onarmak için reklamı sonuna kadar izleyin.',
                      })
                : translateTriOrMulti(preferredLanguage, {
                    en: `Pi Ad could not be completed (${showRes.result}).`,
                    ar: `تعذر إكمال إعلان Pi (${showRes.result}).`,
                    fr: `L’annonce Pi n’a pas pu être affichée (${showRes.result}).`,
                    es: `No se pudo completar el anuncio Pi (${showRes.result}).`,
                    de: `Pi-Anzeige konnte nicht abgeschlossen werden (${showRes.result}).`,
                    tr: `Pi reklamı tamamlanamadı (${showRes.result}).`,
                  }),
          };
        }

        // Per Pi Developer Ad Network docs (ads.md): never grant rewards without
        // server-side verification confirming mediator_ack_status === 'granted'.
        if (!showRes.adId) {
          return {
            rewarded: false,
            reason: translateTriOrMulti(preferredLanguage, {
              en: 'Ad verification ID was missing. Ensure the app is approved in Pi Developer Ad Network.',
              ar: 'معرّف التحقق (adId) غير متوفر. تأكد من تفعيل التطبيق في شبكة إعلانات Pi للمطورين.',
              fr: 'Identifiant adId manquant. Vérifiez l’approbation dans Pi Developer Ad Network.',
              es: 'Falta el adId de verificación. Verifica la aprobación en Pi Developer Ad Network.',
              de: 'adId fehlt. Stelle sicher, dass die App im Pi Developer Ad Network freigegeben ist.',
              tr: 'adId doğrulama kimliği eksik. Uygulamanın Pi Reklam Ağı onayını kontrol edin.',
            }),
          };
        }

        const verifyRes = await fetch('/api/pi/ads/verify', {
          method: 'POST',
          credentials: 'include',
          headers: {
            'Content-Type': 'application/json',
            'X-Requested-With': 'SkillQuest',
          },
          body: JSON.stringify({ adId: showRes.adId }),
        });
        const verifyData = (await verifyRes.json().catch(() => ({}))) as {
          verified?: boolean;
          unconfigured?: boolean;
          alreadyRedeemed?: boolean;
          status?: string | null;
          error?: string;
        };

        if (!verifyRes.ok || verifyData.verified !== true) {
          return {
            rewarded: false,
            adId: showRes.adId,
            reason: verifyData.unconfigured
              ? translateTriOrMulti(preferredLanguage, {
                  en: 'Server PI_API_KEY must be configured to verify Pi Ad rewards.',
                  ar: 'يجب ضبط PI_API_KEY على الخادم للتحقق من مكافآت إعلانات Pi.',
                  fr: 'La clé serveur PI_API_KEY doit être configurée pour valider les annonces Pi.',
                  es: 'Se requiere configurar PI_API_KEY en el servidor para validar recompensas Pi Ads.',
                  de: 'PI_API_KEY muss auf dem Server konfiguriert sein, um Pi Ads zu verifizieren.',
                  tr: 'Pi reklam ödüllerini doğrulamak için sunucuda PI_API_KEY ayarlanmalıdır.',
                })
              : verifyData.error ||
                translateTriOrMulti(preferredLanguage, {
                  en: 'Pi Platform API did not confirm this ad reward yet.',
                  ar: 'لم تؤكد منصة Pi مكافأة هذا الإعلان بعد.',
                  fr: 'L’API Pi Platform n’a pas confirmé cette récompense.',
                  es: 'La API de Pi Platform no confirmó esta recompensa.',
                  de: 'Die Pi Platform API hat diese Anzeigenbelohnung nicht bestätigt.',
                  tr: 'Pi Platform API bu reklam ödülünü henüz onaylamadı.',
                }),
          };
        }

        pushPiNotification(
          translateTriOrMulti(preferredLanguage, {
            en: isWalletBonus
              ? 'Wallet Bonus Credited'
              : isBonusXp
                ? 'Pi Ad Bonus XP Credited'
                : isMining
                  ? 'SQT Balance Credited'
                  : 'Streak Day Repaired',
            ar: isWalletBonus
              ? 'تمت إضافة مكافأة المحفظة'
              : isBonusXp
                ? 'تم تأكيد مكافأة إعلان Pi'
                : isMining
                  ? 'تم تأكيد مكافأة SQT'
                  : 'تم إصلاح اليوم الفائت بنجاح',
            fr: isWalletBonus
              ? 'Bonus Portefeuille crédité'
              : isBonusXp
                ? 'Bonus XP Pi Ad crédité'
                : isMining
                  ? 'Solde SQT crédité'
                  : 'Jour de série réparé',
            es: isWalletBonus
              ? 'Bono de Billetera acreditado'
              : isBonusXp
                ? 'Bono XP de Pi Ad acreditado'
                : isMining
                  ? 'Saldo SQT acreditado'
                  : 'Día de racha reparado',
            de: isWalletBonus
              ? 'Wallet-Bonus gutgeschrieben'
              : isBonusXp
                ? 'Pi-Ad-Bonus-XP gutgeschrieben'
                : isMining
                  ? 'SQT-Guthaben bestätigt'
                  : 'Serientag wiederhergestellt',
            tr: isWalletBonus
              ? 'Cüzdan Bonusu Eklendi'
              : isBonusXp
                ? 'Pi Reklam Bonus XP Eklendi'
                : isMining
                  ? 'SQT Bakiyesi Onaylandı'
                  : 'Seri Günü Onarıldı',
          }),
          isWalletBonus
            ? translateTriOrMulti(preferredLanguage, {
                en: `${PI_SANDBOX_ENABLED ? 'Test-Pi' : 'Pi'} bonus credited to your wallet.`,
                ar: `تمت إضافة مكافأة ${PI_SANDBOX_ENABLED ? 'Test-Pi' : 'Pi'} إلى محفظتك.`,
                fr: `Bonus ${PI_SANDBOX_ENABLED ? 'Test-Pi' : 'Pi'} crédité sur votre portefeuille.`,
                es: `Bono ${PI_SANDBOX_ENABLED ? 'Test-Pi' : 'Pi'} acreditado en tu billetera.`,
                de: `${PI_SANDBOX_ENABLED ? 'Test-Pi' : 'Pi'}-Bonus gutgeschrieben.`,
                tr: `${PI_SANDBOX_ENABLED ? 'Test-Pi' : 'Pi'} bonusu cüzdanına eklendi.`,
              })
            : isBonusXp
              ? translateTriOrMulti(preferredLanguage, {
                  en: 'Verified Pi Rewarded Ad session (+XP boost).',
                  ar: 'تم التحقق من مشاهدة إعلان Pi بنجاح وإضافة نقاط الخبرة.',
                  fr: 'Annonce récompensée Pi vérifiée (+XP).',
                  es: 'Anuncio con recompensa Pi verificado (+XP).',
                  de: 'Pi Rewarded Ad bestätigt (+XP).',
                  tr: 'Doğrulanmış Pi Ödüllü Reklam (+XP).',
                })
              : isMining
                ? translateTriOrMulti(preferredLanguage, {
                    en: 'Your SQT balance has been updated.',
                    ar: 'تم تحديث رصيد SQT في محفظتك.',
                    fr: 'Votre solde SQT a été mis à jour.',
                    es: 'Tu saldo SQT ha sido actualizado.',
                    de: 'Dein SQT-Bestand wurde aktualisiert.',
                    tr: 'SQT bakiyen güncellendi.',
                  })
                : translateTriOrMulti(preferredLanguage, {
                    en: 'Your streak day repair has been credited.',
                    ar: 'تم إصلاح اليوم الفائت وإضافة مكافأة السلسلة.',
                    fr: 'Votre jour de série manqué a été réparé.',
                    es: 'Tu día de racha perdido ha sido reparado.',
                    de: 'Dein verpasster Tag wurde wiederhergestellt.',
                    tr: 'Kaçırılan seri günün başarıyla onarıldı.',
                  }),
          isMining || isWalletBonus || isBonusXp ? 'pi_reward' : 'streak'
        );

        return { rewarded: true, adId: showRes.adId };
      } catch (err) {
        return {
          rewarded: false,
          reason:
            err instanceof Error
              ? err.message
              : 'Unable to verify reward session outside Pi Browser.',
        };
      } finally {
        setAdBusy(false);
      }
    },
    [
      detectPiNativeRuntime,
      ensureSdkAuthenticatedForAds,
      formatAdsUnsupportedReason,
      preferredLanguage,
      pushPiNotification,
      runWithTimeout,
    ]
  );

  const showInterstitialAd = useCallback(async (): Promise<PiInterstitialAdResult> => {
    const now = Date.now();
    if (interstitialBusyRef.current || now - lastInterstitialAtRef.current < 90_000) {
      return { shown: false, result: 'COOLDOWN' };
    }
    interstitialBusyRef.current = true;
    try {
      const pi = await loadPiSdk();
      const inPiRuntime = await detectPiNativeRuntime(pi);
      if (!pi.Ads || typeof pi.Ads.showAd !== 'function' || !inPiRuntime) {
        return { shown: false, result: 'ADS_NOT_SUPPORTED' };
      }

      const isAdReadyResponse = await runWithTimeout(
        pi.Ads.isAdReady('interstitial'),
        12_000,
        'Timed out checking Pi interstitial ad.'
      );
      if (isAdReadyResponse.ready !== true) {
        const requestAdResponse = await runWithTimeout(
          pi.Ads.requestAd('interstitial'),
          15_000,
          'Timed out requesting Pi interstitial ad.'
        );
        if (requestAdResponse.result === 'ADS_NOT_SUPPORTED') {
          setAdsUnsupportedBySdk(true);
          return { shown: false, result: requestAdResponse.result };
        }
        if (requestAdResponse.result !== 'AD_LOADED') {
          return { shown: false, result: requestAdResponse.result };
        }
      }

      let showAdResponse = await pi.Ads.showAd('interstitial');
      if (showAdResponse.result === 'USER_UNAUTHENTICATED') {
        sdkUserAuthedRef.current = false;
        const reauthed = await ensureSdkAuthenticatedForAds(pi);
        if (reauthed) {
          showAdResponse = await pi.Ads.showAd('interstitial');
        }
      }
      if (showAdResponse.result === 'ADS_NOT_SUPPORTED') {
        setAdsUnsupportedBySdk(true);
        return { shown: false, result: showAdResponse.result };
      }
      if (showAdResponse.result === 'AD_CLOSED') {
        lastInterstitialAtRef.current = Date.now();
        return { shown: true, result: showAdResponse.result };
      }
      return { shown: false, result: showAdResponse.result };
    } catch (err) {
      return {
        shown: false,
        reason: err instanceof Error ? err.message : 'Interstitial ad unavailable.',
      };
    } finally {
      interstitialBusyRef.current = false;
    }
  }, [detectPiNativeRuntime, ensureSdkAuthenticatedForAds, runWithTimeout]);

  const startPiPayment = useCallback(
    async ({
      amount,
      memo,
      benefit,
      metadata,
    }: {
      amount: number;
      memo: string;
      benefit: PiBenefitType;
      metadata?: Record<string, unknown>;
    }): Promise<PiPaymentResult> => {
      setPaymentBusy(true);
      try {
        const pi = await loadPiSdk();
        const inPiRuntime = await detectPiNativeRuntime(pi);
        if (typeof pi.createPayment !== 'function' || !inPiRuntime) {
          return {
            success: false,
            error: translateTriOrMulti(preferredLanguage, {
              en: 'Open SkillQuest inside Pi Browser to complete Pi Payments.',
              ar: 'افتح التطبيق داخل متصفح Pi Browser لإتمام الدفع عبر Pi.',
              fr: 'Ouvrez SkillQuest dans Pi Browser pour effectuer un paiement Pi.',
              es: 'Abre SkillQuest en Pi Browser para completar el pago Pi.',
              de: 'Öffne SkillQuest im Pi Browser, um die Pi-Zahlung abzuschließen.',
              tr: 'Pi ödemesini tamamlamak için SkillQuest’i Pi Browser içinde açın.',
            }),
          };
        }

        let activeUser = user;
        if (!sdkPaymentsAuthedRef.current || !activeUser) {
          try {
            const authRes = await pi.authenticate(['username', 'payments'], handleIncompletePayment);
            sdkUserAuthedRef.current = true;
            sdkPaymentsAuthedRef.current = true;
            if ((!activeUser || (authRes?.user?.uid && authRes.user.uid !== activeUser.uid)) && authRes?.accessToken) {
              const verifyRes = await fetch('/api/pi/verify', {
                method: 'POST',
                credentials: 'include',
                headers: {
                  'Content-Type': 'application/json',
                  'X-Requested-With': 'SkillQuest',
                },
                body: JSON.stringify({ accessToken: authRes.accessToken }),
              });
              const body = (await verifyRes.json().catch(() => ({}))) as Partial<PiUser> & {
                sessionToken?: string;
              };
              if (verifyRes.ok && body.uid && body.username) {
                if (typeof body.sessionToken === 'string' && body.sessionToken) {
                  writeStoredPiSessionToken(body.sessionToken);
                  setSessionToken(body.sessionToken);
                }
                activeUser = { uid: body.uid, username: body.username };
                setUser(activeUser);
                writeCachedPiUser(activeUser);
                linkPiAccountHandle(activeUser.username);
                void hydratePiCloudAccount(activeUser, body.sessionToken ?? readStoredPiSessionToken());
              }
            }
          } catch (authErr) {
            return {
              success: false,
              error:
                authErr instanceof Error
                  ? authErr.message
                  : translateTriOrMulti(preferredLanguage, {
                      en: 'Open SkillQuest inside Pi Browser to authorize Pi payments.',
                      ar: 'افتح التطبيق داخل Pi Browser للموافقة على الدفع عبر شبكة Pi.',
                      fr: 'Ouvrez SkillQuest dans Pi Browser pour autoriser le paiement Pi.',
                      es: 'Abre SkillQuest en Pi Browser para autorizar el pago Pi.',
                      de: 'Öffne SkillQuest im Pi Browser, um die Pi-Zahlung zu autorisieren.',
                      tr: 'Pi ödemesini onaylamak için SkillQuest’i Pi Browser içinde açın.',
                    }),
            };
          }
        }

        if (!activeUser) {
          return { success: false, error: 'Sign in with Pi Network first.' };
        }

        const cleanAmount = Math.round(amount * 10000) / 10000;

        return await new Promise<PiPaymentResult>((resolve) => {
          let settled = false;
          const finish = (res: PiPaymentResult) => {
            if (!settled) {
              settled = true;
              resolve(res);
            }
          };

          try {
            pi.createPayment!(
              {
                amount: cleanAmount,
                memo,
                metadata: { ...(metadata ?? {}), benefit, uid: activeUser.uid },
              },
              {
                onReadyForServerApproval: async (paymentId) => {
                  try {
                    const fbUid = auth.currentUser?.uid;
                    if (fbUid && auth.currentUser?.emailVerified) {
                      void createOrCompletePaymentInFirestore(fbUid, {
                        paymentId,
                        amountPi: amount,
                        memo,
                        status: 'pending',
                        benefit,
                      }).catch(() => {});
                    }
                    const approveRes = await fetch('/api/pi/payments/approve', {
                      method: 'POST',
                      credentials: 'include',
                      headers: {
                        'Content-Type': 'application/json',
                        'X-Requested-With': 'SkillQuest',
                      },
                      body: JSON.stringify({ paymentId }),
                    });
                    if (!approveRes.ok) {
                      const errBody = (await approveRes.json().catch(() => ({}))) as { error?: string };
                      finish({
                        success: false,
                        paymentId,
                        error: errBody.error || 'Server payment approval failed.',
                      });
                    }
                  } catch (approveErr) {
                    finish({
                      success: false,
                      paymentId,
                      error:
                        approveErr instanceof Error
                          ? approveErr.message
                          : 'Unable to approve payment on server.',
                    });
                  }
                },
                onReadyForServerCompletion: async (paymentId, txid) => {
                  try {
                    const completeRes = await fetch('/api/pi/payments/complete', {
                      method: 'POST',
                      credentials: 'include',
                      headers: {
                        'Content-Type': 'application/json',
                        'X-Requested-With': 'SkillQuest',
                      },
                      body: JSON.stringify({ paymentId, txid }),
                    });
                    const fbUid = auth.currentUser?.uid;
                    if (completeRes.ok) {
                      if (fbUid && auth.currentUser?.emailVerified) {
                        void createOrCompletePaymentInFirestore(fbUid, {
                          paymentId,
                          amountPi: amount,
                          memo,
                          status: 'completed',
                          txid,
                          benefit,
                        }).catch(() => {});
                      }
                      pushPiNotification(
                        'Pi Payment Completed',
                        `${memo} (${amount} π)`,
                        'pi_reward'
                      );
                      finish({ success: true, paymentId, txid });
                    } else {
                      const errBody = (await completeRes.json().catch(() => ({}))) as {
                        error?: string;
                      };
                      finish({
                        success: false,
                        paymentId,
                        txid,
                        error: errBody.error || 'Server payment completion failed.',
                      });
                    }
                  } catch (completeErr) {
                    finish({
                      success: false,
                      paymentId,
                      txid,
                      error:
                        completeErr instanceof Error
                          ? completeErr.message
                          : 'Unable to complete payment on server.',
                    });
                  }
                },
                onCancel: (paymentId) => {
                  const fbUid = auth.currentUser?.uid;
                  if (fbUid && auth.currentUser?.emailVerified) {
                    void createOrCompletePaymentInFirestore(fbUid, {
                      paymentId,
                      amountPi: amount,
                      memo,
                      status: 'cancelled',
                      benefit,
                    }).catch(() => {});
                  }
                  finish({ success: false, paymentId, error: 'Payment was cancelled.' });
                },
                onError: (err) => {
                  const msg = err?.message || 'Pi payment encountered an error.';
                  if (/auth|scope|payment|incomplete/i.test(msg)) {
                    sdkPaymentsAuthedRef.current = false;
                  }
                  finish({
                    success: false,
                    error: msg,
                  });
                },
              }
            );
          } catch (createErr) {
            finish({
              success: false,
              error:
                createErr instanceof Error
                  ? createErr.message
                  : 'Unable to start Pi payment.',
            });
          }
        });
      } finally {
        setPaymentBusy(false);
      }
    },
    [detectPiNativeRuntime, handleIncompletePayment, hydratePiCloudAccount, linkPiAccountHandle, preferredLanguage, pushPiNotification, user]
  );

  const adsSupported = useMemo(() => {
    if (adsUnsupportedBySdk) return false;
    return (
      piSdkAvailable &&
      (isPiBrowserOrSandboxHost() || nativeFeatures.length > 0) &&
      typeof window !== 'undefined' &&
      Boolean(window.Pi?.Ads)
    );
  }, [adsUnsupportedBySdk, nativeFeatures.length, piSdkAvailable]);

  const value = useMemo<PiAuthContextValue>(
    () => ({
      user,
      busy,
      adBusy,
      paymentBusy,
      error,
      isSandboxMode: PI_SANDBOX_ENABLED,
      piSdkAvailable,
      piApiConfigured,
      nativeFeatures,
      adsSupported,
      piNotifications,
      signIn,
      signOut,
      showRewardedAd,
      showInterstitialAd,
      startPiPayment,
      markPiNotificationsRead,
      pushPiNotification,
      sessionToken,
    }),
    [
      user,
      busy,
      adBusy,
      paymentBusy,
      error,
      piSdkAvailable,
      piApiConfigured,
      nativeFeatures,
      adsSupported,
      piNotifications,
      signIn,
      signOut,
      showRewardedAd,
      showInterstitialAd,
      startPiPayment,
      markPiNotificationsRead,
      pushPiNotification,
      sessionToken,
    ]
  );

  return <PiAuthContext.Provider value={value}>{children}</PiAuthContext.Provider>;
}

export function usePiUser(): PiAuthContextValue {
  const ctx = useContext(PiAuthContext);
  if (!ctx) {
    throw new Error('usePiUser must be used within PiAuthProvider');
  }
  return ctx;
}

export function PiSignInButton() {
  const { user, busy, error, signIn, signOut } = usePiUser();
  const { preferredLanguage } = useSkillQuest();

  const labelConnect = translateTriOrMulti(preferredLanguage, {
    en: 'Sign in with Pi',
    ar: 'دخول Pi',
    fr: 'Pi Network',
    es: 'Entrar con Pi',
    de: 'Pi-Login',
    tr: 'Pi Giriş',
  });

  return (
    <button
      type="button"
      onClick={() => void (user ? signOut() : signIn())}
      disabled={busy}
      title={error ?? (user ? `π @${user.username}` : labelConnect)}
      className="min-h-[38px] px-2.5 sm:px-3.5 py-1.5 rounded-xl border border-[#F59E0B]/40 bg-[#F59E0B]/12 hover:bg-[#F59E0B]/20 text-xs md:text-sm font-semibold text-[#FDE68A] whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 transition-colors disabled:opacity-60"
    >
      <span className="font-display font-bold text-[#FBBF24]">π</span>
      {busy ? (
        <span>…</span>
      ) : user ? (
        <span className="font-mono-num">@{user.username}</span>
      ) : (
        <>
          <span className="sm:hidden">Pi</span>
          <span className="hidden sm:inline">{labelConnect}</span>
        </>
      )}
    </button>
  );
}
