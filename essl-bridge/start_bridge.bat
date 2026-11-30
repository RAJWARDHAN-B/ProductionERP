@echo off
REM ─────────────────────────────────────────────────────────────
REM  start_bridge.bat
REM  Run this to start the eSSL attendance bridge.
REM  Uses pythonw.exe so NO console window appears.
REM  Point Windows Task Scheduler at this .bat file.
REM ─────────────────────────────────────────────────────────────

REM Change to the folder where bridge.py lives
cd /d "%~dp0"

REM pythonw.exe = Python without a console window (ships with every Python install)
start "" pythonw.exe bridge.py
