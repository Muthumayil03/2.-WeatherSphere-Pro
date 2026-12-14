
from flask import Flask, render_template, request, jsonify
import requests
import sqlite3
from pathlib import Path
from datetime import datetime

app = Flask(__name__)

DB_PATH = Path(__file__).with_name("weather.db")

GEO_URL = "https://geocoding-api.open-meteo.com/v1/search"
FORECAST_URL = "https://api.open-meteo.com/v1/forecast"
AIR_URL = "https://air-quality-api.open-meteo.com/v1/air-quality"


# ---------------- DATABASE ----------------

def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    conn.execute("""
        CREATE TABLE IF NOT EXISTS favourites (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL UNIQUE,
            latitude REAL NOT NULL,
            longitude REAL NOT NULL
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS recent_searches (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            searched_at TEXT NOT NULL
        )
    """)

    conn.execute("""
        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        )
    """)

    conn.commit()
    return conn


# ---------------- CITY SEARCH ----------------

def geocode(city):
    response = requests.get(
        GEO_URL,
        params={
            "name": city,
            "count": 1,
            "language": "en",
            "format": "json"
        },
        timeout=12
    )

    response.raise_for_status()

    results = response.json().get("results", [])

    if not results:
        return None

    item = results[0]

    return {
        "name": item["name"],
        "country": item.get("country", ""),
        "latitude": item["latitude"],
        "longitude": item["longitude"]
    }


# ---------------- WEATHER INSIGHTS ----------------

def create_insights(current, daily):
    temperature = current.get("temperature_2m", 0)
    humidity = current.get("relative_humidity_2m", 0)
    wind = current.get("wind_speed_10m", 0)
    rain = daily.get("precipitation_probability_max", [0])[0]
    uv = daily.get("uv_index_max", [0])[0]

    tips = []
    advisories = []

    if temperature >= 35:
        tips.append("It is a hot day. Stay hydrated and take breaks in the shade.")

    elif temperature <= 10:
        tips.append("It is quite cold. Consider wearing warm clothing.")

    else:
        tips.append("The temperature is relatively comfortable today.")

    if humidity >= 80:
        tips.append("Humidity is high. Choose comfortable, breathable clothing.")

    if wind >= 35:
        advisories.append("Strong winds are forecast. Be cautious outdoors.")

    if rain >= 70:
        advisories.append("High chance of rain. Consider carrying an umbrella.")

    if uv >= 8:
        advisories.append("UV levels may be very high. Use sun protection.")

    if not advisories:
        advisories.append("No high-threshold weather advisory detected by this app.")

    return {
        "tips": tips,
        "advisories": advisories,
        "notice": "These are app-generated weather insights, not official emergency alerts."
    }


# ---------------- WEATHER API ----------------

@app.route("/")
def home():
    return render_template("index.html")


@app.get("/api/weather")
def weather():

    city = request.args.get("city", "").strip()

    if not city:
        return jsonify({"error": "Enter a city name."}), 400

    try:
        place = geocode(city)

        if not place:
            return jsonify({"error": "City not found. Try another spelling."}), 404

        params = {
            "latitude": place["latitude"],
            "longitude": place["longitude"],

            "current": (
                "temperature_2m,relative_humidity_2m,"
                "apparent_temperature,is_day,precipitation,"
                "weather_code,wind_speed_10m,pressure_msl,"
                "visibility,cloud_cover,wind_direction_10m,"
                "wind_gusts_10m"
            ),

            "hourly": (
                "temperature_2m,precipitation_probability,"
                "relative_humidity_2m,wind_speed_10m"
            ),

            "daily": (
                "weather_code,temperature_2m_max,"
                "temperature_2m_min,sunrise,sunset,"
                "uv_index_max,precipitation_probability_max"
            ),

            "timezone": "auto",
            "forecast_days": 7
        }

        response = requests.get(
            FORECAST_URL,
            params=params,
            timeout=15
        )

        response.raise_for_status()
        data = response.json()

        air = {}

        try:
            air_response = requests.get(
                AIR_URL,
                params={
                    "latitude": place["latitude"],
                    "longitude": place["longitude"],
                    "current": "us_aqi,pm2_5,pm10",
                    "timezone": "auto"
                },
                timeout=10
            )

            air_response.raise_for_status()
            air = air_response.json().get("current", {})

        except requests.RequestException:
            pass

        current = data.get("current", {})
        daily = data.get("daily", {})

        insights = create_insights(current, daily)

        # Save search history
        conn = db()

        conn.execute(
            "INSERT INTO recent_searches(name, searched_at) VALUES (?, ?)",
            (
                place["name"] + ", " + place["country"],
                datetime.now().isoformat(timespec="seconds")
            )
        )

        conn.commit()
        conn.close()

        return jsonify({
            "place": place,
            "current": current,
            "hourly": data.get("hourly", {}),
            "daily": daily,
            "air": air,
            "timezone": data.get("timezone", ""),
            "insights": insights
        })

    except requests.RequestException:
        return jsonify({
            "error": "Weather service is temporarily unavailable. Please try again."
        }), 502


