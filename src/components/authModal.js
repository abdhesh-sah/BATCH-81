import {
  forgetRememberedEmail,
  getRememberedEmails,
  rollFromEmail,
  sendCode,
  sendPasswordReset,
  signInLocalStudent,
  signInWithGoogle,
  signInWithPassword,
  signUpWithPassword,
  suggestEmailForStudent,
  verifyCode,
} from '../lib/auth.js';
import { GOOGLE_LOGIN, REMOTE, TURNSTILE_SITE_KEY } from '../lib/supabase.js';
import { getState, setState } from '../state.js';
import { $, esc } from '../utils/dom.js';
import { avatarImg, byRoll, deptName, students } from '../utils/students.js';

const ui = {
  method: REMOTE ? 'password' : 'local', // 'password' | 'otp' | 'local'
  passMode: 'signin', // 'signin' | 'signup' | 'forgot'
  otpStep: 'email', // 'email' | 'code'
  email: '',
  msg: '',
  info: '',
  busy: false,
  resendLeft: 0,
  localQuery: '',
};

let resendTimer = null;
let captchaToken = '';
let turnstileWidgetId = null;
let turnstileContainer = null;
let turnstileScriptPromise = null;

const captchaEnabled = REMOTE && Boolean(TURNSTILE_SITE_KEY);

function removeTurnstileWidget() {
  captchaToken = '';
  if (turnstileWidgetId !== null && window.turnstile) {
    window.turnstile.remove(turnstileWidgetId);
  }
  turnstileWidgetId = null;
  turnstileContainer = null;
}

function resetTurnstileWidget() {
  captchaToken = '';
  if (turnstileWidgetId !== null && turnstileContainer?.isConnected && window.turnstile) {
    window.turnstile.reset(turnstileWidgetId);
  }
}

function loadTurnstile() {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (!turnstileScriptPromise) {
    turnstileScriptPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.async = true;
      script.defer = true;
      script.onload = () => window.turnstile
        ? resolve(window.turnstile)
        : reject(new Error('Cloudflare Turnstile did not initialize.'));
      script.onerror = () => reject(new Error('Could not load Cloudflare Turnstile.'));
      document.head.appendChild(script);
    });
  }
  return turnstileScriptPromise;
}

async function mountTurnstile(root) {
  const container = root.querySelector('#auth-turnstile');
  if (!container) return;
  try {
    const turnstile = await loadTurnstile();
    if (!container.isConnected) return;
    turnstileWidgetId = turnstile.render(container, {
      sitekey: TURNSTILE_SITE_KEY,
      callback: (token) => { captchaToken = token; },
      'expired-callback': () => { captchaToken = ''; },
      'error-callback': () => {
        captchaToken = '';
        const error = root.querySelector('#auth-captcha-error');
        if (error) error.textContent = 'The CAPTCHA could not be verified. Reload it and try again.';
      },
    });
    turnstileContainer = container;
  } catch (error) {
    turnstileScriptPromise = null;
    const errorEl = root.querySelector('#auth-captcha-error');
    if (errorEl) errorEl.textContent = error.message;
  }
}

function getCaptchaToken() {
  if (!captchaEnabled) return undefined;
  if (!captchaToken) throw new Error('Complete the Cloudflare Turnstile check before continuing.');
  return captchaToken;
}

function captchaMarkup() {
  return captchaEnabled
    ? '<div class="auth-captcha"><div id="auth-turnstile"></div><p id="auth-captcha-error" role="status"></p></div>'
    : '';
}

function startResendCooldown(root) {
  clearInterval(resendTimer);
  ui.resendLeft = 45;
  resendTimer = setInterval(() => {
    ui.resendLeft -= 1;
    if (ui.resendLeft <= 0) {
      clearInterval(resendTimer);
      resendTimer = null;
      ui.resendLeft = 0;
    }
    const btn = $('#auth-resend', root);
    if (btn) {
      btn.disabled = ui.resendLeft > 0;
      btn.textContent = ui.resendLeft > 0 ? `Resend code (${ui.resendLeft}s)` : 'Resend code';
    }
  }, 1000);
}

