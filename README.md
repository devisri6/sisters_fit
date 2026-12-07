# SistersFit

A phone-first fitness challenge app built from the *SistersFit* spreadsheet. Sign in with an email magic link, join your group with an invite code, and track meals, water, exercise, daily habits, weekly check-ins and progress together.

**Stack:** React 18 + TypeScript + Vite + Tailwind, installable as a PWA (Add to Home Screen). Supabase handles login and the database; Vercel hosts it.

## What's in the app

| Tab | Sheet it replaces | What it does |
|---|---|---|
| **Today** | Dashboard | Calorie ring, water/protein bars, burn, added sugar, points, quick-add buttons and every member's day side by side. |
| **Log** | Daily Log | Meals by Breakfast/Lunch/Dinner/Snack/Other with calories, macros, sugar; water; exercise. Recent foods for one-tap re-logging. View anyone's log. |
| **Habits** | Challenge Rules | Daily checklist (2+1+2+2+1 pts) with hints from your log, weekly check-in (+3), this-week and whole-challenge leaderboards. |
| **Progress** | Weekly Progress | Weekly weight + 8 measurements, previous values auto-filled, changes calculated, weight chart, history. |
| **Me** | Profiles & Goals, Weekly Profile Updates, Setup | Profile and goals, auto BMR/TDEE/calorie/protein targets, weekly snapshots, challenge name/dates, invite code. |

Formulas match the sheet: Mifflin–St Jeor BMR, TDEE = BMR × activity, deficit capped at 500 kcal/day and surplus at 300, protein = 1.6 g/kg, current weight = latest check-in (otherwise starting weight).

---

## 1. Set up Supabase (about 10 minutes)

1. Create a free account at [supabase.com](https://supabase.com) → **New project**. Pick a region near you (e.g. Mumbai) and save the database password somewhere.
2. Open **SQL Editor** → **New query**, paste all of [`supabase/schema.sql`](supabase/schema.sql), and click **Run**. It should say "Success. No rows returned".
3. **Authentication → Emails (Templates)**. In both **Magic Link** and **Confirm signup**, replace the body with something like the template below so the email includes a code as well as the link:

   ```html
   <h2>Sign in to SistersFit</h2>
   <p>Your code is: <strong style="font-size:24px;letter-spacing:4px">{{ .Token }}</strong></p>
   <p>Or <a href="{{ .ConfirmationURL }}">tap here to sign in</a>.</p>
   ```

   > **Why the code matters:** on iPhone, a link tapped in the Mail app opens in Safari, not the home-screen app. Typing the code signs you in *inside* the installed app.

4. **Project Settings → API**: copy the **Project URL** and the **anon public** key.

## 2. Run it on your computer (optional)

```bash
cp .env.example .env.local      # then paste the URL and anon key into it
npm install
npm run dev
```

Open the printed URL. To try it on your phone over Wi-Fi, run `npm run dev -- --host` and open the "Network" address.

## 3. Deploy to Vercel

**Option A: GitHub (recommended, auto-deploys on every push)**

1. Push this folder to a new GitHub repository.
2. On [vercel.com](https://vercel.com) → **Add New… → Project** → import the repo. Vercel detects Vite automatically.
3. Under **Environment Variables** add `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`, then **Deploy**.

**Option B: Vercel CLI**

```bash
npm i -g vercel
vercel                      # first deploy, follow the prompts
vercel env add VITE_SUPABASE_URL
vercel env add VITE_SUPABASE_ANON_KEY
vercel --prod
```

**Then tell Supabase about your URL:** in Supabase, go to **Authentication → URL Configuration**, set **Site URL** to your Vercel URL (e.g. `https://sistersfit.vercel.app`) and add it under **Redirect URLs** as well. Without this, magic links point to localhost.

## 3b. Android app (APK)

The `android/` folder is a Capacitor project that packages the same app as a real Android app. The Supabase keys from `.env.local` are built into it.

```bash
npm run android:apk        # builds the web app, syncs it, and compiles the APK
```

The APK is written to `android/app/build/outputs/apk/debug/app-debug.apk`. To install it, send the file to each phone (WhatsApp, Google Drive or a USB cable), tap it, and allow "Install unknown apps" when asked. If Play Protect warns about an unknown developer, tap **More details → Install anyway**.

**Updating:** rebuild on the same PC and install the new APK over the old one. Data lives in Supabase, so nothing is lost. The APK is signed with this PC's debug key, so build updates on this PC; an APK built elsewhere won't install over it.

In the app, sign-in uses the 6-digit **code** from the email. A tapped link would open the browser instead of the app.

## 3c. AI nutrition lookup (optional, free)

On the meal form, **Get nutrients** turns typed food ("2 roti + 1 katori rajma") into calories, protein, carbs, fat and sugar. A free Groq model splits the text into items; the numbers come from the `foods` table in Supabase, or from the AI's estimate (marked *estimated*) when a dish isn't in the table. Each person gets 30 lookups a day. If Groq is down, the app says so and the values are entered by hand.

1. In Supabase **SQL Editor**, run all of [`supabase/ai_nutrition.sql`](supabase/ai_nutrition.sql). It creates the food table with a starter list of common Indian foods. Edit values or add your own dishes in **Table Editor → foods** (nutrition is per 100 g as eaten; `piece_g` is the weight of one piece for countable foods).
2. Create a free account at [console.groq.com](https://console.groq.com) → **API Keys** → create a key.
3. Deploy the function (needs Node; `npx` downloads the Supabase CLI):

   ```bash
   npx supabase login
   # YOUR_PROJECT_REF is the part before .supabase.co in your Supabase URL
   npx supabase secrets set --project-ref YOUR_PROJECT_REF GROQ_API_KEY=your-groq-key
   npx supabase functions deploy nutrition --project-ref YOUR_PROJECT_REF
   ```

   Optional secrets: `GROQ_MODEL` (default `openai/gpt-oss-120b`) and `DAILY_LIMIT` (default `30`).
4. Rebuild the APK (`npm run android:apk`) and redeploy the website if you use it.

## 4. Get everyone in

1. One person signs in, enters their name and taps **Start new**. This creates the challenge with its dates.
2. On the **Me** tab, tap **Share** next to the invite code and send it to your sisters.
3. Each sister opens the link, signs in with their own email, and enters the code.
4. Install it: **iPhone** Safari → Share → *Add to Home Screen*. **Android** Chrome → ⋮ → *Install app*.

## Notes

- **Privacy:** row-level security means only members of your group can see your data. Anyone can sign up, but they only see their own data until they join with your code.
- **Email limits:** Supabase's built-in email sender is rate-limited to a few emails per hour, which is fine for three people since sessions last a long time. If you hit the limit, add a free SMTP provider (e.g. Resend or Brevo) under **Authentication → SMTP Settings**.
- Calorie targets are estimates. If a target seems unusually low, or you're pregnant, have a medical condition or a history of disordered eating, get qualified advice.
