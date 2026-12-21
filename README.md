# Гамшгийн эрсдэлийн ерөнхий үнэлгээ

«Гамшгийн эрсдэлийн ерөнхий судалгаа» Excel файлыг (Хавсралт А, Б, В, Г + «Эрсдэл» хуудас) вэб программ болгосон. Нийтлэгдсэн үнэлгээг HTTPS эсвэл доорх локал серверээр нээнэ.

## Боломж
- 9 аюул × 4 үнэлгээ (аюул, өртөнгө, эмзэг байдал, чадавх) — зэрэглэл 1–3-ыг сонгоно, шалгуурыг «Шалгуур» товчоор харна
- Оноо, индекс, аюул тус бүрийн эрсдэл болон эрэмбийг шууд тооцно
- «Ерөнхий тойм» дээр нийтлэгдсэн үнэлгээний дундаж индекс, түвшний хуваарь, аюулын эрэмбэ, жигнэсэн бүрэлдэхүүн болон дэлгэрэнгүй дүн гарна. Аймаг, нийслэл, сум, дүүргээр шүүж дундаж эсвэл хамгийн сүүлийн үнэлгээг үзнэ. Нийтлэгдсэн үнэлгээний дэлгэрэнгүйг JSON, тооцсон дүнг CSV файлаар татаж болно.
- «Арга зүй» хэсгээс жишээ үнэлгээг үзэж болно.
- Түвшний босго Excel-д байхгүй тул онолын хүрээг (-0.99 … 84.15) гурав хувааж анхдагч болгосон. «Нооргийн дүн» дээр тухайн судалгааны босгыг өөрчилж болно.
- Өгөгдөл браузерт автоматаар хадгалагдана; JSON хадгалах/нээх, CSV татах, хэвлэх
- «Үнэлгээ хийлгэх» хэсэгт аймаг, нийслэлээ сонгоод харьяалах сум, дүүргээ сонгоно. Аюул тус бүрээр шалгуурын хамт бөглөх болон хүснэгтээр бөглөх горим бий. «Үр дүнг хянах» хэсгээс дутуу үзүүлэлт рүү шууд очих, тооцоолсон дүнг шалгах, баталгаажуулж илгээх боломжтой.
- «Үнэлгээ хийлгэх» хэсгээс эрхтэй хэрэглэгч үнэлгээ илгээнэ. Илгээсэн үнэлгээ шууд нээгдэж, зочин бүр нийтлэгдсэн үнэлгээг харах, JSON-аар татах боломжтой.
- Гар утсанд ажиллана, харанхуй горимтой

## Тооцоо
- Нэг аюулын оноо = Σ (үзүүлэлтийн жин × зэрэглэл)
- Индекс = 9 аюулын оноонуудын дундаж
- Эрсдэл = (Аюул + Өртөнгө + Эмзэг байдал) × 0.33 − Чадавх × 0.33

Бөглөөгүй нүд 0 гэж тооцогдоно (Excel-тэй адил).

## Excel-тэй тулгалт
`tests/` хавтас дахь скриптээр Excel файлд санамсаргүй зэрэглэл бөглөж, LibreOffice-оор дахин тооцоолоод JS-ийн үр дүнтэй харьцуулсан: 3 удаагийн туршилтад бүх утга (аюул бүрийн 5 үзүүлэлт + индексүүд) таарсан.

## Анхаарах зүйл
- Excel-ийн «Эмзэг байдлын үнэлгээ» хуудасны «Нийт» нүдэнд жин 33 гэж бичигдсэн ч 15 үзүүлэлтийн жингийн нийлбэр 30 байна. Тооцоо бодит жингээр явдаг тул үр дүнд нөлөөлөхгүй.
- Excel-д нэр өгөөгүй 2 нэмэлт багана (3, 4) байсан. Индексийн томьёо тэдгээрийг оруулдаггүй тул программд оруулаагүй.
- «Хүн амын нягтрал»-ын «Бага» түвшний хязгаарыг Excel-д тодорхой бичээгүй тул «1-ээс бага» гэж авсан.

## GitHub Pages

