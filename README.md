# Гамшгийн эрсдэлийн ерөнхий судалгаа

«Гамшгийн эрсдэлийн ерөнхий судалгаа» Excel файлыг (Хавсралт А, Б, В, Г + «Эрсдэл» хуудас) вэб программ болгосон. Нийтлэгдсэн үнэлгээг HTTPS эсвэл доорх локал серверээр нээнэ.

## Боломж
- 9 аюул × 4 үнэлгээ (аюул, өртөнгө, эмзэг байдал, чадавх) — зэрэглэл 1–3-ыг сонгоно, шалгуурыг «Шалгуур» товчоор харна
- Оноо, индекс, аюул тус бүрийн эрсдэл болон эрэмбийг шууд тооцно
- «Ерөнхий тойм» дээр нийтлэгдсэн үнэлгээний дундаж индекс, түвшний хуваарь, аюулын эрэмбэ, жигнэсэн бүрэлдэхүүн болон дэлгэрэнгүй дүн гарна. Аймаг, нийслэл, сум, дүүргээр шүүж дундаж эсвэл хамгийн сүүлийн үнэлгээг үзнэ. Нийтлэгдсэн үнэлгээний дэлгэрэнгүйг JSON, тооцсон дүнг CSV файлаар татаж болно.
- «Арга зүй» хэсгээс жишээ үнэлгээг үзэж болно.
- «Нутаг дэвсгэр» хэсэгт аймаг, нийслэл, сум, дүүргийн жагсаалт, аюул тус бүрийн харьцуулалтын хүснэгт, нутаг дэвсгэрийн дэлгэрэнгүй үнэлгээ, судалгааны оноор харьцуулсан график бий.
- Түвшний босго Excel-д байхгүй тул онолын хүрээг (-0.99 … 84.15) гурав хувааж анхдагч болгосон. «Нооргийн дүн» дээр тухайн судалгааны босгыг өөрчилж болно.
- Өгөгдөл браузерт автоматаар хадгалагдана; JSON хадгалах/нээх, CSV татах, хэвлэх
- «Судалгаа бөглөх» хэсэгт аюул тус бүрээр шалгуурын хамт бөглөх болон хүснэгтээр бөглөх горим бий. «Үр дүнг хянах» хэсгээс дутуу үзүүлэлт рүү шууд очих, тооцоолсон дүнг шалгах, баталгаажуулж илгээх боломжтой.
- «Судалгаа бөглөх» хэсгээс эрхтэй хэрэглэгч үнэлгээ илгээнэ. Илгээсэн үнэлгээ шууд нээгдэж, зочин бүр нийтлэгдсэн үнэлгээг харах, JSON-аар татах боломжтой.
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

## Supabase setup

The dashboard starts with the average of all published assessments. Each assessment has equal weight, and blank ratings count as zero, matching the workbook. A hazard with no recorded answers is shown as missing in the ranking and profiles. Aggregated rating totals can establish a lower bound on missing answers, while a single published assessment shows exact completeness. Area filters apply to the dashboard and archive. Averages use the default risk thresholds. With **Зөвхөн сүүлийн үнэлгээ** enabled, the dashboard shows the most recently submitted assessment in scope and uses its saved thresholds. The standalone example is available under **Арга зүй**.

### Aggregation audit

The overview RPC filters by aimag and soum ID, groups and sums ratings, and divides by the number of published records in scope. The chart, KPI values and results table use the same calculation. Multiple records from one area each contribute independently. The schema has publication IDs and timestamps, with no revision chain or canonical assessment ID. Treating every newer record from an area as a revision would discard potentially distinct assessments. Review any deduplication policy with the data owner before changing the mean.

The overview mean combines available study years and methodology versions. It retains the existing Excel calculation and default thresholds even if a different version is present. The new source details show the observed years, undated count and recorded methodology codes. The single-assessment view displays raw public answers when its methodology cannot be verified or calculated. Regional comparisons continue to calculate `excel-v1` and allow selecting a study year. Their latest mode selects one published record per geography. The overview's latest mode selects one record across the whole chosen scope. Both use publication time and break timestamp ties by ID. Neither mode infers the study year from the publication date.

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

- At `http://127.0.0.1:8000/`, check the default average, area filters, latest-only toggle, hazard details and public CSV download. Open **Арга зүй** to view the example. In **Судалгаа бөглөх**, check both the hazard-by-hazard and matrix entry modes, progress, draft reload, local JSON export/import, CSV and print. Use **Үр дүнг хянах** to find unanswered items, review the results and submit.
- In **Нутаг дэвсгэр**, try the aimag, soum, recorded survey-year and latest-assessment filters. Select a scored hazard cell to open its indicator profile, and open an individual publication to access its JSON file. Check that catalogue coverage counts distinct soums or districts and that the trend requires comparable survey years.
- From `/admin.html`, create a survey account with an admin-selected password. Create a second confirmed password account in local Supabase Studio. Confirm both can fill out and submit surveys immediately and cannot access administrator account management. Sign in as the administrator and submit a survey. Check each user's assessments in the admin page, open a report and delete an assessment. Disable a survey account and verify further submissions and deletions are refused. In a signed-out window, open any remaining assessment and download its JSON. Confirm the archive and download contain no publisher names or IDs. Reimport the JSON as an approved user to verify the same inputs and results.
- With the survey loaded, interrupt the API connection. Try refreshing the library and publishing a draft. Check that both failures show a message and that draft reload and export still work. Restore the connection and retry.
