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

The survey saves drafts in the browser. It updates the public dataset when an approved official submits an assessment. The published snapshot contains the survey area, year, ratings and optional custom thresholds. The official lands on that exact submission. Use **JSON нээх** in the survey editor to reopen a downloaded assessment as a draft.

1. Run the SQL files in [`supabase/migrations/`](supabase/migrations/) in filename order. For a hosted project, use the SQL Editor, or apply the files through your migration workflow. Keep the Supabase Data API enabled and `public` exposed. Keep `risk_survey_private` outside the exposed schemas. The migrations grant API access explicitly.
2. Enable the Email Auth provider and set the **Magic Link** template to use `{{ .ConfirmationURL }}`. Under **Authentication → URL Configuration**, set the Site URL and allow the exact survey URLs you use. For GitHub project Pages, these can be `https://<owner>.github.io/<repo>/` and `https://<owner>.github.io/<repo>/index.html`. For local testing with the server below, allow `http://127.0.0.1:8000/`. Open the sign-in link in the same browser profile that requested it. For publishers outside your Supabase organization, configure [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp).
3. In **Authentication → Users**, create the approved user's account with a generated password and mark the email confirmed. The survey signs users in with an emailed link. In the SQL Editor, paste the statement below and replace `you@example.com` with the email you just added. Remove the corresponding user ID from the allowlist to revoke publishing immediately. For a project dedicated to this site, you can turn off public sign-ups in Auth.

   ```sql
   insert into risk_survey_private.publishers (user_id)
   select id from auth.users where email = 'you@example.com'
   on conflict do nothing;
   ```

4. The project's **Project URL** and **Publishable key** are already in [`src/supabase-config.js`](src/supabase-config.js). To switch Supabase projects, replace those two values using the new project's Connect dialog. Keep privileged credentials outside the site repo and its Pages artifact. The dashboard loads a version-pinned `@supabase/supabase-js` bundle from jsDelivr.
5. Run `node scripts/serve.mjs` in the project terminal and open `http://127.0.0.1:8000/`. Click **Нэвтрэх**, enter the approved email and click **Нэвтрэх холбоос авах**. Open the email link in the same browser. Open **Судалгаа бөглөх**, choose a soum or district, rate at least one indicator, click **Үнэлгээ илгээх** and confirm. Any visitor can open **Нийтлэгдсэн үнэлгээнүүд** on the dashboard to view or download public assessments.

Publishing accepts partial surveys. The year is optional. The database keeps the authenticated owner for access control and exposes assessment details, location and publication time to API readers. To delete an Auth account with published assessments, first decide how to handle those records because the database requires a valid owner.

### Troubleshoot publisher sign-in

For an existing approved publisher, set `publisher_email` in [repair-publisher-login.sql](supabase/repair-publisher-login.sql) and run it in the SQL Editor. The script repairs the Auth record and email identity in place and adds the account to the publisher allowlist. Then request a fresh link. Check **Logs → Auth** for the failed request if sign-in still fails. A link request that returns `email_address_not_authorized` requires [custom SMTP](https://supabase.com/docs/guides/auth/auth-smtp) for a recipient outside the Supabase organization.

To allow links to open in another browser or avoid email scanners consuming the link, deploy the updated survey, then use this **Magic Link** email template in Supabase. Keep the exact survey URLs in the redirect allowlist. The user opens the new email and clicks **Нэвтрэлтийг баталгаажуулах** on the survey to sign in. [Supabase email templates](https://supabase.com/docs/guides/auth/auth-email-templates)

```html
<p><a href="{{ .RedirectTo }}#token_hash={{ .TokenHash }}">Судалгаанд нэвтрэх</a></p>
```

### Upgrade an existing Supabase project

1. Apply any pending migrations in filename order. A project that already has the assessment catalog and soum seed needs [`20261203000500_public_assessment_dashboard.sql`](supabase/migrations/20261203000500_public_assessment_dashboard.sql). This migration enables the public dashboard queries and removes public access to profile names and IDs.
2. To give an existing Auth user permission to delete any assessment, run this in **SQL Editor** with their actual email. The separate publisher allowlist still controls who can publish.

   ```sql
   insert into risk_survey_private.admins (user_id)
   select id from auth.users where email = 'you@example.com'
   on conflict do nothing;
   ```

Signed-in users can delete their own assessments in the archive. Admins can delete any assessment. Deleting a published assessment also deletes its answer rows and leaves browser drafts intact.

The upgrade adds `profiles`, `soums`, `assessment_answers`, `methodologies`, and `reference_data`. The assessment still accepts the original ratings JSON and synchronizes individual answer rows in the same database transaction. Existing submissions are linked to the current Excel methodology and to a catalog location when their existing text matches an aimag and soum. Other locations retain their original text. Catalog codes and Cyrillic names come from the National Statistics Office's [PxWeb administrative-area dimension](https://data.1212.mn/pxweb/mn/NSO/NSO__Labour%2C%20business__Statistical%20Business%20Register/DT_NSO_2600_005V2.px/). Administrators can add official statistics and their sources to `reference_data` in Supabase.

Each public table stores the original timestamp as an exact instant and a generated `created_at_ulaanbaatar` value in `Asia/Ulaanbaatar` local time. Existing publication instants are preserved.

### Local testing

With the [Supabase CLI and a container runtime](https://supabase.com/docs/guides/local-development), run `supabase init` once if you have no local config. In the generated `supabase/config.toml`, set the Auth `site_url` and `additional_redirect_urls` to the local survey URLs above. Run `supabase start` and check that all migrations were applied. For an already-running local stack, run `supabase migration up --local`. Use the local API URL and **Publishable** key from `supabase status` in the frontend config. Set up an approved user and an unapproved user in local Studio. Open the Mailpit URL printed by the CLI to retrieve local sign-in emails.

```sh
node tests/unit.mjs
psql "<local DB URL from supabase status>" -v ON_ERROR_STOP=1 -f tests/assessment-access.sql
psql "<local DB URL from supabase status>" -v ON_ERROR_STOP=1 -f tests/assessment-catalog.sql
node scripts/serve.mjs
```

- At `http://127.0.0.1:8000/`, check the default average, area filters, latest-only toggle, hazard details and public CSV download. Open **Арга зүй** to view the example. In **Судалгаа бөглөх**, check both the hazard-by-hazard and matrix entry modes, progress, draft reload, local JSON export/import, CSV and print. Use **Үр дүнг хянах** to find unanswered items, review the results and submit.
- In **Нутаг дэвсгэр**, try the aimag, soum, recorded survey-year and latest-assessment filters. Select a scored hazard cell to open its indicator profile, and open an individual publication to access its JSON file. Check that catalogue coverage counts distinct soums or districts and that the trend requires comparable survey years.
- Sign in as the unapproved user and confirm the submit action stays hidden. As the approved user, submit a draft with a rating and a custom threshold. Confirm the dashboard opens that exact assessment with its soum selected. In a signed-out window, open the assessment and download its JSON. Confirm the archive and download contain no publisher names or IDs. Reimport the JSON to verify the same inputs and results.
- With the survey loaded, interrupt the API connection. Try refreshing the library and publishing a draft. Check that both failures show a message and that draft reload and export still work. Restore the connection and retry.