export function renderAuth() {
  const root = $('#auth-root');
  if (!root) return;
  if (!getState().authOpen) {
    removeTurnstileWidget();
    clearInterval(resendTimer);
    resendTimer = null;
    root.innerHTML = '';
    ui.otpStep = 'email';
    ui.msg = '';
    ui.info = '';
    ui.busy = false;
    ui.resendLeft = 0;
    return;
  }
  if (!ui.email) {
    const remembered = getRememberedEmails();
    if (remembered.length) ui.email = remembered[0];
  }
  draw(root);
}

function studentPreviewHtml(emailOrRoll) {
  const roll = rollFromEmail(emailOrRoll) || (emailOrRoll.match(/ACE081[A-Z]{3}\d{3}/i)?.[0]?.toUpperCase());
  const stu = roll ? byRoll(roll) : null;
  if (!stu) return '';
  return `
    <div class="auth-stu-preview">
      ${avatarImg(stu, 'auth-stu-avatar')}
      <div>
        <strong>${esc(stu.name)}</strong>
        <small>${esc(stu.roll)} · ${esc(deptName(stu.dept))}</small>
      </div>
      <span class="auth-stu-ok">Verified Roll</span>
    </div>`;
}

function draw(root) {
  removeTurnstileWidget();
  const err = ui.msg || getState().authError;
  const remembered = getRememberedEmails();

  if (!REMOTE) {
    const q = ui.localQuery.trim().toLowerCase();
    const matches = (q
      ? students.filter((s) => s.name.toLowerCase().includes(q) || s.roll.toLowerCase().includes(q) || s.dept.toLowerCase().includes(q))
      : students
    ).slice(0, 12);

    root.innerHTML = `
      <div class="backdrop auth-backdrop" data-close>
        <div class="auth-card auth-card-wide" role="dialog" aria-modal="true" aria-labelledby="auth-title">
          <button class="close" data-close aria-label="Close">✕</button>
          <h3 id="auth-title">Choose Local Student Profile</h3>
          <p class="auth-sub">Supabase isn't configured in this environment, so you can pick a classmate profile to test local photos, notes, and datasheet editing.</p>
          <input id="auth-local-q" type="search" placeholder="Search by name, roll (ACE081BEI004), or dept..." value="${esc(ui.localQuery)}" />
          <div class="auth-local-list">
            ${matches.map((s) => `
              <button type="button" class="auth-local-item" data-pick-local="${esc(s.roll)}">
                ${avatarImg(s, 'auth-stu-avatar')}
                <span><b>${esc(s.name)}</b><small>${esc(s.roll)} · ${esc(s.dept)}</small></span>
                <em>Use profile →</em>
              </button>`).join('')}
          </div>
          <p class="auth-note">Stored in this browser's IndexedDB &amp; localStorage. Add Supabase keys in <code>.env.local</code> for batch-wide cloud sync.</p>
        </div>
      </div>`;

    const close = () => setState({ authOpen: false, authError: '' });
    root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', (e) => { if (e.target === el) close(); }));
    const inp = $('#auth-local-q', root);
    inp?.addEventListener('input', (e) => { ui.localQuery = e.target.value; draw(root); });
    root.querySelectorAll('[data-pick-local]').forEach((btn) =>
      btn.addEventListener('click', () => signInLocalStudent(btn.dataset.pickLocal))
    );
    inp?.focus();
    inp?.setSelectionRange(ui.localQuery.length, ui.localQuery.length);
    return;
  }

  const rememberedHtml = remembered.length
    ? `<div class="auth-remembered">
        <span>Recent:</span>
        ${remembered.map((em) => `
          <span class="auth-chip">
            <button type="button" data-use-email="${esc(em)}">${esc(em.split('@')[0])}</button>
            <button type="button" class="auth-chip-x" data-forget-email="${esc(em)}" aria-label="Forget ${esc(em)}">×</button>
          </span>`).join('')}
      </div>`
    : '';

  const lookupDatalist = `<datalist id="auth-student-lookup">${students.map((s) => `<option value="${esc(suggestEmailForStudent(s))}">${esc(s.name)} · ${esc(s.roll)}</option>`).join('')}</datalist>`;

  const passwordBody = ui.passMode === 'forgot'
    ? `<form id="auth-forgot" novalidate>
        <label for="auth-email-in">College email</label>
        <input id="auth-email-in" type="email" list="auth-student-lookup" inputmode="email" autocomplete="email" placeholder="name.ace081bei004@acem.edu.np" value="${esc(ui.email)}" required />
        <div id="auth-preview-slot">${studentPreviewHtml(ui.email)}</div>
        ${captchaMarkup()}
        <button class="btn primary" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Sending link…' : 'Send password reset link'}</button>
        <button type="button" class="auth-link" data-pass-mode="signin">Back to Password Sign In</button>
      </form>`
    : `<form id="auth-password-form" novalidate>
        <label for="auth-email-in">College email</label>
        <input id="auth-email-in" type="email" list="auth-student-lookup" inputmode="email" autocomplete="email" placeholder="name.ace081bei004@acem.edu.np" value="${esc(ui.email)}" required />
        <div id="auth-preview-slot">${studentPreviewHtml(ui.email)}</div>
        <label for="auth-pass-in">${ui.passMode === 'signup' ? 'Create password (min 6 chars)' : 'Password'}</label>
        <div class="auth-pass-wrap">
          <input id="auth-pass-in" type="password" autocomplete="${ui.passMode === 'signup' ? 'new-password' : 'current-password'}" placeholder="••••••••" minlength="6" required />
          <button type="button" class="auth-eye" data-toggle-pass aria-label="Show password">Show</button>
        </div>
        ${captchaMarkup()}
        <button class="btn primary" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Please wait…' : (ui.passMode === 'signup' ? 'Create ACEM Account' : 'Sign in with Password')}</button>
        <div class="auth-sublinks">
          <button type="button" class="auth-link" data-pass-mode="${ui.passMode === 'signup' ? 'signin' : 'signup'}">${ui.passMode === 'signup' ? 'Already have a password? Sign in' : 'First time? Create password'}</button>
          ${ui.passMode === 'signin' ? `<button type="button" class="auth-link" data-pass-mode="forgot">Forgot password?</button>` : ''}
        </div>
      </form>`;

  const otpBody = ui.otpStep === 'email'
    ? `<form id="auth-email" novalidate>
        <label for="auth-email-in">College email</label>
        <input id="auth-email-in" type="email" list="auth-student-lookup" inputmode="email" autocomplete="email" placeholder="name.ace081bei004@acem.edu.np" value="${esc(ui.email)}" required />
        <div id="auth-preview-slot">${studentPreviewHtml(ui.email)}</div>
        ${captchaMarkup()}
        <button class="btn primary" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Sending code…' : 'Email me a login code'}</button>
      </form>`
    : `<form id="auth-code" novalidate>
        <p class="auth-sent">We sent a one-time code &amp; magic link to <b>${esc(ui.email)}</b>. Check spam if you don't see it within a minute.</p>
        <label for="auth-code-in">6–8 digit code</label>
        <input id="auth-code-in" inputmode="numeric" autocomplete="one-time-code" maxlength="8" placeholder="123456" required />
        ${captchaMarkup()}
        <button class="btn primary" ${ui.busy ? 'disabled' : ''}>${ui.busy ? 'Verifying…' : 'Verify & Sign in'}</button>
        <div class="auth-sublinks">
          <button type="button" id="auth-resend" class="auth-link" ${ui.resendLeft > 0 ? 'disabled' : ''}>${ui.resendLeft > 0 ? `Resend code (${ui.resendLeft}s)` : 'Resend code'}</button>
          <button type="button" class="auth-link" data-back>Change email</button>
        </div>
      </form>`;

  root.innerHTML = `
  <div class="backdrop auth-backdrop" data-close>
    <div class="auth-card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
      <button class="close" data-close aria-label="Close">✕</button>
      <h3 id="auth-title">ACEM Batch 2081 Sign In</h3>
      <p class="auth-sub">Unlock your verified student identity across the hub:</p>
      <div class="auth-perks" aria-label="Features unlocked by signing in">
        <span>Edit Datasheet</span>
        <span>Upload Vault Photos</span>
        <span>Private &amp; Batch Notes</span>
        <span>Pin to The Wall</span>
      </div>

      ${GOOGLE_LOGIN ? `<button type="button" class="btn auth-google" data-google>Continue with Google (@acem.edu.np)</button><div class="auth-or"><span>or sign in with college email</span></div>` : ''}

      <div class="auth-tabs" role="tablist" aria-label="Sign-in method">
        <button type="button" role="tab" aria-selected="${ui.method === 'password'}" class="auth-tab ${ui.method === 'password' ? 'active' : ''}" data-method="password">Password</button>
        <button type="button" role="tab" aria-selected="${ui.method === 'otp'}" class="auth-tab ${ui.method === 'otp' ? 'active' : ''}" data-method="otp">Email Code (OTP)</button>
      </div>

      ${rememberedHtml}
      ${lookupDatalist}
      ${ui.method === 'password' ? passwordBody : otpBody}

      ${ui.info ? `<p class="auth-info" role="status">${esc(ui.info)}</p>` : ''}
      <p class="auth-err" role="alert" aria-live="polite">${esc(err)}</p>
      <p class="auth-note">Format: <code>name.ace081bei004@acem.edu.np</code>. Start typing your name or roll above for email suggestions. Only verified ACEM Batch 2081 students can sign in.</p>
    </div>
  </div>`;
  if (captchaEnabled) mountTurnstile(root);

  const close = () => setState({ authOpen: false, authError: '' });
  root.querySelectorAll('[data-close]').forEach((el) => el.addEventListener('click', (e) => { if (e.target === el) close(); }));

  root.querySelector('[data-google]')?.addEventListener('click', async () => {
    ui.msg = ''; ui.info = '';
    try { await signInWithGoogle(getState().view); } catch (e) { ui.msg = e.message; draw(root); }
  });

  root.querySelectorAll('[data-method]').forEach((btn) =>
    btn.addEventListener('click', () => {
      ui.method = btn.dataset.method;
      ui.msg = ''; ui.info = '';
      draw(root);
    })
  );

  root.querySelectorAll('[data-pass-mode]').forEach((btn) =>
    btn.addEventListener('click', () => {
      ui.passMode = btn.dataset.passMode;
      ui.msg = ''; ui.info = '';
      draw(root);
    })
  );

  root.querySelectorAll('[data-use-email]').forEach((btn) =>
    btn.addEventListener('click', () => {
      ui.email = btn.dataset.useEmail;
      ui.msg = ''; ui.info = '';
      draw(root);
    })
  );

  root.querySelectorAll('[data-forget-email]').forEach((btn) =>
    btn.addEventListener('click', () => {
      forgetRememberedEmail(btn.dataset.forgetEmail);
      if (ui.email === btn.dataset.forgetEmail) ui.email = '';
      draw(root);
    })
  );

  const emailInput = $('#auth-email-in', root);
  emailInput?.addEventListener('input', (e) => {
    ui.email = e.target.value;
    const slot = $('#auth-preview-slot', root);
    if (slot) slot.innerHTML = studentPreviewHtml(ui.email);
  });

  root.querySelector('[data-toggle-pass]')?.addEventListener('click', (e) => {
    const p = $('#auth-pass-in', root);
    if (!p) return;
    const show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    e.currentTarget.textContent = show ? 'Hide' : 'Show';
  });

  root.querySelector('[data-back]')?.addEventListener('click', () => {
    clearInterval(resendTimer);
    ui.otpStep = 'email';
    ui.msg = ''; ui.info = '';
    draw(root);
  });

  $('#auth-resend', root)?.addEventListener('click', async () => {
    if (ui.resendLeft > 0 || ui.busy) return;
    let token;
    try { token = getCaptchaToken(); } catch (captchaError) { ui.msg = captchaError.message; return draw(root); }
    ui.busy = true; ui.msg = '';
    try {
      await sendCode(ui.email, token);
      ui.info = 'New code sent!';
      startResendCooldown(root);
    } catch (err2) {
      ui.msg = err2.message;
    } finally {
      resetTurnstileWidget();
      ui.busy = false;
      if (getState().authOpen) draw(root);
    }
  });

  root.querySelector('#auth-password-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#auth-email-in', root).value.trim();
    const pass = $('#auth-pass-in', root).value;
    ui.email = email; ui.msg = ''; ui.info = '';
    if (!rollFromEmail(email)) {
      ui.msg = 'Use your ACEM college email, e.g. name.ace081bei004@acem.edu.np';
      setState({ authError: '' });
      return draw(root);
    }
    let token;
    try { token = getCaptchaToken(); } catch (captchaError) { ui.msg = captchaError.message; return draw(root); }
    ui.busy = true;
    const submit = root.querySelector('#auth-password-form .primary');
    if (submit) { submit.disabled = true; submit.textContent = 'Please wait…'; }
    try {
      if (ui.passMode === 'signup') {
        const res = await signUpWithPassword(email, pass, token);
        if (res.needsConfirmation) {
          ui.info = 'Account created! Check your ACEM email to confirm, then sign in.';
          ui.passMode = 'signin';
        }
      } else {
        await signInWithPassword(email, pass, token);
      }
    } catch (err2) {
      ui.msg = err2.message;
    } finally {
      resetTurnstileWidget();
      ui.busy = false;
      if (getState().authOpen) draw(root);
    }
  });

  root.querySelector('#auth-forgot')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#auth-email-in', root).value.trim();
    ui.email = email; ui.msg = ''; ui.info = '';
    if (!rollFromEmail(email)) {
      ui.msg = 'Use your ACEM college email, e.g. name.ace081bei004@acem.edu.np';
      return draw(root);
    }
    let token;
    try { token = getCaptchaToken(); } catch (captchaError) { ui.msg = captchaError.message; return draw(root); }
    ui.busy = true;
    const submit = root.querySelector('#auth-forgot .primary');
    if (submit) { submit.disabled = true; submit.textContent = 'Sending link…'; }
    try {
      await sendPasswordReset(email, token);
      ui.info = 'Password reset link sent! Open it from your ACEM inbox to set a new password.';
    } catch (err2) {
      ui.msg = err2.message;
    } finally {
      resetTurnstileWidget();
      ui.busy = false;
      if (getState().authOpen) draw(root);
    }
  });

  root.querySelector('#auth-email')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = $('#auth-email-in', root).value.trim();
    ui.email = email; ui.msg = ''; ui.info = '';
    if (!rollFromEmail(email)) {
      ui.msg = 'Use your ACEM college email, e.g. name.ace081bei004@acem.edu.np';
      setState({ authError: '' });
      return draw(root);
    }
    let token;
    try { token = getCaptchaToken(); } catch (captchaError) { ui.msg = captchaError.message; return draw(root); }
    ui.busy = true;
    const submit = root.querySelector('#auth-email .primary');
    if (submit) { submit.disabled = true; submit.textContent = 'Sending code…'; }
    try {
      await sendCode(email, token);
      ui.otpStep = 'code';
      startResendCooldown(root);
    } catch (err2) {
      ui.msg = err2.message;
    } finally {
      resetTurnstileWidget();
      ui.busy = false;
      if (getState().authOpen) draw(root);
    }
    $(ui.otpStep === 'code' ? '#auth-code-in' : '#auth-email-in', root)?.focus();
  });

  root.querySelector('#auth-code')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const code = $('#auth-code-in', root).value.replace(/\s/g, '');
    if (!/^\d{6,8}$/.test(code)) {
      ui.msg = 'Enter the 6–8 digit code from the email.';
      return draw(root);
    }
    let token;
    try { token = getCaptchaToken(); } catch (captchaError) { ui.msg = captchaError.message; return draw(root); }
    ui.busy = true; ui.msg = '';
    const submit = root.querySelector('#auth-code .primary');
    if (submit) { submit.disabled = true; submit.textContent = 'Verifying…'; }
    try {
      await verifyCode(ui.email, code, token);
    } catch (err2) {
      ui.msg = err2.message;
    } finally {
      resetTurnstileWidget();
      ui.busy = false;
      if (getState().authOpen) {
        draw(root);
        $('#auth-code-in', root)?.focus();
      }
    }
  });

  (ui.method === 'otp' && ui.otpStep === 'code' ? $('#auth-code-in', root) : $('#auth-email-in', root))?.focus();
}

export function initAuthModalKeys() {
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && getState().authOpen) setState({ authOpen: false, authError: '' });
  });
}
