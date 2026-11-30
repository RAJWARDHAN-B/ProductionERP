# Daily Production Report App

A full-stack web application to track daily factory production, manage operators and shifts, and export reports in Excel format.

## Technologies Used
- **Frontend**: React (Vite), Tailwind CSS, React-Select, Recharts
- **Backend (Excel Export)**: Node.js, Express, ExcelJS
- **Database & Auth**: Supabase (PostgreSQL)

## Prerequisites
- Node.js (v16+)
- Supabase Project (Create one at [Supabase.com](https://supabase.com/))

## Setup Instructions

### 1. Database Setup (Supabase)
1. Go to your Supabase project dashboard.
2. Open the **SQL Editor**.
3. Copy the contents of `supabase.sql` and run it to create your tables and RLS policies.
4. Set up Auth in Supabase (Enable Email login, no confirmation required for testing).

### 2. Environment Variables
1. At the root of the project, refer to `env.example`.
2. Create `.env` inside the `frontend` directory:
   ```
   VITE_SUPABASE_URL=your_supabase_url
   VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
   VITE_API_URL=http://localhost:5000
   ```
3. Create `.env` inside the `backend` directory:
   ```
   PORT=5000
   SUPABASE_URL=your_supabase_url
   SUPABASE_SERVICE_KEY=your_supabase_service_role_key
   ```

### 3. Run the Backend API
The Node.js backend handles exporting data to a formatted Excel file.
```bash
cd backend
npm install
npm start
```
The server will start on `http://localhost:5000`.

### 4. Run the Frontend
The React application handles authentication and data entry.
```bash
cd frontend
npm install
npm run dev
```
The frontend will start on `http://localhost:5173`. Open it in your browser.

## Features Included
- Supabase JWT Authentication.
- Modern React hooks and tailwind CSS.
- Production entry validation and calculations.
- Machine Status and comprehensive Remarks tracking.
- Multi-select for absent operators.
- Beautiful, formatted Excel download using ExcelJS from the Node.js backend.
