# Coding Blocks Quiz

Coding Blocks branded interactive quiz and presentation platform with presenter, audience, polls, quizzes, word clouds, leaderboards, CSV exports, and AI quiz generation through OpenAI or Gemini.

## Timed KBC quiz mode

- Every quiz question runs for 15 seconds, with warning tones during the final 5 seconds.
- Students select an option and submit it manually; a submitted answer is permanently locked.
- Correct answers earn 500–1000 points based on server-measured response speed.
- Score and current rank refresh for every student after submission.
- Ending a session opens the overall leaderboard; select a student for question-wise details.
- Presenter and audience quiz screens use a responsive KBC-inspired dark blue and gold theme.

This mode adds a Prisma migration. The root `npm run build` applies pending migrations with retry handling.

## Stack

- React 19 + Vite frontend
- Express API packaged as a Vercel Function
- PostgreSQL + Prisma
- Two-second live-state polling, compatible with Vercel Functions

## Local setup

1. Copy `.env.example` to `.env`.
2. Set `DATABASE_URL` and `JWT_SECRET`.
3. Run `npm install`.
4. Run `npm run db:deploy` to create the database tables.
5. Run `npm run dev`.
6. Open `http://localhost:5173`.

Docker development is also available with `docker compose up --build`.

## Deploy to Vercel

1. Import the repository into Vercel and keep the project root at the repository root.
2. Add these environment variables for Production and Preview:
   - `DATABASE_URL`: pooled PostgreSQL connection string
   - `JWT_SECRET`: long, random secret
   - `WEB_ORIGIN`: deployed frontend URL; comma-separate multiple allowed URLs
   - `OPENAI_API_KEY` and optionally `OPENAI_MODEL`
   - `GEMINI_API_KEY` and optionally `GEMINI_MODEL`
3. Apply the database migration once with `npm run db:deploy` using the production `DATABASE_URL`.
4. Deploy. `vercel.json` supplies the build, output, API function, and SPA route settings.

`VITE_API_URL` is optional on Vercel because the frontend defaults to same-origin `/api`.

## Required production practices

- Use a pooler-compatible database URL for serverless traffic.
- Never expose AI provider keys through `VITE_*` variables.
- Keep `JWT_SECRET` outside the repository.
- Apply migrations before using a new schema in production.
- Configure database backups and connection limits with the PostgreSQL provider.
