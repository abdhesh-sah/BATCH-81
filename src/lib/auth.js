import { getState, setState } from '../state.js';
import { byRoll } from '../utils/students.js';
import { getClient, REMOTE } from './supabase.js';

const REMEMBER_KEY = 'ACEM-2081-remembered-emails-v1';
const LOCAL_USER_KEY = 'ACEM-2081-local-user-roll-v1';

/** abdhesh.ace081bei004@acem.edu.np -> ACE081BEI004 (mirrors public.email_roll() in schema.sql). */
export function rollFromEmail(email = '') {
  const m = String(email).trim().toLowerCase().match(/(?:^|[._-])(ace081(?:bct|bei|bce|bel)\d{3})@acem\.edu\.np$/);
  const roll = m?.[1].toUpperCase();
  return roll && byRoll(roll) ? roll : null;
}

/** Suggest an ACEM email pattern from a student record, e.g. aaradhya.ace081bei001@acem.edu.np */
export function suggestEmailForStudent(student) {
  if (!student?.name || !student?.roll) return '';
  const first = student.name.trim().toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9]/g, '');
  return `${first}.${student.roll.toLowerCase()}@acem.edu.np`;
}

export function getRememberedEmails() {
  try {
    const arr = JSON.parse(localStorage.getItem(REMEMBER_KEY) || '[]');
    return Array.isArray(arr) ? arr.filter((e) => rollFromEmail(e)).slice(0, 4) : [];
  } catch {
    return [];
  }
}

