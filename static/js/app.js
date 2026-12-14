
let currentPlace=null,hourlyChart=null,map=null,marker=null,currentData=null;
let temperatureUnit="celsius";

const $=id=>document.getElementById(id);

const weatherNames={
0:"Clear sky",1:"Mainly clear",2:"Partly cloudy",3:"Overcast",
45:"Fog",48:"Fog",51:"Light drizzle",53:"Drizzle",55:"Dense drizzle",
61:"Light rain",63:"Rain",65:"Heavy rain",71:"Light snow",
73:"Snow",75:"Heavy snow",80:"Rain showers",81:"Rain showers",
82:"Heavy showers",95:"Thunderstorm",96:"Thunderstorm with hail",
99:"Thunderstorm with hail"
};

const weatherIcons=code=>code===0?"☀️":[1,2].includes(code)?"🌤️":
code===3?"☁️":[45,48].includes(code)?"🌫️":
[51,53,55,61,63,65,80,81,82].includes(code)?"🌧️":
[71,73,75].includes(code)?"❄️":"⛈️";

function setStatus(message){
$("status").textContent=message;
}

function toDisplay(value){
return temperatureUnit==="fahrenheit"
?Math.round(value*9/5+32):Math.round(value);
}

function fmtTime(value){
return value?new Date(value).toLocaleTimeString([],
{hour:"2-digit",minute:"2-digit"}):"--";
}

function aqiText(value){
if(value==null)return "Not available";
if(value<=50)return "Good";
if(value<=100)return "Moderate";
if(value<=150)return "Unhealthy for sensitive groups";
if(value<=200)return "Unhealthy";
if(value<=300)return "Very unhealthy";
return "Hazardous";
}

async function api(url,options={}){
const response=await fetch(url,options);
const data=await response.json();
if(!response.ok)throw new Error(data.error||"Something went wrong.");
return data;
}

// WEATHER SEARCH

async function loadWeather(city){
if(!city.trim()){
setStatus("Please enter a city name.");
return;
}

setStatus("Loading weather...");
$("searchBtn").disabled=true;

try{
const data=await api(`/api/weather?city=${encodeURIComponent(city)}`);
currentData=data;
currentPlace=data.place;

renderWeather(data);
setStatus("Weather updated successfully.");

await Promise.all([loadFavourites(),loadRecent()]);

}catch(error){
setStatus(error.message);
}finally{
$("searchBtn").disabled=false;
}
}

// DISPLAY WEATHER

function renderWeather(data){
const c=data.current;
const d=data.daily;
const air=data.air||{};

$("placeName").textContent=`${data.place.name}, ${data.place.country}`;
$("updated").textContent=`Local time zone: ${data.timezone||"--"}`;

$("temperature").textContent=toDisplay(c.temperature_2m);
$("feels").textContent=toDisplay(c.apparent_temperature);
$("humidity").textContent=`${c.relative_humidity_2m}%`;
$("wind").textContent=`${c.wind_speed_10m} km/h`;
$("pressure").textContent=`${c.pressure_msl} hPa`;
$("rain").textContent=`${data.hourly.precipitation_probability?.[0]??"--"}%`;

$("visibility").textContent=c.visibility!=null?
`${(c.visibility/1000).toFixed(1)} km`:"--";

$("cloud").textContent=c.cloud_cover!=null?`${c.cloud_cover}%`:"--";
$("windDirection").textContent=c.wind_direction_10m!=null?
`${c.wind_direction_10m}°`:"--";

$("windGusts").textContent=c.wind_gusts_10m!=null?
`${c.wind_gusts_10m} km/h`:"--";

$("uv").textContent=d.uv_index_max?.[0]??"--";

$("condition").textContent=weatherNames[c.weather_code]||"Weather conditions";
$("weatherSymbol").textContent=weatherIcons(c.weather_code);
$("dayLabel").textContent=c.is_day?"DAYTIME":"NIGHT";

$("aqi").textContent=air.us_aqi??"--";
$("aqiLabel").textContent=aqiText(air.us_aqi);
$("pm25").textContent=air.pm2_5!=null?`${air.pm2_5} μg/m³`:"--";
$("pm10").textContent=air.pm10!=null?`${air.pm10} μg/m³`:"--";

$("sunrise").textContent=fmtTime(d.sunrise?.[0]);
$("sunset").textContent=fmtTime(d.sunset?.[0]);
$("maxUv").textContent=d.uv_index_max?.[0]??"--";
$("maxRain").textContent=d.precipitation_probability_max?.[0]!=null?
`${d.precipitation_probability_max[0]}%`:"--";

const insights=data.insights||{};
$("weatherTip").textContent=(insights.tips||[]).join(" ");
$("advisories").textContent=(insights.advisories||[]).join(" ");
$("advisoryNotice").textContent=insights.notice||"";

renderHourly(data.hourly);
renderDaily(d);
renderMap(data.place);

$("favBtn").textContent="☆ Save favourite";
}

