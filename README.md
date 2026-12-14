# WeatherSphere – Advanced Global Weather Dashboard

A beginner-friendly Flask weather dashboard that can search cities worldwide.

## Features
- Global city search using Open-Meteo geocoding
- Current temperature, feels-like temperature, humidity, wind and pressure
- 24-hour temperature chart
- 7-day forecast, sunrise/sunset and daily UV/rain information
- Air-quality information when provider data is available
- Interactive location map using Leaflet and OpenStreetMap
- Save and remove favourites (stored in a local SQLite database)
- Recent favourite city list, responsive layout and dark mode
- Simple weather note based on current temperature

## Requirements
- Python 3.10 or newer
- Internet connection (weather, map tiles and chart library load online)

## Run on Windows (VS Code)
1. Extract the ZIP file.
2. Open the extracted `WeatherSphere_Advanced` folder in VS Code.
3. Open **Terminal → New Terminal**.
4. Create a virtual environment:
   `python -m venv .venv`
5. Activate it in PowerShell:
   `.venv\\Scripts\\Activate.ps1`
   If PowerShell blocks activation, run:
   `Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned`
   Then activate again.
6. Install packages:
   `pip install -r requirements.txt`
7. Start the app:
   `python app.py`
8. Open Chrome and visit:
   `http://127.0.0.1:5000`

Keep the terminal running while using the website. Press `Ctrl + C` in the terminal to stop it.

## Data and coverage notes
Weather and forecast data are provided by Open-Meteo. Air-quality fields may be unavailable for some locations. This starter project does not provide official emergency alerts; check local government weather services for severe-weather warnings. The map uses OpenStreetMap tiles and needs an internet connection.

## Main folders
- `app.py` – Flask backend and API routes
- `templates/index.html` – dashboard page
- `static/css/style.css` – page styling
- `static/js/app.js` – search, charts, map and favourites interactions
- `weather.db` – created automatically when you save a favourite
