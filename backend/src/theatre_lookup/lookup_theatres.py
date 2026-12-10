import json
import os
import xml.etree.ElementTree as ET
from pathlib import Path
from xml.dom import minidom

from dotenv import load_dotenv
from psycopg_pool import ConnectionPool
from rapidfuzz import fuzz

load_dotenv()

DATABASE_URL = os.environ['DATABASE_URL']

pool: ConnectionPool | None = None

def open_pool():
    global pool
    pool = ConnectionPool(DATABASE_URL, open=True)

def close_pool():
    if pool is not None:
        pool.close()


json_path = Path(__file__).parent / "fandango_theatres.json"

with open(json_path) as db:
    theatres_database = json.load(db)
    theatres_list = theatres_database["theatres"]

def print_xml(xml):
    if type(xml) == str:
        print(minidom.parseString(xml).toprettyxml(indent=" "*4))
    elif type(xml) == ET.Element:
        ET.dump(xml)
        # print(minidom.parseString(ET.tostring(xml, encoding="unicode")).toprettyxml(indent=" "*2))

def city_search(city):
    pass

def new_theatre_lookup(latitued, longitude):
    pass

def lookup_theatres(query: str, search_by:str = "city", count: int = 10):
    if search_by == "city":
        get_field = lambda t: t["address"]["addressLocality"]
    else:
        get_field = lambda t: t[search_by]

    matches = sorted(
        ({
            "ratio": fuzz.token_set_ratio(query.lower(),
            get_field(theatres_list[theatre_url]).lower()), 
            **theatres_list[theatre_url],
            "url": theatre_url
        } for theatre_url in theatres_list),

        key=lambda theatre: theatre["ratio"],
        reverse=True
    )

    return matches[:count]

def get_theatre(theatre_url):
    try:
        return {**theatres_list[theatre_url], "url": theatre_url}
    except KeyError:
        return None

if __name__ == "__main__":
    print(json.dumps(lookup_theatres("Seattle"), indent=4))