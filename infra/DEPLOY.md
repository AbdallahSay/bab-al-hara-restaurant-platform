# دليل التثبيت والتشغيل — نظام طلبات المطعم (نسخة مطعم واحد)

هذا الدليل يشرح تثبيت النظام كاملاً على جهاز واحد (كمبيوتر المطعم أو خادم VPS) لمطعم واحد.
النظام يُبنى بهوية مطعمك أنت: لا يوجد اسم مطعم ثابت في المنتج — الاسم والشعار والألوان تُدخل من شاشة الإعدادات بعد أول تشغيل.

## المتطلبات

- نظام تشغيل 64-bit (Windows 10/11 أو Linux) بمعالج x86-64.
- Docker Engine + Docker Compose v2 (على Windows: Docker Desktop).
- ذاكرة 4 GB على الأقل ومساحة قرص 10 GB.
- اتصال إنترنت أثناء التثبيت الأول فقط (لتنزيل الصور وبناء التطبيق).

## التثبيت بأمر واحد

من مجلد المشروع:

```bash
# Linux / macOS / VPS
bash infra/install.sh
```

```powershell
# Windows
.\infra\install.ps1
```

ماذا يفعل سكربت التثبيت؟

1. ينشئ ملف `.env` من `.env.example` ويولّد كلمات مرور قوية عشوائية (إن لم يكن موجوداً).
2. يبني التطبيق (الواجهة + الخادم) ويشغّل قاعدة البيانات SQL Server 2025 داخل حاويات.
3. يطبّق ترحيلات قاعدة البيانات (خدمة `migrate` لمرة واحدة).
4. ينشئ حساب المدير الأول (خدمة `seed-admin` لمرة واحدة — لا تنشئ حساباً إذا وُجد أي مستخدم موظفين).
5. يشغّل التطبيق وينتظر حتى يصبح جاهزاً، ثم يطبع الرابط وبيانات الدخول.

> منفذ قاعدة البيانات 1433 غير منشور للخارج إطلاقاً؛ قاعدة البيانات تعمل على شبكة الحاويات الداخلية فقط.

## أول دخول

- موقع العملاء: `http://localhost:8080/` (أو المنفذ `APP_PORT` الذي اخترته في `.env`).
- دخول الإدارة: `http://localhost:8080/management/sign-in`
- البريد: قيمة `ADMIN_EMAIL` في `.env` (افتراضياً `admin@example.com`).
- كلمة المرور: تُطبع مرة واحدة في نهاية التثبيت إذا وُلّدت تلقائياً — احفظها فوراً. وإلا فهي قيمة `ADMIN_PASSWORD` في `.env`.

## إعداد المطعم (بدون لمس أي ملفات)

1. سجّل الدخول إلى الإدارة وافتح **الإعدادات**: ستظهر لك رسالة توجيه في لوحة الإدارة طالما لم تُكمل الإعداد.
2. املأ نموذجاً واحداً: اسم المطعم (عربي/إنجليزي)، الشعار (رفع صورة)، اللون الأساسي، الهاتف وواتساب، العنوان، ساعات العمل، نبذة عن المطعم، وتذييل الإيصال. اختيارياً: نسبة ضريبة/خدمة تُعرض على الإيصال كمعلومة فقط ولا تغيّر الإجمالي أبداً (الافتراضي صفر = لا يظهر أي سطر).
3. استورد القائمة من **الإدارة ← القائمة ← استيراد**: ملف CSV أو Excel بالأعمدة الموضحة داخل الشاشة نفسها (يوجد زر لتنزيل ملف نموذجي). أي خطأ في أي صف يُلغى الاستيراد كله وتظهر الأخطاء بالعربية برقم الصف — صحّح الملف وأعد الرفع.
4. أضف مناطق التوصيل والموظفين من شاشات الإدارة. المطعم جاهز لاستقبال الطلبات.

## النسخة التجريبية (للعرض على صاحب المطعم)

لتحميل مطعم تجريبي كامل (قائمة ١٥ صنفاً وطلبات بحالات مختلفة وحسابات موظفين تجريبية):

```bash
docker compose --env-file .env -f infra/compose.yaml run --rm --no-deps api --seed-demo
```

حسابات النسخة التجريبية (كلمة المرور للجميع: `Demo@12345678`):

| الدور | البريد |
|---|---|
| مدير النظام | admin@demo.local |
| مدير | manager@demo.local |
| مطبخ | kitchen@demo.local |
| كاشير | cashier@demo.local |
| سائق | driver@demo.local |

⚠️ هذه الحسابات معروفة وكلمات مرورها منشورة في هذا الدليل: احذفها أو غيّر كلمات مرورها من شاشة الموظفين قبل تشغيل مطعم حقيقي.

## النسخ الاحتياطي والاستعادة

البيانات كلها في وحدة تخزين Docker باسم `bab-al-hara-prod-sqlserver`.

نسخة احتياطية سريعة (إيقاف لحظي غير مطلوب، لكن يُفضّل إجراؤها خارج أوقات الذروة):

