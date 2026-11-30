import os
import requests

url = "https://xecegywqyyezxwvodaee.supabase.co/rest/v1/attendance_daily"
headers = {
    "apikey": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhlY2VneXdxeXllenh3dm9kYWVlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwODQyNzAsImV4cCI6MjA4OTY2MDI3MH0.yrrc9hylS9LyLQamJIoz-hB2fHhdK_SxCIiUD302H94",
    "Authorization": "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InhlY2VneXdxeXllenh3dm9kYWVlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzQwODQyNzAsImV4cCI6MjA4OTY2MDI3MH0.yrrc9hylS9LyLQamJIoz-hB2fHhdK_SxCIiUD302H94"
}

resp = requests.get(url + "?select=*", headers=headers)
print("attendance_daily count:", len(resp.json()))
print("Sample:", resp.json()[:2] if resp.status_code == 200 else resp.text)

url_emp = "https://xecegywqyyezxwvodaee.supabase.co/rest/v1/employees"
resp_emp = requests.get(url_emp + "?select=*", headers=headers)
print("employees count:", len(resp_emp.json()))
