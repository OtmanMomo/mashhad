# مَشهد (Mashhad)

Personal editing studio. Arabic RTL UI. Pages: Studio (multitrack audio timeline), Audio, Images, Texts, Video.

Rebuilt from the Whacka export so it keeps working after Whacka shuts down (Dec 16, 2026).

- Frontend: React + Vite + Tailwind, deployed to GitHub Pages by `.github/workflows/deploy.yml`
- Auth, database, file storage: Supabase (free tier). Tables/policies: `supabase/schema.sql`
- Text to speech: Piper voices in the browser (`@diffusionstudio/vits-web`)
- Images: Pollinations anonymous tier (about 1 image / 45 s). Edit = local canvas filters. OCR = Tesseract.js
- Music / sound effects: small built-in Web Audio generators
- PDF export: browser print dialog

`.env.production` holds only the public Supabase URL and anon key (safe in a browser, data is protected by Row Level Security).

Dev: `npm install && npm run dev`
