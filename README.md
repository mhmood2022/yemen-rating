# Yemen Rating — منصة يمن ريتنج

منصة يمنية شاملة لتقييم المنشآت والخدمات، تضم الدليل التجاري، المجتمع، المزادات، الإعلانات الموحدة (YR Ads)، الوظائف، العقارات، والاشتراكات.

## التقنيات المستخدمة
- Frontend: React 18 + TypeScript + Vite 6 + Tailwind CSS 3 (Dark Mode + RTL)
- Routing: React Router v7
- Backend: Supabase (PostgreSQL + Auth + RLS + Realtime + RPC)
- PWA: vite-plugin-pwa (Workbox)

## متغيرات البيئة (.env.local)
- VITE_SUPABASE_URL
- VITE_SUPABASE_ANON_KEY

## أوامر التشغيل والبناء
- npm install
- npm run dev
- npx tsc --noEmit
- npm run build
