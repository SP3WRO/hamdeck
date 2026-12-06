# HamDeck

**Zegar stacji krótkofalarskiej w przeglądarce** · **A ham radio shack clock in your browser**

[Polski](#polski) · [English](#english)

![HamDeck: mapa świata z konturami MUF, spotami DX, balonami i satelitami](docs/screenshots/main.png)

---

## Polski

HamDeck to zegar stacji krótkofalarskiej działający w przeglądarce, inspirowany klasycznym HamClockiem. Na jednym ekranie pokazuje czas UTC, mapę świata z linią szarości i konturami MUF, spoty DX, stacje APRS w okolicy, radiosondy meteorologiczne i balony amatorskie, satelity, raporty PSK Reportera oraz pogodę kosmiczną. Wszystkie dane są na żywo, z publicznych źródeł.

### Co potrafi

- **Mapa**: widok płaski, Equal Earth, azymutalny od Twojej stacji (kierunki anten), globus oraz „Okolica” z pierścieniami odległości. Linia szarości, kontury MUF z KC2G, zorza, siatka lokatorów, przybliżanie kółkiem myszy i przesuwanie.
- **Spoty DX** (Spothole: DX Cluster, POTA, SOTA, WWFF, RBN) z filtrami pasm, emisji i źródeł oraz legendą pasm na mapie.
- **APRS** w promieniu do 1000 km z ikonami symboli APRS, śladami stacji ruchomych, kierunkiem i prędkością.
- **Radiosondy** (SondeHub) z ikoną zależną od fazy lotu (balon, spadochron, na ziemi), prognozą miejsca lądowania i przebytą trasą.
- **Balony amatorskie** (amateur.sondehub.org) z całego świata, w tym pikobalony WSPR, z trasą z ostatniej doby.
- **PSK Reporter**: kto Cię słyszy i kogo słyszysz, na żywo (MQTT) i z ostatnich 30 minut, z liniami na mapie.
- **Satelity amatorskie** (CelesTrak): pozycja, zasięg, ślad orbity i najbliższe przeloty nad Twoją stacją.
- **Pogoda kosmiczna** (NOAA SWPC): SFI, SSN, Kp, A, wiatr słoneczny, Bz/Bt, promieniowanie X, skale R/S/G oraz obraz Słońca z SDO.
- **Propagacja DE→DX**: uproszczona prognoza otwarcia pasm na 24 godziny i tabela warunków dzień/noc.
- **Alarmy na dolnym pasku**: przelot satelity, nowa stacja APRS w pobliżu, start i lądowanie radiosondy, balon w zasięgu, rozbłysk, burza geomagnetyczna, obserwowane znaki w spotach, rekordy PSK.
- **Własny układ**: kliknij nazwę dowolnego okna, aby zmienić jego zawartość albo je wyłączyć. Do wyboru jest ponad 20 okien.
- Przy pierwszej wizycie każdy podaje swój znak i lokator (albo ustala go z lokalizacji). Ustawienia zostają w przeglądarce.

| Okolica: APRS i radiosondy | Balony amatorskie |
|---|---|
| ![Widok okolicy z ikonami APRS i radiosondami](docs/screenshots/local-aprs.png) | ![Balony amatorskie na mapie świata](docs/screenshots/balloons.png) |
| **Zmiana zawartości okna** | **Pierwsza wizyta** |
| ![Menu wyboru zawartości okna](docs/screenshots/pane-menu.png) | ![Okno powitalne](docs/screenshots/welcome.png) |

### Uruchomienie na Windows

Potrzebny jest [Node.js](https://nodejs.org/) w wersji 18 lub nowszej.

1. Pobierz repozytorium (zielony przycisk **Code → Download ZIP**) i rozpakuj.
2. Uruchom `start-hamdeck.cmd`.

Skrypt uruchamia w tle mały serwer (`aprs-bridge.mjs`) i otwiera **http://localhost:8073/**. Serwer jest potrzebny, bo przeglądarka nie może sama połączyć się z APRS-IS, a PSK Reporter i SondeHub nie pozwalają na odczyt danych ze stron otwartych bezpośrednio z pliku. Mostek łączy się z APRS-IS wyłącznie do odbioru (passcode -1) i niczego nie nadaje.

Sam plik `hamdeck.html` też da się otworzyć w przeglądarce. Większość funkcji działa wtedy bez serwera; bez niego nie działają APRS, radiosondy, balony amatorskie i historia PSK.

### Instalacja na serwerze (Debian 12/13)

```bash
git clone https://github.com/SP3WRO/hamdeck.git
cd hamdeck
sudo bash deploy/install.sh hamdeck.example.org TWOJZNAK
```

Instalator doinstaluje Node.js, uruchomi usługę systemd `hamdeck` (mostek nasłuchuje tylko na 127.0.0.1), podepnie domenę do Apache (jeśli już działa) albo do nginx i poprosi certbota o certyfikat HTTPS. Opcjonalny trzeci argument to port mostka (domyślnie 8073). Wcześniej ustaw rekord DNS domeny na adres serwera. Aktualizacja: `git pull` i ponowne uruchomienie instalatora.

Przydatne polecenia: `journalctl -u hamdeck -f` (logi), `sudo systemctl restart hamdeck` (restart).

### Pliki

| Plik | Opis |
|---|---|
| `hamdeck.html` | cała aplikacja w jednym pliku (HTML, CSS, JavaScript) |
| `aprs-bridge.mjs` | mostek: serwuje stronę, APRS-IS, pośrednik SondeHub i PSK Reporter; bez zależności |
| `start-hamdeck.cmd` | uruchomienie na Windows |
| `deploy/` | instalator dla Debiana, usługa systemd, konfiguracje nginx i Apache |

---

## English

HamDeck is a ham radio shack clock that runs in the browser, inspired by the classic HamClock. One screen shows UTC time, a world map with the gray line and MUF contours, DX spots, nearby APRS stations, weather radiosondes and amateur balloons, satellites, PSK Reporter reports and space weather. Everything is live, from public data sources. The interface is in Polish.

### Features

- **Map**: flat, Equal Earth, azimuthal centred on your station (antenna headings), globe, and a "local" view with range rings. Gray line, KC2G MUF contours, aurora, Maidenhead grid, mouse-wheel zoom and panning.
- **DX spots** (Spothole: DX Cluster, POTA, SOTA, WWFF, RBN) with band, mode and source filters and a band legend on the map.
- **APRS** within up to 1000 km, with APRS symbol icons, tracks of moving stations, course and speed.
- **Radiosondes** (SondeHub) with an icon for each flight phase (balloon, parachute, landed), predicted landing point and flown track.
- **Amateur balloons** (amateur.sondehub.org) worldwide, including WSPR pico balloons, with the last day's track.
- **PSK Reporter**: who hears you and whom you hear, live (MQTT) and for the last 30 minutes, drawn on the map.
- **Amateur satellites** (CelesTrak): position, footprint, ground track and next passes over your station.
- **Space weather** (NOAA SWPC): SFI, SSN, Kp, A, solar wind, Bz/Bt, X-ray flux, R/S/G scales, plus the latest SDO image of the Sun.
- **DE→DX propagation**: a simplified 24-hour band-opening forecast and a day/night band conditions table.
- **Alerts in the bottom bar**: satellite passes, new APRS stations nearby, radiosonde launches and landings, balloons in range, flares, geomagnetic storms, watched callsigns in spots, PSK distance records.
- **Your own layout**: click any window's title to change what it shows or switch it off. More than 20 windows to choose from.
- On the first visit each visitor enters their callsign and locator (or takes it from their location). Settings stay in the browser.

### Running on Windows

You need [Node.js](https://nodejs.org/) 18 or newer.

1. Download the repository (green **Code → Download ZIP** button) and unpack it.
2. Run `start-hamdeck.cmd`.

The script starts a small local server (`aprs-bridge.mjs`) and opens **http://localhost:8073/**. The server is needed because a browser cannot connect to APRS-IS by itself, and PSK Reporter and SondeHub refuse pages opened straight from a file. The bridge connects to APRS-IS receive-only (passcode -1) and never transmits.

You can also open `hamdeck.html` directly; most features work without the server, except APRS, radiosondes, amateur balloons and PSK history.

### Installing on a server (Debian 12/13)

```bash
git clone https://github.com/SP3WRO/hamdeck.git
cd hamdeck
sudo bash deploy/install.sh hamdeck.example.org YOURCALL
```

The installer adds Node.js, runs the `hamdeck` systemd service (the bridge listens on 127.0.0.1 only), connects the domain to Apache (if it is already running) or nginx, and asks certbot for an HTTPS certificate. An optional third argument sets the bridge port (default 8073). Point the domain's DNS record at the server first. To update: `git pull` and run the installer again.

Useful commands: `journalctl -u hamdeck -f` (logs), `sudo systemctl restart hamdeck` (restart).

---

## Źródła danych · Data sources

| | |
|---|---|
| DX spots | [Spothole](https://spothole.app/) |
| Space weather, aurora | [NOAA SWPC](https://www.swpc.noaa.gov/) |
| Sun images | [NASA SDO](https://sdo.gsfc.nasa.gov/) |
| MUF contours | [KC2G](https://prop.kc2g.com/) |
| Radiosondes, amateur balloons | [SondeHub](https://sondehub.org/), [SondeHub Amateur](https://amateur.sondehub.org/) |
| PSK reports | [PSK Reporter](https://pskreporter.info/) |
| APRS | [APRS-IS](https://www.aprs-is.net/) (receive-only) |
| Satellite TLEs | [CelesTrak](https://celestrak.org/) |
| Weather | [Open-Meteo](https://open-meteo.com/) |
| Beacons | [NCDXF/IARU International Beacon Project](https://www.ncdxf.org/beacon/) |
| APRS symbols | [aprs.fi symbol set](https://github.com/hessu/aprs-symbols) by Heikki Hannikainen OH7LZB, CC BY-SA 2.0 |
| Map | [Natural Earth](https://www.naturalearthdata.com/) via [world-atlas](https://github.com/topojson/world-atlas) |

Libraries / biblioteki: [D3](https://d3js.org/), [topojson-client](https://github.com/topojson/topojson-client), [satellite.js](https://github.com/shashwatak/satellite-js), [MQTT.js](https://github.com/mqttjs/MQTT.js).

Inspired by HamClock by Elwood Downey, WB0OEW (SK), and by [HamClock Web](https://hamclock.w4ewb.com/). HamDeck is an independent project and is not affiliated with any of the services above. Please respect their terms of use and rate limits.

## Licencja · License

[MIT](LICENSE) © 2026 SP3WRO

73!
