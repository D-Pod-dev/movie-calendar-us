import json
import os
from pathlib import Path

import zipcodes
from dotenv import load_dotenv
from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool
from rapidfuzz import fuzz, process, utils

# DATABASE

load_dotenv()

DATABASE_URL = os.environ['DATABASE_URL']

pool: ConnectionPool | None = None

def open_pool():
    global pool
    pool = ConnectionPool(DATABASE_URL, check=ConnectionPool.check_connection)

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

def city_search(search_term, limit=10):
    results = process.extract(
        query=search_term,
        choices=list(cities),
        scorer=fuzz.WRatio,
        processor=utils.default_process,
        limit=limit,
        score_cutoff=85
    )

    results = [
        {
            "name": result[0],
            "latitude": cities[result[0]]['lat'],
            "longitude": cities[result[0]]['long'],
            "score": result[1]
        } for result in results]

    for result in results:
        if result['score'] == 100:
            return [result]
    
    return results

def zip_search(zip_code):
    try:
        return zipcodes.matching(zip_code)
    except ValueError:
        return None

def name_search(name, limit=10):
    score_cutoff = 0.3

    with pool.connection() as conn: # type: ignore
        conn.row_factory = dict_row # type: ignore

        res = conn.execute("""
            SELECT *, similarity(name, %(name)s) AS score
            FROM theatres
            WHERE similarity(name, %(name)s) > %(score_cutoff)s
            ORDER BY similarity(name, %(name)s) DESC
            LIMIT %(limit)s;
        """,
        {
            "name": name,
            "limit": limit,
            "score_cutoff": score_cutoff
        }
        ).fetchall()

    return res

def lookup_theatres_by_coords(latitude: float, longitude: float, count:int=10):
    with pool.connection() as conn: # type: ignore
        conn.row_factory = dict_row # type: ignore

        res = conn.execute("""
            SELECT *,
            ST_Distance(
                ST_SetSRID(ST_Makepoint(longitude, latitude), 4326)::geography,
                ST_SetSRID(ST_Makepoint(%s, %s), 4326)::geography
            ) as distance_meters
            FROM theatres
            ORDER BY distance_meters ASC
            LIMIT %s;
        """, (longitude, latitude, count)).fetchall()

        return [{field: t[field] for field in ['name', 'url', 'city', 'state', 'distance_meters']} for t in res] # type: ignore

"""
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
"""

def get_theatre(theatre_url):
    try:
        return {**theatres_list[theatre_url], "url": theatre_url}
    except KeyError:
        return None

get_cities()

if __name__ == "__main__":
    open_pool()

    while True:
        search_term = input("\nSearch for a theatre name (Enter to quit): ")

        if search_term == "":
            break

        results = name_search(search_term)

        for result in results:
            print(f"{result['name']}: {result['score']}") # type: ignore

    close_pool()