# ---------------- CITY COMPARISON ----------------

@app.get("/api/compare")
def compare_cities():

    cities = request.args.get("cities", "")

    city_list = list(dict.fromkeys(
        city.strip() for city in cities.split(",") if city.strip()
    ))

    if len(city_list) < 2:
        return jsonify({
            "error": "Enter at least two cities to compare."
        }), 400

    if len(city_list) > 5:
        return jsonify({
            "error": "You can compare up to five cities at a time."
        }), 400

    results = []

    try:
        for city in city_list:

            place = geocode(city)

            if not place:
                results.append({
                    "city": city,
                    "error": "City not found."
                })
                continue

            response = requests.get(
                FORECAST_URL,
                params={
                    "latitude": place["latitude"],
                    "longitude": place["longitude"],
                    "current": (
                        "temperature_2m,relative_humidity_2m,"
                        "apparent_temperature,wind_speed_10m,"
                        "weather_code"
                    ),
                    "daily": (
                        "temperature_2m_max,temperature_2m_min,"
                        "precipitation_probability_max"
                    ),
                    "timezone": "auto",
                    "forecast_days": 1
                },
                timeout=15
            )

            response.raise_for_status()
            data = response.json()

            results.append({
                "place": place,
                "current": data.get("current", {}),
                "daily": data.get("daily", {})
            })

        return jsonify({"results": results})

    except requests.RequestException:
        return jsonify({
            "error": "Unable to compare cities right now."
        }), 502


# ---------------- FAVOURITES ----------------

@app.route("/api/favourites", methods=["GET", "POST", "DELETE"])
def favourites():

    conn = db()

    if request.method == "GET":

        rows = conn.execute(
            "SELECT name, latitude, longitude FROM favourites ORDER BY name"
        ).fetchall()

        conn.close()

        return jsonify([dict(row) for row in rows])

    payload = request.get_json(silent=True) or {}
    name = payload.get("name", "")

    if not isinstance(name, str):
        conn.close()
        return jsonify({"error": "Invalid city name."}), 400

    name = name.strip()

    if request.method == "POST":

        try:
            latitude = float(payload["latitude"])
            longitude = float(payload["longitude"])

            if not name or not (-90 <= latitude <= 90) or not (-180 <= longitude <= 180):
                raise ValueError

        except (KeyError, TypeError, ValueError):
            conn.close()
            return jsonify({"error": "Invalid favourite city details."}), 400

        conn.execute("""
            INSERT OR REPLACE INTO favourites(name, latitude, longitude)
            VALUES (?, ?, ?)
        """, (name, latitude, longitude))

        conn.commit()
        conn.close()

        return jsonify({"message": "Favourite saved."})

    conn.execute(
        "DELETE FROM favourites WHERE name = ?",
        (name,)
    )

    conn.commit()
    conn.close()

    return jsonify({"message": "Favourite removed."})


# ---------------- RECENT SEARCHES ----------------

@app.route("/api/recent", methods=["GET", "DELETE"])
def recent_searches():

    conn = db()

    if request.method == "DELETE":

        conn.execute("DELETE FROM recent_searches")
        conn.commit()
        conn.close()

        return jsonify({"message": "Search history cleared."})

    rows = conn.execute("""
        SELECT name, searched_at
        FROM recent_searches
        ORDER BY id DESC
        LIMIT 10
    """).fetchall()

    conn.close()

    return jsonify([dict(row) for row in rows])


# ---------------- USER PREFERENCES ----------------

@app.route("/api/settings", methods=["GET", "POST"])
def user_settings():

    conn = db()

    if request.method == "GET":

        rows = conn.execute(
            "SELECT key, value FROM settings"
        ).fetchall()

        conn.close()

        return jsonify({
            row["key"]: row["value"] for row in rows
        })

    payload = request.get_json(silent=True) or {}

    allowed_settings = {
        "unit",
        "theme"
    }

    for key, value in payload.items():

        if key not in allowed_settings:
            continue

        if key == "unit" and value not in ["celsius", "fahrenheit"]:
            continue

        if key == "theme" and value not in ["light", "dark"]:
            continue

        conn.execute("""
            INSERT OR REPLACE INTO settings(key, value)
            VALUES (?, ?)
        """, (key, value))

    conn.commit()
    conn.close()

    return jsonify({"message": "Settings saved."})


# ---------------- RUN APPLICATION ----------------

if __name__ == "__main__":
    db().close()
    app.run(debug=True)
