import json
import os
import time
import xml.etree.ElementTree as ET
from datetime import UTC
from datetime import datetime as dt
from pathlib import Path

import psycopg
import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv

# from lookup_theatres import print_xml

TIME_FORMAT_STR = "%m/%d/%Y %I:%M:%S %p"

def _str_to_date(str: str) -> dt:
    return dt.strptime(str, TIME_FORMAT_STR)  # noqa: DTZ007

def _get_current_time() -> str:
    return dt.now(UTC).strftime(TIME_FORMAT_STR) # sitemap generation timestamp is in utc

def get_sitemap(max_retries:int=5):
    for attempt in range(max_retries):
        try:
            response = requests.get("https://www.fandango.com/sitemap-theaters-01.xml")
            response.raise_for_status()

            break

        except requests.exceptions.HTTPError:
            if attempt == max_retries-1:
                continue
            timeout = 20 + attempt*5
            print(f"Something went wrong (status code {response.status_code}). Retrying in {timeout} seconds")
            time.sleep(timeout)
            continue
    
    if response.status_code != 200:
        raise Exception("Could not get sitemap")  # noqa: TRY002
    
    sitemap_str = response.text
    sitemap = ET.fromstring(sitemap_str)
    
    # clean up STUPID NAMESPACES
    for e in sitemap.iter():
        if "{" in e.tag:
            e.tag = e.tag.split("}", 1)[1]

    metadata = { 
        ["last_updated", "num_theatres"][i]: metadata_field.split(": ")[1]
        for i, metadata_field in enumerate(sitemap_str
            .split("<!-- ** ")[1]
            .split(" ** -->")[0]
            .split(", ")[:2]
        )
    }

    return {
        "data": sitemap, 
        "metadata": metadata
    }

def pull_theatre_data(html):
    soup = BeautifulSoup(html, "html.parser")

    return json.loads(soup.find("script", type="application/ld+json").text) # type: ignore

def construct_progress_bar(i:int, total:int, width:int=20):
    ratio = i/total
    filled = int(width*ratio)
    return f"[{"="*(filled) + " "*(width-filled)}] {int(100*ratio)}% ({i}/{total})"

