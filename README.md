# EMS – Employee Attendance & Management (MERN)

React (Vite) frontend, Node/Express REST API, MongoDB (Mongoose), JWT admin login.

## Features
- Admin login (JWT, 8h expiry); every API route except login/health is protected
- Employees: add, view, edit, delete (name, employee ID, department, email, phone), with validation and search
- Attendance: mark Present / Absent / Late / Leave per date, bulk save, view by employee and date range
- Dashboard: today's summary, 7-day attendance rate, department breakdown
- Responsive UI, light/dark mode

## API
| Method | Route | Purpose |
|---|---|---|
| POST | /api/auth/login | Get a token |
| GET/POST | /api/employees | List (`?search=`) / create |
| PUT/DELETE | /api/employees/:id | Update / delete (also removes their attendance) |
| GET | /api/attendance | `?date=` or `?from=&to=&employee=` |
| PUT | /api/attendance | Bulk upsert `[{employee,date,status}]` |
| DELETE | /api/attendance/:id | Delete a record |
| GET | /api/dashboard | Summary numbers |

## Run locally
```bash
# 1. API
cd backend && cp .env.example .env   # edit values
npm install && npm start             # creates the admin user on first run

# 2. Frontend (new terminal)
cd frontend && cp .env.example .env
npm install && npm run dev           # http://localhost:5173
```

## Deploy (free tiers)
1. **MongoDB Atlas:** create a free cluster, add a database user, allow network access (0.0.0.0/0), copy the connection string.
2. **API on Render:** New Web Service from your GitHub repo, root directory `backend`, build `npm install`, start `npm start`. Env vars: `MONGO_URI`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CLIENT_URL` (your frontend URL, set after step 3).
3. **Frontend on Vercel (or Netlify):** import the repo, root directory `frontend`, framework Vite, env var `VITE_API_URL=https://<your-render-service>.onrender.com/api`.
4. Go back to Render and set `CLIENT_URL` to the Vercel URL, then redeploy.
5. Submit the Vercel URL as your live link, and put the admin email/password in your submission so evaluators can log in.

Note: Render's free tier sleeps when idle, so the first request can take ~30 seconds.