// HOURLY CHART

function renderHourly(h){
const now=new Date();
let start=h.time.findIndex(t=>new Date(t)>=now);
if(start<0)start=0;

const labels=h.time.slice(start,start+24).map(t=>
new Date(t).toLocaleTimeString([],{hour:"numeric"}));

const temps=h.temperature_2m.slice(start,start+24)
.map(toDisplay);

if(hourlyChart)hourlyChart.destroy();

hourlyChart=new Chart($("hourlyChart"),{
type:"line",
data:{
labels,
datasets:[{
label:`Temperature °${temperatureUnit==="celsius"?"C":"F"}`,
data:temps,
borderColor:"#6378f4",
backgroundColor:"rgba(99,120,244,.14)",
fill:true,
tension:.4,
pointRadius:3
}]
},
options:{
responsive:true,
maintainAspectRatio:false,
plugins:{legend:{display:false}},
scales:{
x:{grid:{display:false}},
y:{grid:{color:"rgba(130,145,170,.13)"}}
}
}
});
}

// DAILY FORECAST

function renderDaily(d){
$("dailyForecast").innerHTML=d.time.map((day,i)=>{
const weekday=i===0?"Today":
new Date(day+"T12:00:00").toLocaleDateString([],{weekday:"short"});

return `<div class="day-item">
<span>${weekday}</span>
<b>${weatherIcons(d.weather_code[i])}</b>
<strong>${toDisplay(d.temperature_2m_max[i])}° / ${toDisplay(d.temperature_2m_min[i])}°</strong>
<small>Rain ${d.precipitation_probability_max?.[i]??"--"}%</small>
</div>`;
}).join("");
}

// MAP

function renderMap(place){
if(!map){
map=L.map("map").setView([place.latitude,place.longitude],8);
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png",{
attribution:"© OpenStreetMap"
}).addTo(map);
}

map.setView([place.latitude,place.longitude],8);

if(marker)marker.remove();

marker=L.marker([place.latitude,place.longitude])
.addTo(map)
.bindPopup(`${place.name}, ${place.country}`)
.openPopup();

setTimeout(()=>map.invalidateSize(),150);
}

// FAVOURITES

async function loadFavourites(){
try{
const items=await api("/api/favourites");
const container=$("favourites");
container.replaceChildren();

if(!items.length){
container.textContent="No saved cities yet.";
return;
}

items.forEach(item=>{
const button=document.createElement("button");
button.className="fav-chip";
button.textContent=`☆ ${item.name}`;
button.addEventListener("click",()=>loadWeather(item.name));
container.appendChild(button);
});
}catch(error){
setStatus(error.message);
}
}

$("favBtn").addEventListener("click",async()=>{
if(!currentPlace)return;

try{
const result=await api("/api/favourites",{
method:"POST",
headers:{"Content-Type":"application/json"},
body:JSON.stringify(currentPlace)
});

setStatus(result.message);
await loadFavourites();
}catch(error){
setStatus(error.message);
}
});

