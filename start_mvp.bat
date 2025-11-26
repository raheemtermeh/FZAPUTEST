@echo off
echo ========================================
echo    FunZone APP MVP - Starting Demo
echo ========================================
echo.
echo Installing dependencies...
call npm install
echo.
echo ========================================
echo    Starting Development Server
echo ========================================
echo.
echo The app will be available at:
echo   Main App: http://localhost:5174
echo   Demo Page: http://localhost:5174/demo
echo.
echo Features to try:
echo   - Browse venues at /venues
echo   - View venue details by clicking any venue
echo   - Try the login flow at /login
echo   - Explore events and make reservations
echo.
echo Press Ctrl+C to stop the server
echo ========================================
echo.
call npm run dev