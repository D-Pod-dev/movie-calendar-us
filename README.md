# Movie Calendar US
![Screenshot](images/homepage.png)
A web-scraper-based calendar for Fandango's movie showtimes.

I'm not a huge fan of AMC Theatres' (and many other theatre chains' websites) existing UI, which requires you to click through every single day to browse showtimes. Through web scraping, every page can be fetched in advance to create a structured calendar-like UI.

## Running the app
### Requirements
#### Python (version 3.13 or newer)
Download python at https://www.python.org/downloads/ and enable `Add python.exe to PATH` when installing

Make sure to confirm installation with:
```powershell
python --version
```
#### Poetry (python package manager)
Go to https://python-poetry.org/docs/#installation/ and follow installation instructions.

Make sure to confirm installation with:
```powershell
poetry --version
```
### Clone repository
```
git clone https://github.com/D-Pod-dev/movie-calendar-us.git
```

### Install dependencies
Run this to install dependencies:
```
poetry install
```

### Quick run
Premade scripts in the project root contain the command to the program (described in next section).

#### Windows - `run.bat`
Just running the file will launch the app. Run the script in Command Prompt or PowerShell with the following command:
```cmd
run.bat
```

#### Unix-based systems (MacOS, Linux) - `run.sh`
This is a bit more complicated. First you need to **allow** the batch file to run:
```bash
chmod +x run.sh
```
Once you've done that, you can just run the file with the following command:
```bash
./run.sh
```

### Manually run program
Once the installation is completed, you can run the program using this command:
```
poetry run uvicorn backend.src.main:app --reload --reload-dir . --reload-include "*.html" --reload-include "*.js" --reload-include "*.css"
```
Long options (`--reload`, `--reload-dir`, `--reload-include`) are there so the app automatically updates when files are updated.

## Project Structure
```
movie-calendar-us
|  backend
|  |  src
|  |  |  api
|  |  |  |  routes.py               # frontend-backend connection
|  |  |  theater_lookup
|  |  |  |  fandango_theatres.json  # holds theatre data
|  |  |  |  lookup_theatres.py      # Gets theatres from database by query
|  |  |  |  theatre_database.py     # updates theatre database
|  |  |  __init__.py
|  |  |  main.py
|  frontend
|  |  js
|  |  |  utils
|  |  |  |  dataDisplay.js          # in charge of debug panel on page
|  |  |  |  modal.js                # makes modals
|  |  |  |  resizable.js            # makes resizable elements
|  |  |  main.js                    # main logic, connects page to api
|  |  |  theatreLookup.js           # requests backend, displays results
|  |  index.html                    # main page for now
|  |  style.css                     # page look pretty 🥰
```

## Toolset
### Python (Backend)
`poetry` used for package management.

#### Scraping Toolset:

 - **`requests`:** Downloads website pages.
 - **`BeautifulSoup`:** Parses HTML. (`lxml` is the html parser being used) 
 - **`xml.etree.ElementTree`, `xml.dom.minidom`:** parses sitemap xml files.

#### Data handling:
 - **`json`:** work with json.

#### FastAPI:
Connecting python script to JS.
 - **`fastapi`:** exposes scraped data as an api endpoint.
 - **`uvicorn`:** runs the FastAPI server.