```bash
docker compose --env-file .env -f infra/compose.yaml stop api
docker run --rm -v bab-al-hara-production_bab-al-hara-prod-sqlserver:/data -v "$PWD":/backup alpine \
  tar czf /backup/sql-backup.tar.gz -C /data .
docker compose --env-file .env -f infra/compose.yaml start api
```

> اسم وحدة التخزين الفعلي يظهر بأمر `docker volume ls` (قد يختلف البادئة حسب اسم مجلد المشروع).

الاستعادة: فكّ الأرشيف في وحدة تخزين جديدة بنفس الطريقة العكسية قبل أول تشغيل، أو استعد من نسخة SQL Server القياسية (`.bak`) بأدوات SQL Server إن فضّلتها إدارة المطعم.

## التحديث

```bash
git pull
bash infra/install.sh   # أو .\infra\install.ps1
```

السكربت آمن لإعادة التشغيل: كلمات المرور لا تتغيّر، الترحيلات الجديدة تُطبّق، وحساب المدير لا يُعاد إنشاؤه.

## ملاحظات أمنية

- لا تنشر المنفذ 1433 ولا تشغّل قاعدة البيانات خارج شبكة الحاويات.
- للاستخدام العام على الإنترنت ضع النظام خلف وكيل عكسي (Reverse Proxy) بشهادة HTTPS، لأن كوكيز الدخول في بيئة الإنتاج تتطلب HTTPS.
- غيّر/احذف حسابات النسخة التجريبية قبل الذهاب لمطعم حقيقي، وغيّر كلمة مرور المدير من شاشة الموظفين بعد أول دخول.
- راجع `SECURITY.md` في جذر المشروع لمزيد من التفاصيل.

---

# Deployment Guide — Restaurant Ordering System (Single-Restaurant Install)

This guide installs the complete system on one machine (the restaurant's PC or a VPS) for one restaurant.
The product carries no fixed restaurant identity: the name, logo, and colors are entered from the Settings screen after the first start.

## Prerequisites

- 64-bit OS (Windows 10/11 or Linux) on x86-64.
- Docker Engine + Docker Compose v2 (on Windows: Docker Desktop).
- At least 4 GB RAM and 10 GB free disk.
- Internet access during the first install only (to pull images and build).

## One-command install

From the repository root:

```bash
bash infra/install.sh        # Linux / macOS / VPS
```

```powershell
.\infra\install.ps1          # Windows
```

The script creates `.env` with generated strong passwords (when missing), builds the app, starts SQL Server 2025, applies EF Core migrations (one-off `migrate` service), creates the first administrator (one-off `seed-admin` service — it never creates an account once any staff user exists), starts the app, waits for readiness, and prints the URL and first-login details. Database port 1433 is never published; the database lives only on the internal container network.

## First login

- Customer site: `http://localhost:8080/` (or your `APP_PORT`).
- Management: `http://localhost:8080/management/sign-in`
- Email: `ADMIN_EMAIL` from `.env` (default `admin@example.com`).
- Password: printed once at the end of the install when generated — save it immediately; otherwise it is the `ADMIN_PASSWORD` value in `.env`.

## Restaurant setup (no file editing)

1. Sign in to Management and open **Settings** (a setup prompt stays on the management hub until setup is completed).
2. Fill the single form: restaurant name (Arabic/English), logo upload, primary color, phone/WhatsApp, address, working hours, about text, and receipt footer. Optional VAT/service percentages are display-only on receipts and never change the payable total (default 0 = hidden).
3. Import the menu from **Management → Menu → Import** using a CSV or Excel file (a sample template is downloadable from that screen). Any invalid row cancels the whole import and reports Arabic per-row errors — fix the file and re-upload.
4. Add delivery areas and staff from the management screens. The restaurant is ready to take orders.

## Demo dataset (sales try-out)

```bash
docker compose --env-file .env -f infra/compose.yaml run --rm --no-deps api --seed-demo
```

Demo staff accounts (shared password `Demo@12345678`): admin@demo.local (Admin), manager@demo.local (Manager), kitchen@demo.local (Kitchen), cashier@demo.local (Cashier), driver@demo.local (Driver). These credentials are public by design — delete the accounts or change their passwords from the Employees screen before a real restaurant goes live.

## Backup & restore

All data lives in the Docker volume `bab-al-hara-prod-sqlserver` (actual name: see `docker volume ls`). Stop the `api` service, archive the volume with a one-off `alpine` container as shown in the Arabic section above, then start `api` again. Restore by extracting the archive into a fresh volume before first start, or use a standard SQL Server `.bak` backup if the restaurant's IT prefers it.

## Updates

Re-run the install script after `git pull`. It is idempotent: passwords stay, new migrations apply, and the admin account is not recreated.

## Security notes

- Never publish port 1433.
- For public internet use, put the system behind an HTTPS reverse proxy — production sign-in cookies require HTTPS.
- Remove or re-password demo accounts before real use; change the admin password after first login.
- See `SECURITY.md` at the repository root.
