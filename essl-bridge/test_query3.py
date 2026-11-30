import os
import requests
import json

url = "https://xecegywqyyezxwvodaee.supabase.co/rest/v1/attendance_daily"
headers = {
    "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhlY2VneXdxeXllenh3dm9kYWVlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwODQyNzAsImV4cCI6MjA4OTY2MDI3MH0.yrrc9hylS9LyLQamJIoz-hB2fHhdK_SxCIiUD302H94",
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhlY2VneXdxeXllenh3dm9kYWVlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwODQyNzAsImV4cCI6MjA4OTY2MDI3MH0.yrrc9hylS9LyLQamJIoz-hB2fHhdK_SxCIiUD302H94"
}

resp = requests.get(url + "?select=*,employees(first_name,last_name,department,role,designation)&attendance_date=eq.2026-07-12", headers=headers)
print(resp.json())
