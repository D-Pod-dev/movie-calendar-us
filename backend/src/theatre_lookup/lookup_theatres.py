import json
import os
from pathlib import Path

import zipcodes
from dotenv import load_dotenv
from psycopg_pool import ConnectionPool
from rapidfuzz import fuzz, process, utils

# DATABASE

load_dotenv()

DATABASE_URL = os.environ['DATABASE_URL']

pool: ConnectionPool | None = None

def open_pool():
    global pool
    pool = ConnectionPool(DATABASE_URL, open=True)

def close_pool():
    if pool is not None:
        pool.close()

# JSON FILE

json_path = Path(__file__).parent / "fandango_theatres.json"

with open(json_path) as db:
    theatres_database = json.load(db)
    theatres_list = theatres_database["theatres"]

# NEW LOOKUP

cities = {}

def get_cities():
    for code in zipcodes.list_all():
        if not all([
            code['zip_code_type'] == 'STANDARD',
            code['active'],
            code['lat'] and code['long']
        ]):
            continue

        city_name = f"{code['city']}, {code['state']}"
        if city_name not in cities:
            cities[city_name] = []

        cities[city_name].append(code)

    for city, codes in cities.items():
        avg_coords = {
            'lat': sum([float(code['lat']) for code in codes])/len(codes),
            'long': sum([float(code['long']) for code in codes])/len(codes)
        }

        cities[city] = avg_coords

def city_search(search_term):
    results = process.extract(
        query=search_term,
        choices=list(cities),
        scorer=fuzz.WRatio,
        processor=utils.default_process,
        limit=10,
        score_cutoff=80
    )

    return results

def new_theatre_lookup(latitude, longitude):
    pass

# LEGACY LOOKUP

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

get_cities()

if __name__ == "__main__":
    while True:
        search_term = input("Search for a city (Enter to quit): ")

        if search_term == "":
            break

        print(city_search(search_term))