export function rememberEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  if (!rollFromEmail(clean)) return;
  const next = [clean, ...getRememberedEmails().filter((e) => e !== clean)].slice(0, 4);
  try { localStorage.setItem(REMEMBER_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

export function forgetRememberedEmail(email) {
  const clean = String(email || '').trim().toLowerCase();
  const next = getRememberedEmails().filter((e) => e !== clean);
  try { localStorage.setItem(REMEMBER_KEY, JSON.stringify(next)); } catch { /* ignore */ }
}

const BAD_EMAIL = 'Use your ACEM college email, e.g. name.ace081bei004@acem.edu.np';
const friendly = (e) => {
  const msg = e?.message || String(e);
  if (/database error saving new user|only acem/i.test(msg)) return BAD_EMAIL;
  if (/invalid login credentials/i.test(msg)) return 'Incorrect email or password. Try again, reset it, or use a one-time email code.';
  if (/email not confirmed/i.test(msg)) return 'Please confirm your email first (check your inbox or use Email Code sign-in).';
  if (/user already registered/i.test(msg)) return 'An account with this email already exists — switch to Sign In or use Email Code.';
  if (/password should be at least/i.test(msg)) return 'Password must be at least 6 characters.';
  if (/rate limit|too many|email rate limit/i.test(msg)) return 'Too many attempts. Please wait a minute and try again.';
  if (/expired|invalid/i.test(msg) && /token|otp|code/i.test(msg)) return 'That code is wrong or has expired. Request a new one.';
  return msg;
};

function friendlyOAuthError(error, description) {
  const reason = `${error || ''} ${description || ''}`.toLowerCase();
  if (/database error saving new user|only acem/.test(reason)) return BAD_EMAIL;
  if (/access_denied|cancelled|canceled|user denied/.test(reason)) {
    return 'Google sign-in was cancelled. You can try again or use email sign-in.';
  }
  if (/email|domain|acem/.test(reason)) {
    return 'Google sign-in needs an ACEM college account. Try again with your @acem.edu.np account or use email sign-in.';
  }
  return 'Google sign-in did not complete. Please try again or use email sign-in.';
}

export function consumeAuthRedirectError() {
  const url = new URL(window.location.href);
  const query = url.searchParams;
  const hash = new URLSearchParams(url.hash.replace(/^#/, ''));
  const error = query.get('error') || hash.get('error');
  const description = query.get('error_description') || hash.get('error_description');
  if (!error && !description) return;

  query.delete('error');
  query.delete('error_description');
  hash.delete('error');
  hash.delete('error_description');
  const remainingHash = hash.toString();
  const cleanedUrl = `${url.pathname}${query.toString() ? `?${query}` : ''}${remainingHash ? `#${remainingHash}` : ''}`;
  window.history.replaceState(window.history.state, '', cleanedUrl);
  setState({ authOpen: true, authError: friendlyOAuthError(error, description) });
}

async function buildUser(session, client) {
  if (!session?.user) return null;
  const email = session.user.email || '';
  const roll = rollFromEmail(email);
  if (!roll) return { rejected: true, email };
  let isAdmin = false;
  try { const { data } = await client.rpc('is_admin'); isAdmin = data === true; } catch { /* not an admin */ }
  const provider = session.user.app_metadata?.provider || 'email';
  rememberEmail(email);
  return {
    id: session.user.id,
    email,
    roll,
    student: byRoll(roll) || null,
    isAdmin,
    provider,
    isLocal: false,
  };
}

async function apply(session, client, eventName) {
  const u = await buildUser(session, client);
  if (u?.rejected) {            // logged in with a non-ACEM account (e.g. Google): kick them out
    await client.auth.signOut();
    setState({ user: null, authError: BAD_EMAIL });
    return;
  }
  const patch = { user: u };
  if (u) patch.authError = '';
  if (eventName === 'PASSWORD_RECOVERY' && u) {
    patch.accountOpen = true;
  }
  setState(patch);
}

export async function initAuth() {
  if (!REMOTE) {
    let savedRoll = null;
    try { savedRoll = localStorage.getItem(LOCAL_USER_KEY); } catch { /* ignore */ }
    if (savedRoll) {
      const stu = byRoll(savedRoll);
      if (stu) {
        setState({
          user: {
            id: `local-${stu.roll}`,
            email: suggestEmailForStudent(stu),
            roll: stu.roll,
            student: stu,
            isAdmin: false,
            provider: 'local',
            isLocal: true,
          },
          authReady: true,
        });
        consumeAuthRedirectError();
        return;
      }
    }
    setState({ authReady: true });
    consumeAuthRedirectError();
    return;
  }
  const client = await getClient();
  const { data } = await client.auth.getSession();
  await apply(data.session, client, 'INITIAL_SESSION');
  setState({ authReady: true });
  client.auth.onAuthStateChange((evt, session) => { setTimeout(() => apply(session, client, evt), 0); });
  consumeAuthRedirectError();
}

export async function sendCode(email, captchaToken) {
  const clean = email.trim().toLowerCase();
  if (!rollFromEmail(clean)) throw new Error(BAD_EMAIL);
  const client = await getClient();
  const { error } = await client.auth.signInWithOtp({
    email: clean,
    options: {
      shouldCreateUser: true,
      emailRedirectTo: location.origin + location.pathname,
      ...(captchaToken ? { captchaToken } : {}),
    },
  });
  if (error) throw new Error(friendly(error));
  rememberEmail(clean);
}

export async function verifyCode(email, token, captchaToken) {
  const client = await getClient();
  const { error } = await client.auth.verifyOtp({
    email: email.trim().toLowerCase(),
    token: token.trim(),
    type: 'email',
    ...(captchaToken ? { options: { captchaToken } } : {}),
  });
  if (error) throw new Error(friendly(error));
}

export async function signInWithPassword(email, password, captchaToken) {
  const clean = email.trim().toLowerCase();
  if (!rollFromEmail(clean)) throw new Error(BAD_EMAIL);
  if (!password) throw new Error('Enter your password.');
  const client = await getClient();
  const { error } = await client.auth.signInWithPassword({
    email: clean,
    password,
    ...(captchaToken ? { options: { captchaToken } } : {}),
  });
  if (error) throw new Error(friendly(error));
  rememberEmail(clean);
}

export async function signUpWithPassword(email, password, captchaToken) {
  const clean = email.trim().toLowerCase();
  if (!rollFromEmail(clean)) throw new Error(BAD_EMAIL);
  if (!password || password.length < 6) throw new Error('Choose a password with at least 6 characters.');
  const client = await getClient();
  const { data, error } = await client.auth.signUp({
    email: clean,
    password,
    options: {
      emailRedirectTo: location.origin + location.pathname,
      ...(captchaToken ? { captchaToken } : {}),
    },
  });
  if (error) throw new Error(friendly(error));
  rememberEmail(clean);
  return { needsConfirmation: !data.session };
}

export async function sendPasswordReset(email, captchaToken) {
  const clean = email.trim().toLowerCase();
  if (!rollFromEmail(clean)) throw new Error(BAD_EMAIL);
  const client = await getClient();
  const { error } = await client.auth.resetPasswordForEmail(clean, {
    redirectTo: location.origin + location.pathname,
    ...(captchaToken ? { captchaToken } : {}),
  });
  if (error) throw new Error(friendly(error));
}

export async function updatePassword(newPassword) {
  if (!REMOTE) throw new Error('Password settings require Supabase login mode.');
  if (!newPassword || newPassword.length < 6) throw new Error('Password must be at least 6 characters.');
  const client = await getClient();
  const { error } = await client.auth.updateUser({ password: newPassword });
  if (error) throw new Error(friendly(error));
}

export async function signInWithGoogle(afterView = 'wall') {
  const client = await getClient();
  try { sessionStorage.setItem('hub-after-login', afterView); } catch { /* private mode */ }
  const { error } = await client.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo: location.origin + location.pathname, queryParams: { hd: 'acem.edu.np' } },
  });
  if (error) throw new Error(friendly(error));
}

export function signInLocalStudent(roll) {
  if (REMOTE) throw new Error('Local preview sign-in is disabled in verified Supabase mode.');
  const stu = byRoll(roll);
  if (!stu) throw new Error('Student roll number not found.');
  try { localStorage.setItem(LOCAL_USER_KEY, stu.roll); } catch { /* ignore */ }
  setState({
    user: {
      id: `local-${stu.roll}`,
      email: suggestEmailForStudent(stu),
      roll: stu.roll,
      student: stu,
      isAdmin: false,
      provider: 'local',
      isLocal: true,
    },
    authOpen: false,
    authError: '',
  });
}

export async function signOut() {
  if (!REMOTE) {
    try { localStorage.removeItem(LOCAL_USER_KEY); } catch { /* ignore */ }
    setState({ user: null, accountOpen: false, profileEditOpen: false });
    return;
  }
  const client = await getClient();
  await client?.auth.signOut();
  setState({ user: null, accountOpen: false, profileEditOpen: false });
}

export const currentUser = () => getState().user;
