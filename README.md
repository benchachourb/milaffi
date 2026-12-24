<div align="center">

# ملفّي · Milaffi

**صوّر وثائقك، وخذ ملف PDF بالحجم المطلوب**<br>
Turn photos of documents into one PDF under a size limit, without uploading them

[![Tests](https://github.com/benchachourb/milaffi/actions/workflows/tests.yml/badge.svg)](https://github.com/benchachourb/milaffi/actions/workflows/tests.yml)

### [▶ جرّبه الآن · Try it](https://benchachourb.github.io/milaffi/)

<img src="docs/home.png" width="250" alt="الصفحة الرئيسية"> <img src="docs/pages.png" width="250" alt="الصفحة بعد القص وإزالة الظل"> <img src="docs/result.png" width="250" alt="الملف جاهز للتنزيل">

</div>

## ماذا يفعل

| | |
|---|---|
| **يقصّ ويعدّل** | يجد حواف الورقة، ويعدّل ميلها، ويزيل الظل |
| **بالحجم المطلوب** | تختار الحد (مثل 500 KB أو 2 MB)، فيختار أفضل جودة تحته |
| **ملف واحد** | PDF بصفحات A4 أو بحجم الصورة، أو صور JPG |
| **خصوصيتك** | وثائقك لا تغادر هاتفك، والملف الناتج لا يحمل مكان التصوير |

## In English

- Finds the edges of the sheet, straightens it and removes shadows.
- Keeps the file under the limit you choose, at the best quality that fits.
- One PDF, or JPG pictures.
- Nothing is uploaded: everything happens in the browser.

## كيف بُني · How it is built

Plain HTML, CSS and JavaScript with no build step and no library: the image processing and the PDF writer are written here. It installs as a PWA and works offline.

```text
index.html, sw.js    الصفحة والعمل دون إنترنت
src/app.js           الواجهة
src/pdf.js           كتابة PDF وضبط الحجم
assets/image.js      إيجاد الورقة وتعديلها وتنظيفها
assets/              التصميم والخطوط
tests/               الاختبارات
```

## التشغيل · Run

```bash
python3 -m http.server    # http://localhost:8000
npm test                  # Node 22
```

The IBM Plex font is under the OFL; its licence is in `assets/fonts/`.
