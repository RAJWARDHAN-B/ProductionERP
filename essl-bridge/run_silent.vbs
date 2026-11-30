' run_silent.vbs
' ─────────────────────────────────────────────────────────────
' Launches bridge.py silently (no black terminal window).
' Double-click this file OR point Windows Task Scheduler at it.
' ─────────────────────────────────────────────────────────────

Dim shell
Set shell = CreateObject("WScript.Shell")

' EDIT the two paths below if Python or the script live elsewhere
Dim pythonPath
Dim scriptPath

' Option A: Use the Python that is on PATH (recommended if venv is activated)
pythonPath = "pythonw.exe"   ' pythonw = no console window, built into Python

' Option B: Full path to pythonw inside a venv (uncomment & edit if needed)
' pythonPath = "C:\Users\YourName\AppData\Local\Programs\Python\Python312\pythonw.exe"

' Full path to bridge.py  —  UPDATE THIS to the actual host-machine path
scriptPath = "C:\essl-bridge\bridge.py"

shell.Run Chr(34) & pythonPath & Chr(34) & " " & Chr(34) & scriptPath & Chr(34), 0, False

Set shell = Nothing
