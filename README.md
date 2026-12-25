# Gym log

A small web app for logging sets, reps and weights per gym session. It works offline once opened.

`history.json` holds past sessions and is loaded the first time the app opens in a browser. New sessions are stored only in that browser. Nothing is uploaded. Use **History > Backup** to save or restore a file.

Run it locally with `python3 -m http.server`, then open http://localhost:8000.
