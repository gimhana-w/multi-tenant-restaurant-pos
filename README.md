# Multi-Tenant Restaurant Cashier & POS SaaS System

A modern, full-stack **Web-Based Point of Sale (POS), Cashier Management, and Multi-Tenant SaaS Subscription System** built for small-to-medium restaurants and food businesses. Built with **Node.js, Express, SQLite, React, Vite, and Tailwind CSS**.

---

## 🌟 Key Features

### 1. Fast POS & Flexible Payments
- **Cash:** Automated change calculator with quick cash denomination chips (`+100`, `+500`, `+1000`, `Exact`).
- **Online Bank / QR Transfer:** Displays restaurant bank account details, captures customer Transfer Reference Numbers, and logs transactions for daily bank reconciliation.
- **Split Payment:** Handles combined Cash + Online Transfer bills.
- **Pay Later (Customer Credit / Dues):** Cashiers can mark a bill as **Pay Later** with the customer's name (requiring `allow_pay_later` permission or inline Admin/Manager PIN approval).
- **Portion Sizes / Variants:** Supports item portion variants (e.g., Regular, Large, Half, Full).

### 2. Due Payments & Daily Expenses (Admin Panel)
- **Due Payments (Pay Later) Window:** Displays total outstanding dues across all days, searchable by customer name or order number.
- **Full & Partial Settlement:** Admins can settle a full bill or enter a **partial payment amount** to automatically update the remaining due balance.
- **Daily Expenses Tracker:** Record daily operational expenses (groceries, gas, utilities, wages, maintenance) by date and category with daily totals.

### 3. Access Controller & Function Allowance Matrix
- **Role & User Permission Management:** Granular permissions (*Apply Discounts*, *Allow Pay Later*, *Void Orders*, *Shift Close*, *Petty Cash*, *Manage Menu*, *View Reports*).
- **Inline Manager PIN Override:** Cashiers without a restricted permission can get instant 4-digit Admin/Manager PIN approval without logging out.
- **Future Module Toggles:** One-click switches for Card Terminal, Dine-In Table Layout, Kitchen Display Screen (KDS), and ESC/POS Thermal Printing.

### 4. Cashier Shift & Register Control
- Opening cash float recording, petty cash in/out tracking, and blind shift closing with cash variance (Over / Short) calculation.

### 5. Multi-Tenant SaaS & Super Admin Console
- **Self-Service Restaurant Signup:** New restaurant buyers can register from the login screen to start a **7-day free trial** with their own isolated workspace, settings, and Admin account.
- **Tenant Data Isolation:** All menus, orders, staff, dues, expenses, and reports are strictly isolated per `tenant_id`.
- **Subscription Banner & Renewal:** Shows remaining trial/subscription days and lets restaurant Admins submit bank transfer renewal references.
- **Super Admin Console:** Platform owner dashboard to view all registered restaurants, approve/reject renewal payments, extend subscriptions (`+1` / `+3` months), suspend/reactivate accounts, and track Monthly Recurring Revenue (MRR).

---

## 🚀 How to Run Locally

### Prerequisites
- **Node.js** (v18+ recommended)
- **npm**

### 1. Install Dependencies
```bash
# Install backend dependencies
cd server
npm install

# Install frontend dependencies
cd ../client
npm install
```

### 2. Start the System

**Option A: Windows One-Click**
Double-click **`start.bat`** to start both backend and frontend.

**Option B: Separate Terminals**
```bash
# Terminal 1 — Backend API (port 5000)
cd server
node index.js
```
```bash
# Terminal 2 — Frontend App (port 3000)
cd client
npm run dev
```

Open **`http://localhost:3000`** in your browser.

---

## 🔑 Default Credentials

| Role | Username | Password | Quick PIN | Access |
| :--- | :--- | :--- | :--- | :--- |
| **Super Admin** | `superadmin` | `admin1234` | `8888` | SaaS Super Admin Console (All Tenants, Renewals, MRR) |
| **Store Admin** | `admin` | `admin123` | `9999` | Restaurant Admin Panel, Dues, Expenses, Menu & POS |
| **Cashier** | `cashier` | `cashier123` | `1234` | POS Billing, Shift Register, Order History |

> **Security Note:** Change default passwords and PINs before deploying to production.

---

## 📁 Project Structure

```text
resturant/
├── server/
│   ├── db.js                    # SQLite schema, SaaS migrations & seeders
│   ├── index.js                 # Express server (port 5000) & expiry cron
│   ├── middleware/auth.js       # JWT, permission & subscription guards
│   └── routes/
│       ├── auth.js              # Login, PIN login, manager PIN verification
│       ├── menu.js              # Tenant-scoped categories & products
│       ├── orders.js            # Checkout, Pay Later & void orders
│       ├── payments.js          # Due payments list & full/partial settlement
│       ├── expenses.js          # Daily expenses CRUD
│       ├── shifts.js            # Shift open/close & petty cash
│       ├── admin.js             # Access matrix, settings & sales reports
│       ├── tenant.js            # Public restaurant signup & renewal submit
│       └── super-admin.js       # Super Admin tenant & payment management
├── client/                      # React + Vite + Tailwind CSS
│   └── src/
│       ├── context/AuthContext.jsx
│       └── components/
│           ├── auth/            # LoginView, RegisterView
│           ├── pos/             # PosView, PaymentModal, ReceiptModal
│           ├── admin/           # AdminDashboard, DeferredPaymentsTab, DailyExpensesTab
│           ├── tenant/          # SubscriptionBanner, RenewalModal
│           ├── super-admin/     # SuperAdminPanel
│           ├── orders/          # OrdersView
│           └── shifts/          # ShiftModal
└── start.bat
```

---

## 📄 License

This project is licensed under the ISC License.
