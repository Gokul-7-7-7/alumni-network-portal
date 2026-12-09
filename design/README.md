# Alumni Portal — Simple UI/UX Design & Demo Guide

- **Final Figma File (1 Page, No Extra Components):** https://www.figma.com/design/XEIa2h2M3NTdCRm5R9ymXJ
  - [Login (`1280 × 800`)](https://www.figma.com/design/XEIa2h2M3NTdCRm5R9ymXJ?node-id=2-2)
  - [Alumni Dashboard (`1280 × 800`)](https://www.figma.com/design/XEIa2h2M3NTdCRm5R9ymXJ?node-id=2-24)
  - [Student Dashboard (`1280 × 800`)](https://www.figma.com/design/XEIa2h2M3NTdCRm5R9ymXJ?node-id=2-103)
  - [Admin Dashboard (`1280 × 800`)](https://www.figma.com/design/XEIa2h2M3NTdCRm5R9ymXJ?node-id=2-180)

---

## 1. Saved Exports in This Project

- [`design/dashboards/00-login-page.png`](./dashboards/00-login-page.png)
- [`design/dashboards/01-alumni-dashboard.png`](./dashboards/01-alumni-dashboard.png)
- [`design/dashboards/02-student-dashboard.png`](./dashboards/02-student-dashboard.png)
- [`design/dashboards/03-admin-dashboard.png`](./dashboards/03-admin-dashboard.png)

### How to Save an Offline `.fig` Backup
1. Open [Alumni Portal — Simple UI](https://www.figma.com/design/XEIa2h2M3NTdCRm5R9ymXJ) in Figma.
2. Click top-left **Figma Menu → File → Save local copy...** and save it in `design/`.

---

## 2. Colors & Font (Easy Tailwind CSS Mapping)

- **Font:** `Inter` (`Regular`, `Medium`, `Semi Bold`, `Bold`)
- **Colors:**
  - Page Background: `#F3F4F6` (`bg-gray-100`)
  - Card & Header Surface: `#FFFFFF` (`bg-white`)
  - Row Surface: `#F9FAFB` (`bg-gray-50`)
  - Border: `#E5E7EB` (`border border-gray-200`)
  - Primary Blue: `#2563EB` (`bg-blue-600`)
  - Approve Green: `#16A34A` (`bg-green-600`)
  - Reject Red: `#DC2626` (`bg-red-600`)

---

## 3. Simple 30-Second Explanation for Your Review

> "We designed the **Alumni Portal** on a single Figma page using plain frames, boxes, and text—no extra component libraries. It has **4 simple screens**: a **Login Page** and **1 single-page dashboard per role** (**Alumni**, **Student**, and **Admin**)."

- **Login:** Email, Password, Role dropdown (`Student / Alumni / Admin`), and **Login** button.
- **Alumni Dashboard:** `+ Post Job` & `Logout`, 3 stat cards (`Connections`, `Jobs Posted`, `Events`), **Alumni Directory** (`Search` + `Connect`/`Message`), and **Messages** (`Reply` + `Send`).
- **Student Dashboard:** `Upload Resume` & `Logout`, 3 stat cards (`Available Jobs`, `My Applications`, `Mentors`), **Available Jobs & Internships** (`Apply`), **My Resume** (`Update`), and **Alumni Mentors** (`Request`).
- **Admin Dashboard:** `+ Post Notice` & `Logout`, 3 stat cards (`Total Users`, `Pending Approvals`, `Active Jobs`), **Pending Approvals** (`Approve`/`Reject`), and **Post Campus Notice** (`Publish Notice`).
