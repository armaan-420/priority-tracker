# Priority Tracker (Vite + React)

This is a ready-to-upload Vite project for your priority tracker app.

## 1) Install dependencies

```bash
npm install
```

## 2) Start locally

```bash
npm run dev
```

## 3) Build for production

```bash
npm run build
```

## 4) Deploy on Vercel

- Create a GitHub repository
- Upload all files in this folder
- Import the repo into Vercel
- Vercel should detect Vite automatically
- If it asks:
  - Build command: `npm run build`
  - Output directory: `dist`

## Notes

- This app stores data in `localStorage`, so each browser keeps its own saved tasks.
- No backend or database is required.
- If you want shared data across devices later, you would need a backend like Supabase or Firebase.
