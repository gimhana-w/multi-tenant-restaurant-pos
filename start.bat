@echo off
title Restaurant Cashier POS System
echo Starting Restaurant Cashier POS System...

:: Start backend server in a separate process
start "Restaurant POS - Backend API" cmd /k "cd server && node index.js"

:: Start frontend client in a separate process
start "Restaurant POS - Web Interface" cmd /k "cd client && npm run dev"

echo Waiting 3 seconds for servers to start...
timeout /t 3 /nobreak >nul

:: Open browser
start http://localhost:3000

echo System running at http://localhost:3000
echo Default Logins:
echo   Admin:   admin / admin123  (PIN: 9999)
echo   Cashier: cashier / cashier123  (PIN: 1234)
