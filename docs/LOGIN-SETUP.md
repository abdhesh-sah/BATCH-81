# Turning on login & cloud storage (Supabase) — about 20 minutes

Without these steps the site still works in **local mode** (photos, notes, profile edits, and Wall posts are stored locally in IndexedDB / localStorage in the visitor's browser).
With them, the hub becomes a **shared, verified ACEM Batch 2081 platform** where sign-in unlocks:
- **Edit your own Datasheet** (quote, specialization, project, lab partner, favorite tool, LinkedIn, bench, custom avatar)
- **Batch Media Vault uploads** (compressed WebP/JPEG uploads to Supabase Storage, with Public or Batch-Members-Only visibility)
- **Private & Batch Notes storage** (RLS-protected private personal notes about classmates in `public.notes`, plus Markdown export from Account & Security)
- **The Wall & Yearbook Memoirs** (Sticky notes, Polaroid photo posts, Batch-only posts, and synced likes/bookmarks)

## 1. Create the project
1. Go to <https://supabase.com> → sign up → **New project** (free plan is enough). Pick a region near Nepal (e.g. Singapore / Mumbai).
2. **Project Settings → API**: copy the **Project URL** and the **publishable** key (or legacy **anon public** key).

## 2. Create the database, storage bucket & security rules
1. **SQL Editor → New query**, paste the whole of `supabase/schema.sql`, click **Run**. (Safe to re-run when upgrading!)
   This creates:
   - Tables: `admins`, `student_profiles`, `wall_posts`, `photos`, `notes`, `reactions`
   - Storage bucket: `batch-photos` (public read, authenticated ACEM students upload/delete inside their own `<ROLL>/...` folder)
   - Trigger: `only_acem_signups` restricting accounts to `name.ace081(bct|bei|bce|bel)000@acem.edu.np`
   > **Note on Storage Policies:** If SQL Editor logs a notice `Skipped storage.objects policies`, open **Storage → Policies** in Supabase Dashboard for the `batch-photos` bucket and add policies allowing `SELECT` for `public` and `INSERT`/`DELETE` for `authenticated` users.
2. Make yourself admin (can moderate any public/batch post, photo, or note): run
   ```sql
   insert into public.admins (roll) values ('ACE081BEI004') on conflict do nothing;
   ```

## 3. Configure sign-in options
The sign-in modal supports **three** ways to sign in:
1. **Email + Password** (instant sign-in/sign-up, plus Forgot Password reset)
2. **One-Time Code (OTP) / Magic Link** (passwordless email code)
3. **Continue with Google** (optional OAuth, when `VITE_GOOGLE_LOGIN=true`)

### Email setup (SMTP + Templates) ⚠️ do not skip
Supabase's built-in email sender is for testing only and is heavily rate-limited:
1. **Authentication → Emails → SMTP Settings → Enable custom SMTP** (e.g. Brevo, Resend, or Gmail App Password).
2. **Authentication → Emails → Templates**: ensure **Confirm signup** and **Magic Link** include `{{ .Token }}` so 6–8 digit OTP codes work alongside magic links:
   ```html
   <h2>Your Batch 2081 Memory Hub code</h2>
   <p>Enter this code on the website:</p>
   <p style="font-size:28px;letter-spacing:6px"><b>{{ .Token }}</b></p>
   <p>Or click to sign in: <a href="{{ .ConfirmationURL }}">Open Memory Hub</a></p>
   ```
3. **Authentication → Providers → Email**: ensure **Enable Email provider** and **Confirm email** are enabled (so unverified emails cannot spoof someone else's roll number).

## 4. Tell Supabase your website address
**Authentication → URL Configuration**
- *Site URL*: your live address (e.g. `https://classof2081.vercel.app`)
- *Redirect URLs*: add the live address and `http://localhost:5173`

## 5. Give the website the keys
Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`, then `npm run dev`.
On Vercel/Netlify: add those environment variables in Project Settings and redeploy.

## 6. Optional: "Continue with Google"
If ACEM email is hosted on Google Workspace, enable **Authentication → Providers → Google** in Supabase and set `VITE_GOOGLE_LOGIN=true` in `.env.local`. Non-ACEM Google accounts are rejected automatically both in the database trigger and on the client.

## Security model
- Sign-up is blocked at the database trigger unless the email matches `…ace081<bct|bei|bce|bel>###@acem.edu.np`.
- `my_roll()` extracts the roll number from the verified JWT email — the browser can never spoof another student's roll number.
- `private` notes and `bookmark` reactions are readable ONLY by `auth.uid()`.
- `batch` visibility photos, notes, and wall posts are readable ONLY by signed-in Batch 2081 students.
- `public` items are readable by anyone; writing, editing, and uploading require signing in.