1. Run `node tests/unit.mjs` from the repository root and review the local site using `node scripts/serve.mjs`.
2. In the `ersdel/risk-survey` repository, open **Settings → Pages** and choose **GitHub Actions** under **Build and deployment → Source**. Use the existing [Pages workflow](.github/workflows/pages.yml). [GitHub Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)
3. Commit and push the reviewed branch, then merge its pull request into `main` when ready to deploy. A push to `main` runs **Deploy to GitHub Pages** automatically. To redeploy the current `main` revision, choose **Actions → Deploy to GitHub Pages → Run workflow**, select `main` and start the run.
4. Confirm that **test** and **deploy** succeeded, then open <https://ersdel.github.io/risk-survey/> in a signed-out window. Verify the dashboard, geographic filters and public downloads. Run publication tests against a local Supabase project.

The workflow stages the exact runtime files listed in [scripts/site-files.mjs](scripts/site-files.mjs). Its Pages artifact contains the static site and retirement service worker. Supabase migrations, test fixtures and local files stay outside the artifact. The frontend configuration uses the public Supabase URL and publishable key.

## Хөгжүүлэлт
```
node tests/unit.mjs      # хурдан шалгалт
```
Өгөгдөл ба томьёо: `src/risk-core.js`; интерфейс: `src/app.js`, `src/style.css`.

## AI туслах / Python assistant

The **AI туслах** tab answers questions in Mongolian using published assessments. Each submitted assessment stores its original 1–3 ratings in `public.assessments.inputs` (JSONB), keyed by assessment component, indicator and hazard. Drafts in browser storage are unavailable to the assistant. The backend reads the public Supabase view and public methodology codes using the same publishable credentials as the site. No database migration is required.

The Python server uses OpenAI Responses API function calling to look up geographical codes and retrieve the matching assessments. It calculates rating distributions, answered and missing counts and the mean of recorded answers. The official risk and component indices reuse `src/risk-core.js` via Node.js, including the workbook's treatment of blank answers as zero. For capacity, a rating of 1 is poor, 2 medium and 3 good. Blank ratings remain missing in the indicator analysis. Only the implemented `excel-v1` methodology is scored. The answer includes the applicable survey scope and links to recent source assessments when available.

### Create an OpenAI API key and fund the project

