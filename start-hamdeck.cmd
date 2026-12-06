@echo off
rem HamDeck: uruchamia lokalny serwer (APRS + SondeHub) i otwiera zegar w przegladarce.
cd /d "%~dp0"
start "HamDeck - serwer (nie zamykaj)" /min node "%~dp0aprs-bridge.mjs"
timeout /t 2 /nobreak >nul
start "" "http://localhost:8073/"