class SyncDatabase:
    def __init__(self):
        self.json_path = Path(__file__).parent / "fandango_theatres.json"

        with open(self.json_path) as db:
            self.db_data = json.load(db)

        self.theatres = self.db_data["theatres"]

    def run(self, force_update=False):
        print("Loading sitemap...", end=" ")
        self.load_sitemap()
        print("Complete")

        # check if out of date
            # if forced continue anyway

        if not self.is_out_of_date():
            print("Database is up to date.", end=" ")
            if not force_update:
                return
        else:
            print("Database is out of date.", end=" ")

        if force_update:
            print("'force_update' is set to 'true'.", end=" ")
        print("Proceeding with update.")
        self.start_time = dt.now()  # noqa: DTZ005

        self.get_new_theatres()
        self.update_database()

        print(f"Database update complete in {dt.now()-self.start_time}")  # noqa: DTZ005

    def load_sitemap(self):
        self.sitemap = get_sitemap();
        
    def is_out_of_date(self) -> bool:
        return (
            _str_to_date(self.sitemap["metadata"]["last_updated"]) > 
            _str_to_date(self.db_data["last_updated"])
        )

    def get_new_theatres(self):
        print("Getting new urls...", end=" ")
        
        if not hasattr(self, "sitemap"):
            self.load_sitemap()
        
        self.sitemap_urls = {url.find("loc").text for url in self.sitemap["data"]}
        print("Complete")

        self.theatres = {}

        num_theatres = int(self.sitemap["metadata"]["num_theatres"])
        print("Loading theatre data...")
        print(construct_progress_bar(0, num_theatres), end="\r")
        for i, url in enumerate(self.sitemap_urls):
            response = requests.get(url)

            if response.status_code == 200:
                data = pull_theatre_data(response.text)
                data.pop("url")

                self.theatres[url] = data

            print(construct_progress_bar(i+1, num_theatres), end="\r")

        print("\nTheatre loading complete.")

    def get_theatre_facets(self):
        print("Compiling theatre facets...")

        self.get_theatre_chains()
        self.get_theatre_cities()

    def get_theatre_chains(self):
        self.theatre_chains = {}

        num_theatres = len(self.theatres)
        print("Compiling list of theatre chains...")
        print(construct_progress_bar(0, num_theatres), end="\r")
        for i, theatre_url in enumerate(self.theatres):
            theatre_chain = self.db_data["theatres"][theatre_url]["branchCode"]
            
            self.theatre_chains[theatre_chain] = self.theatre_chains.get(theatre_chain, 0) + 1

            print(construct_progress_bar(i+1, num_theatres), end="\r")

        self.theatre_chains= dict(sorted(
            self.theatre_chains.items(),
            key=lambda item: item[1],
            reverse=True
        ))

        print("Complete.")

    def get_theatre_cities(self):
        self.theatre_cities = {}

        num_theatres = len(self.theatres)
        print("compiling list of theatre cities...")
        print(construct_progress_bar(0, num_theatres), end="\r")
        for i, theatre_url in enumerate(self.theatres):
            theatre_address = self.db_data["theatres"][theatre_url]["address"]
            theatre_city_str = f"{theatre_address["addressLocality"]}, {theatre_address["addressRegion"]}"

            self.theatre_cities[theatre_city_str] = self.theatre_cities.get(theatre_city_str, 0) + 1

            print(construct_progress_bar(i+1, num_theatres), end="\r")

        self.theatre_cities = dict(sorted(
            self.theatre_cities.items(),
            key=lambda item: item[1],
            reverse=True
        ))
        
        print("Complete.")

    def update_database(self):
        print("Constructing new database...", end=" ")
        self.new_db = {
            "last_updated": _get_current_time(),
            "num_theatres": len(self.theatres),
            "theatres": self.theatres,
            "facets": {
                "theatre_chains": self.theatre_chains,
                "cities": self.theatre_cities
            }
        }
        print("Complete")

        print("Writing database to file...")
        with open(self.json_path, "w") as db:
            json.dump(self.new_db, db, indent=4)
        
        print("Complete.")

    def update_sql_database(self):
        load_dotenv()

        rows = []
        for url, theatre in self.theatres.items():
            address = theatre.get("address")
            geo = theatre.get("geo")

            rows.append((
                url,
                theatre.get("name"),
                address.get("addressLocality"),
                address.get("addressRegion"),
                address.get("postalCode"),
                address.get("streetAddress"),
                theatre.get("amenityFeature"),
                theatre.get("branchCode"),
                geo.get("latitude"),
                geo.get("longitude"),
                theatre.get("logo"),
                theatre.get("image"),
                theatre.get("telephone")
            ))

        with psycopg.connect(os.environ['DATABASE_URL']) as conn:  # noqa: SIM117
            with conn.cursor() as cur:
                cur.execute("""
                    DROP TABLE IF EXISTS theatres;
                    
                    CREATE TABLE theatres (
                        url             TEXT PRIMARY KEY,
                        name            TEXT NOT NULL,
                        city            TEXT,
                        state           TEXT,
                        postal_code     TEXT,
                        street          TEXT,
                        amenities       TEXT[],
                        chain           TEXT,
                        latitude        DOUBLE PRECISION,
                        longitude       DOUBLE PRECISION,
                        logo            TEXT,
                        image           TEXT,
                        telephone       TEXT
                    );

                    CREATE TABLE IF NOT EXISTS last_updated (
                        table_name TEXT PRIMARY KEY,
                        timestamp TIMESTAMP
                    );
                """)

                cur.executemany("""
                    INSERT INTO theatres 
                    (url, name, city, state, postal_code, street, amenities, chain, latitude, longitude, logo, image, telephone)
                    VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                """, rows)

                cur.execute("""
                    INSERT INTO last_updated (table_name, timestamp)
                    VALUES (%s, %s)
                    ON CONFLICT (table_name)
                    DO UPDATE SET timestamp = EXCLUDED.timestamp
                """, ("theatres", _get_current_time()))

if __name__ == "__main__":
    sync = SyncDatabase()

    # GET THEATRE FACETS ONLY
    # sync.get_theatre_facets()
    # sync.update_database()

    sync.update_sql_database()

    # sync.run()
