# CRM-DEMO — демо-версія CRM

https://bi4huu8.github.io/CRM-DEMO/ (репозиторій BI4HUU8/CRM-DEMO, GitHub Pages з `main`). Будова й команди — у `README.md`.

- Руками правляться `src/`, `demo.js`, `demo.css`, `admin/`, `tools/`, `tests/`. Решту пише `npm run build`: зміни CRM роби в `../crm`, потім збери, прожени `npm test` і запуш.
- Нова зовнішня адреса в коді CRM — допиши відповідь у `src/net.js`.
- `engine.js` підключає й `../admin-test/demo.js`: `window.CrmDemo.handle` і `reset` не перейменовувати.
- Репозиторій публічний: справжніх даних, телефонів і токенів тут бути не може.
- Напис зверху — «Версія лише для ознайомлення. v12.2026» (`LABEL` у `demo.js`).
