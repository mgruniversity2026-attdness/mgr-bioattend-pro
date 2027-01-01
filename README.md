# BioAttend Pro

**NextGen Biometric Attendance System** for **Dr. M.G.R. Educational & Research Institute — Off Campus, Arni**.

A lightweight, mobile-first web and Capacitor app for period-wise attendance tracking using GPS campus geofencing, camera face scan, and optional device biometric verification (WebAuthn Fingerprint / Touch ID / Windows Hello), with Google Sheets cloud sync.

---

## Features

- **Role-Based Enrollment**
  - **Student** — Department, Course/Degree, Year of Study, Parent/Guardian details
  - **Teaching Faculty** — Department, Designation, Qualification/Experience, optional Course/Subject
  - **Non-Teaching Staff** — Administrative & Support Units (Administration, Accounts, Library, IT, Lab, Security, Transport, Hostel, Maintenance), Designation, Shift timing
- **Custom Departments & Courses Manager**
  - Manually create, view, and delete additional departments/units and courses
  - Persisted in `localStorage` and available immediately across enrollment dropdowns
- **3-Step Attendance Verification**
  1. **GPS Verification** — Haversine distance check against campus coordinates (with off-campus demo fallback)
  2. **Face Scan** — Live camera capture check
  3. **Fingerprint / Biometric (Optional)** — WebAuthn platform authenticator with skip option
- **Schedule, Calendar & History**
  - Today's 6-period live timetable with real-time status (`LIVE`, `Present`, `Missed`, `Upcoming`)
  - Monthly attendance calendar with day-level breakdown
  - Full attendance log with role filters (`All`, `Student`, `Teaching`, `Non-Teaching`)
- **Profile Management**
  - Camera or gallery profile photo upload (resized & stored locally)
  - Role badge and enrollment details card
- **Google Sheets Backend (`College_BioAttend_Backend.gs`)**
  - Master relational tabs (`Students`, `Attendance`, `AuditLogs`)
  - Automatic department-segregated tabs (`Students_<Dept>`, `Attendance_<Dept>`, `Students_Admin_Staff`)
  - Tracks `Enrollment Type`, `Staff Category`, and `Designation / Role`

---

## Project Structure

```text
├── index.html                    # Main web app (also used for GitHub Pages)
├── BioAttendPro_Merged.html      # Synced backup/merged copy of index.html
├── College_BioAttend_Backend.gs  # Google Apps Script backend for Google Sheets
├── download.png                  # Institution logo & favicon
├── package.json                  # Node server scripts
├── serve.js                      # Local HTTP server (port 3000)
└── bioattend-mobile/             # Capacitor Android / iOS mobile app project
```

---

## Run Locally

```bash
npm start
# or
node serve.js
```

Open `http://localhost:3000` in your browser.

---

## GitHub Pages Hosting

1. Push this repository to GitHub.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch** → branch `main` → folder `/ (root)`.
4. Click **Save**. Your app will be live at:
   `https://<your-username>.github.io/<repo-name>/`

> **Note:** GPS, camera, and WebAuthn biometrics require **HTTPS**, which GitHub Pages provides automatically.

---

## Google Sheets Backend Setup

1. Create a new Google Sheet and open **Extensions → Apps Script**.
2. Paste the contents of [`College_BioAttend_Backend.gs`](./College_BioAttend_Backend.gs).
3. Run `setupCollegeSpreadsheet()` once to initialize all Master and Department tabs.
4. Deploy as **Web App** (**Execute as:** Me, **Who has access:** Anyone).
5. Copy the deployed Web App URL into `CFG.scriptUrl` inside `index.html`.
