import json
import os
import time
import xml.etree.ElementTree as ET
from datetime import UTC
from datetime import datetime as dt
from xml.dom import minidom

import requests
from bs4 import BeautifulSoup
from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

load_dotenv()

DATABASE_URL = os.environ['DATABASE_URL']

TIME_FORMAT_STR = "%m/%d/%Y %I:%M:%S %p"

def print_xml(xml):
    if type(xml) == str:
        print(minidom.parseString(xml).toprettyxml(indent=" "*4))
    elif type(xml) == ET.Element:
        ET.dump(xml)
        # print(minidom.parseString(ET.tostring(xml, encoding="unicode")).toprettyxml(indent=" "*2))

def _str_to_date(s: str) -> dt:
    return dt.strptime(s, TIME_FORMAT_STR)  # noqa: DTZ007

def get_sitemap(max_retries:int=5):
    for attempt in range(max_retries):
        try:
            response = requests.get("https://www.fandango.com/sitemap-theaters-01.xml")
            response.raise_for_status()

            break

        except requests.exceptions.RequestException:
            if attempt == max_retries-1:
                raise
            timeout = 20 + attempt*5
            try:
                status_code = response.status_code
            except UnboundLocalError:
                status_code = "No"
            print(f"Something went wrong ({status_code} status code). Retrying in {timeout} seconds")
            time.sleep(timeout)
            continue

    response.encoding = 'utf-8'
    
    sitemap_str = response.text
    sitemap = ET.fromstring(sitemap_str)
    
    # clean up STUPID NAMESPACES
    for e in sitemap.iter():
        if "{" in e.tag:
            e.tag = e.tag.split("}", 1)[1]

    # parse metadata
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

def extract_theatre_data(html):
    soup = BeautifulSoup(html, "html.parser")

    try:
        return json.loads(soup.find("script", type="application/ld+json").text) # type: ignore
    except AttributeError:
        return None

def construct_progress_bar(i:int, total:int, width:int=20):
    ratio = i/total
    filled = int(width*ratio)
    return f"[{"="*(filled) + " "*(width-filled)}] {int(100*ratio)}% ({i}/{total})"

class SyncDatabase:
    def __init__(self):
        self.connection_pool = ConnectionPool(DATABASE_URL, kwargs={"row_factory": dict_row})
        
        with self._connect() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS last_updated (
                    table_name TEXT PRIMARY KEY,
                    timestamp TIMESTAMP
                );
            """)

    def __enter__(self):
        return self

    def __exit__(self, exc_type, exc, tb):
        self.connection_pool.close()

    def _connect(self):
        return self.connection_pool.connection()

    def run(self, force_update=False):
        print("Checking last updated...", end=" ")
        with self._connect() as conn:
            result = conn.execute("SELECT timestamp FROM last_updated WHERE table_name = %s", ("theatres",)).fetchall()
            self.last_updated = result[0]['timestamp'] if result else None
        print("Complete.")

        print("Loading sitemap...", end=" ")
        self.load_sitemap()
        self.last_checked = dt.now(UTC).replace(tzinfo=None)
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
        self.update_sql_database()

        print(f"Database update complete in {dt.now()-self.start_time}")  # noqa: DTZ005

    def load_sitemap(self):
        self.sitemap = get_sitemap()
        
    def is_out_of_date(self) -> bool:
        if self.last_updated is None:
            return True
        
        return (_str_to_date(self.sitemap["metadata"]["last_updated"]) > self.last_updated)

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
                theatre_data = extract_theatre_data(response.text)
                if theatre_data is not None:
                    self.theatres[url] = theatre_data

            print(construct_progress_bar(i+1, num_theatres), end="\r")

        print("\nTheatre loading complete.")

    def update_sql_database(self):
        rows = []

        if not hasattr(self, "theatres"):
            print("No scraped theatres.")
            return

        for theatre in self.theatres.values():
            address = theatre.get("address") or {}
            geo = theatre.get("geo") or {}

            rows.append((
                theatre.get("url"),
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

        with self._connect() as conn:  # noqa: SIM117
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
                """, ("theatres", self.last_checked))

    def repair_mojibake_in_urls(self):
        with self._connect() as conn:
            rows = conn.execute("SELECT url FROM theatres;").fetchall()

            print(type(rows))

            for row in rows:
                url = row["url"]
                
                try:
                    new_url = url.encode('latin-1').decode('utf-8')
                except (UnicodeEncodeError, UnicodeDecodeError):
                    continue

                if new_url == url:
                    continue

                print(f"{url} => {new_url}")
                
                conn.execute("UPDATE theatres SET url = %s WHERE url = %s;", (new_url, url))

if __name__ == "__main__":
    with SyncDatabase() as sync:

        # GET THEATRE FACETS ONLY
        # sync.get_theatre_facets()
        # sync.update_database()

        # sync.update_sql_database()

        sync.run()
