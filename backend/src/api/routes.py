from fastapi import APIRouter
from fastapi.exceptions import HTTPException
from src.theatre_lookup.lookup_theatres import (
    city_search,
    get_theatre,
    lookup_theatres_by_coords,
    name_search,
    zip_search,
)

router = APIRouter()

"""
@router.get("/api/theatre-lookup")
async def theatre_lookup(query:str, searchBy:str, resultCount:int = 10):
    try:
        if not isinstance(resultCount, int):
            resultCount = 10
        return lookup_theatres(query, searchBy, resultCount)
    except HTTPError as e:
        raise HTTPException(
            status_code=e.response.status_code, # type: ignore
            detail=str(e)
        )
    except Exception as e:  # noqa: BLE001
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
"""

@router.get("/api/lookup-city")
async def _lookup_city(query:str):
    try:
        return city_search(query)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@router.get("/api/lookup-zip")
async def _lookup_zip(query:str):
    try:
        return zip_search(query)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@router.get("/api/lookup-name")
async def _lookup_name(query:str, limit:int = 10):
    try:
        return name_search(query, limit)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@router.get("/api/lookup-theatres-by-coords")
async def _lookup_theatres_by_coords(lat:float, long:float, limit:int):
    try:
        return lookup_theatres_by_coords(lat, long, limit)
    except Exception as e: # noqa
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )

@router.get("/api/get-theatre-by-id")
async def _get_theatre_by_url(theatreURL):
    try:
        return get_theatre(theatreURL)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(
            status_code=500,
            detail=str(e)
        )
