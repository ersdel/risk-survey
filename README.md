# Гамшгийн эрсдэлийн ерөнхий судалгаа

«Гамшгийн эрсдэлийн ерөнхий судалгаа» Excel файлыг (Хавсралт А, Б, В, Г + «Эрсдэл» хуудас) вэб программ болгосон. Нийтлэгдсэн үнэлгээг HTTPS эсвэл доорх локал серверээр нээнэ.

## Боломж
- 9 аюул × 4 үнэлгээ (аюул, өртөнгө, эмзэг байдал, чадавх) — зэрэглэл 1–3-ыг сонгоно, шалгуурыг «Шалгуур» товчоор харна
- Оноо, индекс, аюул тус бүрийн эрсдэл болон эрэмбийг шууд тооцно
- «Эрсдэлийн үнэлгээ» дээр улсын дундаж индекс, радар график, аюулын эрэмбэ болон дэлгэрэнгүй дүн гарна. Өгөгдөлтэй аймаг, нийслэл, сум, дүүргийг сонгож дундаж эсвэл хамгийн сүүлийн үнэлгээг харна.
- «Жишээ өгөгдөл» товч жишээ үнэлгээг асааж, унтраана.
- Түвшний босго Excel-д байхгүй тул онолын хүрээг (-0.99 … 84.15) гурав хувааж анхдагч болгосон. «Нооргийн дүн» дээр тухайн судалгааны босгыг өөрчилж болно.
- Өгөгдөл браузерт автоматаар хадгалагдана; JSON хадгалах/нээх, CSV татах, хэвлэх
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
`main` салбар руу push хийхэд `.github/workflows/pages.yml` тест ажиллуулж, сайтыг автоматаар байршуулна. Repo → Settings → Pages → Source: **GitHub Actions**.

## Хөгжүүлэлт
```
node tests/unit.mjs      # хурдан шалгалт
```
Өгөгдөл ба томьёо: `src/risk-core.js`; интерфейс: `src/app.js`, `src/style.css`.

## Supabase setup

The dashboard starts with the nationwide average of all published assessments. Each assessment has equal weight, and blank ratings count as zero, matching the workbook. Area filters apply to the dashboard and the archive. Averages use the default risk thresholds. With **Зөвхөн сүүлийн үнэлгээ** enabled, the dashboard shows the most recently submitted assessment in scope and uses its saved thresholds. **Жишээ өгөгдөл** switches to a standalone example.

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

- At `http://127.0.0.1:8000/`, check the default average, area filters, latest-only toggle and example toggle. Confirm ratings, draft reload, local JSON export/import, CSV and print in **Судалгаа бөглөх**.
- Sign in as the unapproved user and confirm the submit action stays hidden. As the approved user, submit a draft with a rating and a custom threshold. Confirm the dashboard opens that exact assessment with its soum selected. In a signed-out window, open the assessment and download its JSON. Confirm the archive and download contain no publisher names or IDs. Reimport the JSON to verify the same inputs and results.
- With the survey loaded, interrupt the API connection. Try refreshing the library and publishing a draft. Check that both failures show a message and that draft reload and export still work. Restore the connection and retry.