// CITY COMPARISON

$("compareBtn").addEventListener("click",async()=>{
const cities=$("compareInput").value.trim();

if(!cities){
$("compareResults").textContent="Enter at least two cities.";
return;
}

$("compareResults").textContent="Comparing cities...";

try{
const data=await api(`/api/compare?cities=${encodeURIComponent(cities)}`);
const container=$("compareResults");
container.replaceChildren();

data.results.forEach(item=>{
const card=document.createElement("div");
card.className="day-item";

if(item.error){
card.textContent=`${item.city}: ${item.error}`;
}else{
const c=item.current;
const d=item.daily;

const heading=document.createElement("h4");
heading.textContent=`${item.place.name}, ${item.place.country}`;

const details=document.createElement("p");
details.textContent=
`${weatherNames[c.weather_code]||"Weather"} | `+
`${toDisplay(c.temperature_2m)}° | `+
`Feels like ${toDisplay(c.apparent_temperature)}° | `+
`Humidity ${c.relative_humidity_2m}% | `+
`Rain ${d.precipitation_probability_max?.[0]??"--"}%`;

card.append(heading,details);
}

container.appendChild(card);
});

}catch(error){
$("compareResults").textContent=error.message;
}
});

// RECENT SEARCHES

async function loadRecent(){
try{
const items=await api("/api/recent");
const container=$("recentSearches");
container.replaceChildren();

if(!items.length){
container.textContent="No recent searches.";
return;
}

items.forEach(item=>{
const button=document.createElement("button");
button.className="fav-chip";
button.textContent=item.name;
button.addEventListener("click",()=>loadWeather(item.name));
container.appendChild(button);
});
}catch(error){
console.error(error);
}
}

$("clearHistory").addEventListener("click",async()=>{
try{
await api("/api/recent",{method:"DELETE"});
await loadRecent();
}catch(error){
setStatus(error.message);
}
});

// USER SETTINGS

async function loadSettings(){
try{
const settings=await api("/api/settings");

$("unitSelect").value=settings.unit||"celsius";
$("themeSelect").value=settings.theme||"light";

temperatureUnit=$("unitSelect").value;

document.body.classList.toggle("dark",
$("themeSelect").value==="dark");

$("themeBtn").textContent=
document.body.classList.contains("dark")?"☀":"☾";

}catch(error){
console.error(error);
}
}

$("saveSettings").addEventListener("click",async()=>{
const settings={
unit:$("unitSelect").value,
theme:$("themeSelect").value
};

try{
const result=await api("/api/settings",{
method:"POST",
headers:{"Content-Type":"application/json"},
body:JSON.stringify(settings)
});

temperatureUnit=settings.unit;

document.body.classList.toggle("dark",settings.theme==="dark");

$("themeBtn").textContent=settings.theme==="dark"?"☀":"☾";

if(currentData)renderWeather(currentData);

$("settingsStatus").textContent=result.message;
}catch(error){
$("settingsStatus").textContent=error.message;
}
});

// THEME

$("themeBtn").addEventListener("click",()=>{
document.body.classList.toggle("dark");

const theme=document.body.classList.contains("dark")?"dark":"light";
$("themeBtn").textContent=theme==="dark"?"☀":"☾";

$("themeSelect").value=theme;
});

// SEARCH EVENTS

$("searchBtn").addEventListener("click",()=>{
loadWeather($("cityInput").value);
});

$("cityInput").addEventListener("keydown",event=>{
if(event.key==="Enter")loadWeather($("cityInput").value);
});

document.querySelectorAll(".quick").forEach(button=>{
button.addEventListener("click",()=>{
$("cityInput").value=button.dataset.city;
loadWeather(button.dataset.city);
});
});

// START APPLICATION

async function startApp(){
await loadSettings();
await Promise.all([loadFavourites(),loadRecent()]);
await loadWeather("Chennai");
}

startApp();