1. Sign in to the [OpenAI API Platform](https://platform.openai.com/). In the project selector, create a project such as `METS Risk Survey`, or select an existing project you have permission to use. The first API key may require phone verification.
2. Open the [API keys page](https://platform.openai.com/api-keys) with that project selected. Create a new secret key, give it a name such as `risk-survey-backend`, and copy it into the repository's ignored `.env` file as `OPENAI_API_KEY`. If using restricted permissions, grant access to create Responses API requests (`POST /v1/responses`). See [project management](https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform).
3. Open the [API billing overview](https://platform.openai.com/account/billing) for the same organization. Add payment details and choose the initial prepaid balance. The current minimum purchase is $5. Review the automatic reload setting before confirming. Credits are consumed by API usage across the organization. See [prepaid billing](https://help.openai.com/en/articles/8264644-setting-up-and-managing-prepaid-api-billing).
4. In the project settings, open **Limits**, allow the chosen model under **Model usage**, and set a monthly spending limit suited to your budget. Enable hard-limit enforcement if you want requests to stop when the tracked limit is reached. Alerts alone are just notifications, and enforcement can take time. Track actual charges in the [usage dashboard](https://platform.openai.com/usage).

The backend requests the OpenAI model specified in `.env` through the Responses API. It defaults to `gpt-6.1-terra`. For a lower-cost option, use `gpt-6-luna`. Both support function calling. Check your account's model access and assess answer quality using representative Mongolian questions before switching the public site to another model. Current price information is available on the [model pricing page](https://developers.openai.com/api/docs/pricing).

```env
OPENAI_API_KEY=your_secret_key_here
OPENAI_MODEL=gpt-6.1-terra
```

Keep the actual secret key in `.env` or the backend host's environment settings. Restart the Python process whenever you update the key or the configured model.

### Run locally

Use Python 3.11 or later and Node.js. From the repository root, copy `.env.example` to `.env` and set `OPENAI_API_KEY` to your key. The OpenAI model can be configured with `OPENAI_MODEL`. By default the server uses the Supabase project from `src/supabase-config.js`; set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env` to use another project. Environment variables take precedence over `.env`.

Run these in two terminals from the repository root:

```sh
python -m assistant_backend.server
```

```sh
node scripts/serve.mjs
```

Open <http://127.0.0.1:8000/> and select **AI туслах**. The local backend listens at `http://127.0.0.1:8001`. Example question:

> Сүхбаатар аймгийн Сүхбаатар сумын чадавхын үнэлгээ ямар үзүүлэлтүүдээрээ илүү дутмаг байна?

The chat supports follow-up questions. If a place has multiple catalogue matches or lacks published assessments, the assistant can clarify the location or report the missing data. It can distinguish Сүхбаатар сум in Сүхбаатар аймаг (code `42222`) from the namesakes in Сэлэнгэ and Улаанбаатар.

Other supported questions include:

- «2026 онд ямар аймгуудын эрсдэлийн индекс өндөр байна вэ?» — ranked comparisons across reporting areas, across survey years, or for individual hazards and indicators.
- «Сэлэнгэ аймгийн сумдаас аль нь үнэлгээ илгээгээгүй байна вэ?» — catalogue coverage and counts of published assessments, including missing locations.
- «Газар хөдлөлтийн эмзэг байдлын үнэлгээний шалгуур юу вэ?» — methodology, indicators, weights and rating criteria.
- «2025 оны нийтлэгдсэн үнэлгээнүүдийг үзүүлнэ үү.» — publication lists with source links, location and survey year.
- «Үнэлгээ хэрхэн бөглөх вэ?», «Нээлттэй өгөгдөл татах боломжтой юу?» — guidance for the site's existing navigation, data downloads, accounts and survey workflow.

The model decides which read-only tool to use. The assistant reads site guidance from `assistant_backend/site_help.py`, the live public records from Supabase, and the site's methodology and calculations from `src/risk-core.js`. It sends the selected public data or calculated statistics to OpenAI for the Mongolian explanation. The tool results include data completeness, separately identified unsupported methodologies, and source links. Coverage counts catalogue units with at least one publication. Year comparisons identify whether the sets of known reporting areas are equal, and should be interpreted in light of incomplete coverage. Private drafts and account information are outside the available public dataset.

### Deploy the Python backend

GitHub Pages hosts the static website. Deploy the Python backend separately as an HTTPS web service. Supabase continues to store the survey data. The backend needs both Python and Node.js because it reuses the website's `src/risk-core.js` calculation engine.

#### Render free hosting

The included [Dockerfile](Dockerfile) installs Python, Node.js and Waitress, and listens on the hosting service's `PORT` environment variable. The [Render Blueprint](render.yaml) defines one free web service, uses the `gpt-6-luna` model, and prompts for the secret OpenAI key. No additional database or paid instance is configured.

1. Commit and push the website and backend changes to `ersdel/risk-survey`, then merge them into `main` using the existing pull request workflow. Include `Dockerfile`, `.dockerignore`, `render.yaml`, `assistant_backend/`, `src/assistant.js`, `src/assistant-config.js` and the updated Pages workflow. Keep the local `.env` and `keys` files private.
2. Sign in to the [Render Dashboard](https://dashboard.render.com/) with your GitHub account. Choose **New → Blueprint** and connect the `ersdel/risk-survey` repository. Select `main` and the `render.yaml` file at the repository root. Review the listed resource and ensure the compute plan is **Free**.
3. Enter your `OPENAI_API_KEY` when prompted. Render sets `OPENAI_MODEL=gpt-6-luna` and `ASSISTANT_ALLOWED_ORIGINS=https://ersdel.github.io` from the Blueprint. The existing public Supabase configuration is included in the image. If you use a different Supabase project, set `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` on Render.
4. Deploy the Blueprint and wait until the service is live. Copy the actual `https://...onrender.com` URL shown by Render. Open that URL with `/health` appended and check for `{"ready":true}`. The health response checks server startup and the presence of a key. Testing a real question verifies the OpenAI and database connections.
5. In GitHub, open **Settings → Secrets and variables → Actions → Variables → New repository variable**. Name it `RISK_ASSISTANT_API_URL` and set its value to the Render service's HTTPS base URL (for example `https://risk-survey-assistant.onrender.com`). Use the actual address supplied by Render. The website appends `/chat` itself.
6. In GitHub, open **Actions → Deploy to GitHub Pages → Run workflow**, select `main`, and run the workflow. Wait for both the test and deploy jobs to pass. Open <https://ersdel.github.io/risk-survey/>, select **AI туслах**, and ask a question.

If you choose manual Render configuration instead of a Blueprint, create **New → Web Service**, connect the same repository and branch, choose **Docker**, select **Free**, use `./Dockerfile` at the repository root, and enter the three environment variables from step 3. Set the health check path to `/health`. The Dockerfile defines the start command and installs the dependencies.

See [Render Blueprint setup](https://render.com/docs/infrastructure-as-code), [Docker deployment](https://render.com/docs/docker), [GitHub Actions variables](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/use-variables), and [manually running a GitHub workflow](https://docs.github.com/en/actions/how-tos/manage-workflow-runs/manually-run-a-workflow).

Render's free web service sleeps after 15 minutes without traffic and can take approximately one minute to start again. The chat checks `/health` and waits for a sleeping service before sending a chat request. The free instance hours, bandwidth and build minutes are subject to Render's current [free hosting limits](https://render.com/docs/free). OpenAI separately charges the API project for model usage. Configure its enforced spend limit before opening public access.

#### Other HTTPS hosting services

The same Dockerfile can be used on any Docker-capable web host with HTTPS support. Alternatively, install Python and Node.js on the host and run the production WSGI server:

```sh
python -m pip install -r assistant_backend/requirements.txt
waitress-serve --listen=0.0.0.0:8001 --threads=4 --call assistant_backend.server:create_app
```

Use the port supplied by the host if different. Terminate HTTPS at the hosting service or reverse proxy. Set `ASSISTANT_ALLOWED_ORIGINS` to the website origin(s), including `https://ersdel.github.io` for the current GitHub Pages site. The backend accepts chat requests from public visitors. It has an in-process concurrency limit and request limits (five per minute per client address, and twenty per minute globally by default; configure the global limit using `ASSISTANT_REQUESTS_PER_MINUTE`). Behind an unconfigured reverse proxy, client addresses can be shared, making the five-per-minute limit apply to multiple visitors. The process-local limits reset on restart. For deployment behind a proxy or across multiple instances, apply appropriate rate and spending limits at the host or gateway.

For any hosting service, set the GitHub repository variable `RISK_ASSISTANT_API_URL` to the public HTTPS base URL of the Python backend as described above. The Pages workflow writes that URL into the staged public configuration. The OpenAI key belongs in the backend host's environment variables. Redeploy Pages after setting the URL, verify `/health`, and test a question in the **AI туслах** tab.

### Assistant checks

```sh
python -m unittest discover -s tests -p assistant_test.py
node tests/unit.mjs
```

These checks exercise the geographic lookup, partial ratings, official calculations, coverage, comparisons, publication listings, site help, billing-error handling, tool calls and chat API with simulated HTTP responses. Test a real OpenAI request after configuring the key and a published assessment. User chat text and the selected public survey statistics are sent to OpenAI for response generation, with Responses API storage disabled. Chat history is kept in the open browser tab and a recent portion is submitted with each follow-up.

## Supabase setup

The dashboard starts with the average of all published assessments. Each assessment has equal weight, and blank ratings count as zero, matching the workbook. A hazard with no recorded answers is shown as missing in the ranking and profiles. Aggregated rating totals can establish a lower bound on missing answers, while a single published assessment shows exact completeness. Area filters apply to the dashboard and archive. Averages use the default risk thresholds. With **Зөвхөн сүүлийн үнэлгээ** enabled, the dashboard shows the most recently submitted assessment in scope and uses its saved thresholds. The standalone example is available under **Арга зүй**.

### Aggregation audit

The overview RPC filters by aimag and soum ID, groups and sums ratings, and divides by the number of published records in scope. The chart, KPI values and results table use the same calculation. Multiple records from one area each contribute independently. The schema has publication IDs and timestamps, with no revision chain or canonical assessment ID. Treating every newer record from an area as a revision would discard potentially distinct assessments. Review any deduplication policy with the data owner before changing the mean.

The overview mean combines available study years and methodology versions. It retains the existing Excel calculation and default thresholds even if a different version is present. The new source details show the observed years, undated count and recorded methodology codes. The single-assessment view displays raw public answers when its methodology cannot be verified or calculated. The overview's latest mode selects one record across the whole chosen scope, using publication time and breaking timestamp ties by ID.

The known geographical count includes distinct soum/district codes plus identifiable aimag-only records. These are separate reporting units, so the overview count is not a coverage percentage. Unknown locations are not assigned to a geography. Question completeness is separate from geographical coverage. Blank answers count as zero in the approved formula. A hazard with no reported answer remains missing in the public view and CSV. A computed zero remains numeric.

### Public exports

- **Бүх үнэлгээг JSON файлаар татах** downloads the public dataset across all geographical areas, with original ratings, saved thresholds and public metadata. The file uses an `assessments` list. The JSON download on an individual assessment remains suitable for reopening as a draft.
- **Шүүсэн дүнг CSV файлаар татах** exports each published assessment matching the overview's aimag and soum filters. Choose a hazard to export just that hazard's results. This export includes all matching publications, independently of the overview's latest-only display. Unsupported methodologies retain their public metadata and leave derived scores blank.
- **Дүнг CSV файлаар татах** on a report exports that report's calculated scope and full-precision values. **Тайлан хэвлэх** prints the scope, source details and scores as a compact report. CSVs use UTF-8 with a BOM and protect legacy text fields from spreadsheet formula interpretation.

Downloads use only public assessment fields. Metadata and scores are paginated over live public reads, so the multi-record export is not an atomic database snapshot. Refresh or retry if records change during retrieval.

### Geographical comparisons

The geographical view uses the reporting catalogue `soums.id`, `soums.aimag` and `soums.name`. Legacy aimag-only records follow the same exact, case-insensitive parent-name match as the existing public view. Unmatched free text is excluded from geographical comparisons. Coverage divides the distinct reported catalogue codes by the eligible catalogue codes within the geographical filter, when the full catalogue can be verified. Coverage uses the selected survey year regardless of the latest-only display mode.

The comparison and historical views score the `excel-v1` methodology implemented by the calculation engine. The trend groups records by their recorded survey year and uses years with identical reporting areas under the selected aggregation mode. Publication timestamps determine the latest record and appear alongside the survey year. If more than one geographical series qualifies, the trend shows the one with the most comparable years, using the most recent series to break ties.

A future map needs two verified static WGS84 GeoJSON or TopoJSON boundary layers. The aimag layer must contain the 21 aimags and Ulaanbaatar, with each source feature mapped to the catalogue’s exact parent name in `soums.aimag`. The soum and district layer needs one feature per mapped administrative unit, with its source identifier mapped to the five-digit `soums.id` as text and validated against the parent aimag or Ulaanbaatar. Record the boundary source, publication date, licence and any unmapped units. The repository currently contains the reporting catalogue and does not contain those polygons or identifier crosswalks.

The survey requires an approved email and password account to open the editor. Drafts are saved in the browser under each user's account ID. The published snapshot contains the survey area, year, ratings and optional custom thresholds. Use **JSON нээх** in the survey editor to reopen a downloaded assessment as a draft.

### Set up the password login (existing hosted project)

1. Open your project at [Supabase Dashboard](https://supabase.com/dashboard). Take a database backup or export any data from tables you still need. In **SQL Editor**, check the current schema with the query below. The old project should have all the tables listed and the `published_assessments` view. If a table or view is missing, apply the corresponding earlier migration before continuing. For a completely new project, run all SQL files in [`supabase/migrations/`](supabase/migrations/) in filename order. If the password-account migration is already installed, skip the old schema check and step 2, and apply the access migration in step 3.

   ```sql
   select to_regclass('public.assessments'), to_regclass('public.soums'),
     to_regclass('public.profiles'), to_regclass('public.assessment_answers'),
     to_regclass('public.methodologies'), to_regclass('public.reference_data'),
     to_regclass('risk_survey_private.publishers'), to_regclass('risk_survey_private.admins'),
     to_regclass('public.published_assessments');
   ```

2. Open [`20261220000100_password_accounts.sql`](supabase/migrations/20261220000100_password_accounts.sql), copy its entire contents into a new SQL Editor query and click **Run** once. It combines the permission tables, removes the unused catalog/profile tables and duplicate answers, and updates the dashboard aggregation. Auth accounts, their existing permissions, soums and original assessment JSON are preserved. The website still uses `public` as the exposed Data API schema. Keep `risk_survey_private` private. If you want to start with an empty assessment archive, run `delete from public.assessments;` separately after confirming you no longer need those submissions.
3. Under **Authentication → Providers / Sign In**, keep email authentication enabled, turn off **Allow new users to sign up** and anonymous sign-ins, and require at least 12 characters for passwords. Apply [`20261220000200_survey_access_and_admin_assessments.sql`](supabase/migrations/20261220000200_survey_access_and_admin_assessments.sql) once in SQL Editor. It grants survey access to confirmed email/password accounts created through Supabase or the admin page, including administrators, and retains disabled accounts' status. Users can sign in with the assigned password immediately. Keep public signup disabled because the database automatically grants access to confirmed password accounts.
4. In **Authentication → Users**, create your administrator account with your chosen email and password and mark the email confirmed. If an existing account already has a known password, use it. Run the following SQL in SQL Editor with your real email to grant administrator permission. Replace the example email before running it.

   ```sql
   insert into risk_survey_private.account_access (user_id, is_admin, can_publish)
   select id, true, true from auth.users where lower(email) = lower('admin@example.com')
   on conflict (user_id) do update set is_admin = true, active = true, can_publish = true
   returning user_id, is_admin;
   ```

   Check that the query returns one account. Existing administrator permissions are carried over, and all administrators can publish assessments. Accounts created directly in **Authentication → Users** need to have their email confirmed. Existing accounts need a known password to sign in. Accounts that still own submissions must be kept, or have their password updated through the Supabase project owner's Auth administration tools.
5. In **Edge Functions**, choose **Deploy a new function → Via Editor**. Name it `survey-accounts`. Replace the editor's default `index.ts` with the complete contents of [`supabase/functions/survey-accounts/index.ts`](supabase/functions/survey-accounts/index.ts) and deploy it. Keep JWT verification enabled. Supabase supplies `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to the function. [Edge Function deployment guide](https://supabase.com/docs/guides/functions/deploy)

   If you use the CLI instead, link it to your project and run `supabase functions deploy survey-accounts` from the repository root. Never put a service role or secret key in the website configuration.
6. The existing Project URL and Publishable key are in [`src/supabase-config.js`](src/supabase-config.js). Deploy the website changes to GitHub Pages, including `admin.html` and the two new JavaScript files. The staging script already includes them.
7. Open the site and click **Админ нэвтрэх** in the footer, or visit `https://ersdel.github.io/risk-survey/admin.html`. Sign in using the administrator account. Enter a new survey user's email, choose a password of at least 12 characters, confirm it, and create the account. Give the user their credentials securely. Users can immediately open and submit surveys with that password. The administrator can view the assessment count for each account, open its assessments, delete individual assessments, disable or re-enable accounts, and delete ordinary accounts after their assessments have been removed. Password recovery is handled outside the site by the project owner if necessary.

The old publisher repair/add scripts and magic-link templates are obsolete for the new schema. Existing public assessment data remains readable, approved publishers can delete their own assessments, and administrators can delete any assessment. Disabling an account revokes both submission and deletion permissions.

### Local testing

With the [Supabase CLI and a container runtime](https://supabase.com/docs/guides/local-development), run `supabase init` once if you have no local config. Disable user registration and anonymous sign-ins in the generated Auth configuration, enable email/password authentication, and set the minimum password length to 12. Run `supabase start` and check that all migrations were applied. For an already-running local stack, run `supabase migration up --local`. Use the local API URL and **Publishable** key from `supabase status` in the frontend config. Use the administrator SQL above in local Studio, then run `supabase functions serve survey-accounts` in another terminal.

```sh
node tests/unit.mjs
psql "<local DB URL from supabase status>" -v ON_ERROR_STOP=1 -f tests/assessment-access.sql
psql "<local DB URL from supabase status>" -v ON_ERROR_STOP=1 -f tests/assessment-catalog.sql
node scripts/serve.mjs
```

- At `http://127.0.0.1:8000/`, check the default average, area filters, latest-only toggle, hazard details and public CSV download. Open **Арга зүй** to view the example. In **Үнэлгээ хийлгэх**, check the cascading aimag and soum/district choices, both entry modes, rating colors, first-hazard navigation between sections, progress, draft reload, local JSON export/import, CSV and print. Use **Үр дүнг хянах** to find unanswered items, review the results and submit.
- From `/admin.html`, create a survey account with an admin-selected password. Create a second confirmed password account in local Supabase Studio. Confirm both can fill out and submit surveys immediately and cannot access administrator account management. Sign in as the administrator and submit a survey. Check each user's assessments in the admin page, open a report and delete an assessment. Disable a survey account and verify further submissions and deletions are refused. In a signed-out window, open any remaining assessment and download its JSON. Confirm the archive and download contain no publisher names or IDs. Reimport the JSON as an approved user to verify the same inputs and results.
- With the survey loaded, interrupt the API connection. Try refreshing the library and publishing a draft. Check that both failures show a message and that draft reload and export still work. Restore the connection and retry.
