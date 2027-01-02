import { displayStatus, displayDebugData, displayResponse } from './utils/dataDisplay.js';
import { metersToMiles, calculateDistance } from './utils/infoProcessing.js';

const searchButton = document.getElementById('theatre-search-button');
const defaultTheatreSearchButtonText = searchButton.textContent;

export let lastSearch = null;

export function rerunLastSearch() {
    if (lastSearch) lastSearch();
}

const geolocationPositionErrorKeys = {
    1: "Location permission denied, check this site's permissions or your device's location access settings.",
    2: "Failed to determine location.",
    3: "Finding location took too long, please try again."
}

export async function getDistanceFromUser(lat, long) {
    return new Promise((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                const distance = Math.round(metersToMiles(calculateDistance(coords.latitude, coords.longitude, lat, long)*1000)*10)/10;
                resolve(distance)
            },
            (error) => { reject(error) }
        )
    })
}

export async function loadChainFilters() {
    const response = await fetch('/api/get-chains');
    const data = await response.json()

    console.log(data);

    const chainFilterDropdown = document.getElementById('filter-by-theatre-chain');

    Object.entries(data).forEach((entry) => {
        chainFilterDropdown.append(new Option(`${entry[0]} (${entry[1]})`, entry[0]))
    });

    return
}

export function startTheatreSearch() {
    searchButton.disabled = true;
    
    // scopeName = arguments.callee.caller? arguments.callee.caller.name : 'global'
    // alert(`search started`)

    return setTimeout(() => {
        searchButton.textContent = "Searching...";
    }, 300);
};

export function resetTheatreSearch(searchTimeout) {
    clearTimeout(searchTimeout)
    
    searchButton.disabled = false;
    searchButton.textContent = defaultTheatreSearchButtonText;
    
    // scopeName = arguments.callee.caller? arguments.callee.caller.name : 'global'
    // alert(`search reset`)

    return
}

export function updateSelectedTheatreDisplay() {
    const selectedTheatre = JSON.parse(localStorage.getItem('selectedTheatre'));
    
    document.getElementById('selected-theatre-message').innerHTML = 
    (selectedTheatre !== null) ? 
    `<b>Your Theatre:</b> <button onclick="populateTheatreSidebar('${selectedTheatre.url}')" class="selectable">${selectedTheatre.name} - ${selectedTheatre.city}, ${selectedTheatre.state}</button>`
    : 'No theatre selected yet.';

    const selectTheatreButton = document.getElementById("select-theatre-button");

    if (selectTheatreButton) {
        selectTheatreButton.textContent = "Theatre Selected";
        selectTheatreButton.disabled = true;
    }

    if (selectedTheatre === null) { document.getElementById('open-theatre-lookup-button').focus(); };
};

export async function populateTheatreSidebar(theatreURL) {
    const theatreSidebar = document.getElementById('infobar');
    
    const header = theatreSidebar.querySelector('header');
    const heading = header.querySelector('h2')
    
    const dataContainer = document.getElementById('infobar-body');
    const dataTemplate = theatreSidebar.querySelector('#theatre-info-template').content.cloneNode(true);
    const selectTheatreButton = dataTemplate.querySelector('#select-theatre-button');

    theatreSidebar.hidden = false;
    
    const response = await fetch(`/api/get-theatre-by-id?${new URLSearchParams({ theatreURL })}`);
    const theatre = await response.json();
    displayDebugData(theatre)
    
    dataContainer.innerHTML = '';

    heading.textContent = theatre.name;

    header.querySelector('#fandango-link').href = theatre.url;

    const distanceFromUserContainer = dataTemplate.querySelector('#distance-from-user');

    async function loadDistance() {
        let distance;
        
        try {
            distance = await getDistanceFromUser(theatre.latitude, theatre.longitude);
        } catch (error) {
            if (error instanceof GeolocationPositionError) {
                distanceFromUserContainer.textContent = geolocationPositionErrorKeys[error.code]
            }
        }
        distanceFromUserContainer.textContent = `${distance} mi`
    }

    navigator.permissions.query({ name: 'geolocation' }).then(async status => {
        if (status.state == 'granted') {
            loadDistance();
        } else if (status.state == 'prompt') {
            try {
                const requestLocationButton = document.createElement('button');
                requestLocationButton.type = 'button';
                requestLocationButton.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i> Request Location'
                
                requestLocationButton.onclick = async () => {
                    try {
                        loadDistance();
                    } catch (error) {
                        alert(error, error.message)
                    }
                }

                distanceFromUserContainer.append(requestLocationButton)
            } catch (error) {
                alert(error, error.message)
            }
        } else {
            distanceFromUserContainer.textContent = 'Location request denied, check site permissions';
        }
    })
    
    dataTemplate.querySelector('#theatre-chain').textContent = theatre.chain;

    const address = `${theatre.street}, ${theatre.city}, ${theatre.state}`;
    dataTemplate.querySelector('#address').textContent = address;

    const amenitiesContainer = dataTemplate.querySelector('#amenities');
    theatre.amenities.forEach((amenity) => {
        const listItem = document.createElement('li')
        listItem.textContent = amenity
        
        amenitiesContainer.append(listItem)
    })
    
    if (localStorage.getItem("selectedTheatre")!==null && JSON.parse(localStorage.getItem("selectedTheatre")).url === theatreURL) {
        selectTheatreButton.textContent = "Theatre Selected";
        selectTheatreButton.disabled = true;
    } else {
        selectTheatreButton.textContent = "Select This Theatre";
        selectTheatreButton.disabled = false;

        selectTheatreButton.onclick = () => {
            localStorage.setItem("selectedTheatre", JSON.stringify(theatre));
            updateSelectedTheatreDisplay();
        };
    }

    dataContainer.append(dataTemplate);

    theatreSidebar.querySelector('.close-button').focus()
};

export function displayTheatreResults(theatres, query=null) {
    // minimum ratio value that defines what results are matches
    const relevanceCutoff = 75;
    
    const theatreResults = document.getElementById('theatre-results');

    const heading = theatreResults.querySelector('h2');
    const distanceNote = document.getElementById('distance-note');
    const searchInput = document.getElementById('theatre-query-input');
    const resultsContainer = document.getElementById('theatre-list');

    document.getElementById("theatre-results").hidden = false;
    document.getElementById("location-results").hidden = true;
    
    if (query == 'current location') {
        heading.textContent = 'Theatre Results Near You:'
    } else {
        heading.textContent = `Theatre Results${(query !== null)? ` for '${query}'`: ''}:`
    }

    distanceNote.hidden = !theatres.some(t => t.distance_meters != null);

    if (!(query == null || query == 'current location')) {
        searchInput.value = query;
    }
    
    console.log(theatres)
    
    resultsContainer.innerHTML = theatres.map((theatre) =>     
            `<li><button class="selectable" onclick="populateTheatreSidebar('${theatre.url}');">
                <b>${theatre.name}</b>
                 - 
                ${theatre.city}, ${theatre.state}${theatre.distance_meters != null ? ` (${Math.round(metersToMiles(theatre.distance_meters) * 10)/10} mi)` : ""}
            </button></li>`
            
        ).join('');
    
    heading.focus()
}

export async function chooseCityDialog(cities) {
    const resultsContainer = document.getElementById('location-results');

    console.log(cities.length)
    
    if (!cities.length) {
        resultsContainer.innerHTML = "No matching cities, check for typos in your search term.";
        resultsContainer.hidden = false;
    } else {
        if (cities.length > 1) {
            const citiesHTML = cities.map((city) => 
                `<li>
                    <button class="selectable"
                    onclick="getTheatresByCoords(${city.latitude}, ${city.longitude}, '${city.name}')">${city.name}</button>
                </li>`
            ).join("")

            resultsContainer.innerHTML = `
                <p>Matching cities:</p>
                <ul>
                    ${citiesHTML}
                </ul>
            `

            resultsContainer.hidden = false;
        } else {
            await getTheatresByCoords(cities[0].latitude, cities[0].longitude, cities[0].name);
            return
        };
    };

    document.getElementById("theatre-results").hidden = true;

    return
};

export async function getClosestTheatres() {
    lastSearch = getClosestTheatres;
    
    navigator.geolocation.getCurrentPosition(
        ({ coords }) => {
            getTheatresByCoords(coords.latitude, coords.longitude, 'current location')
        },
        (error) => {
            const container = document.getElementById('location-results');
            container.textContent = geolocationPositionErrorKeys[error.code]
            container.hidden = false;
            document.getElementById('theatre-results').hidden = true;
        },
        {
            timeout: 100000
        }
    )
}

export async function lookupTheatres() {
    lastSearch = lookupTheatres;
    
    const query = document.getElementById('theatre-query-input').value;
    
    if (!query) return;
    
    const searchBy = document.getElementById('search-by-input').value;
    
    const implementedSearchFilters = {
        'city': lookupCity, 
        'zip': lookupZip,
        'name': lookupName
    }

    if (!(searchBy in implementedSearchFilters)) {
        alert("This search isn't implemented yet.")
        return;
    };

    let searchTimeout = startTheatreSearch();

    try {
        await implementedSearchFilters[searchBy](query);
    } finally {
        resetTheatreSearch(searchTimeout);
    };
};

export async function lookupCity(query) {
    const response = await fetch(`/api/lookup-city?${new URLSearchParams({ query })}`);
    const data = await response.json();

    displayResponse(response, data);

    await chooseCityDialog(data);

    return
};

export async function lookupZip(query) {
    const response = await fetch(`/api/lookup-zip?${new URLSearchParams({ query })}`);
    const data = await response.json();

    displayResponse(response, data);
    
    if (data) {
        const zip = data[0];
        
        getTheatresByCoords(parseFloat(zip.lat), parseFloat(zip.long), query);
    } else {
        const locationResults = document.getElementById('location-results');
        
        document.getElementById('theatre-results').hidden = true;
        
        locationResults.innerHTML = "<p>No matching zip codes. Check your search term for typos.</p>";
        locationResults.hidden = false;
    };

    return;
}

export async function lookupName(query) {
    const limit = document.getElementById('theatre-result-count').value;
    const theatreChains = document.getElementById('filter-by-theatre-chain').value.filter(Boolean);

    const response = await fetch(`/api/lookup-name?${
        new URLSearchParams([
            ...Object.entries({ query, limit }),
            ...theatreChains.map(chain => ['theatreChains', chain])
        ])
    }`);
    const data = await response.json()

    displayResponse(response, data);

    displayTheatreResults(data, query);

    return
};

export async function getTheatresByCoords(lat, long, query=null) {
    const limit = document.getElementById('theatre-result-count').value;
    const theatreChains = document.getElementById('filter-by-theatre-chain').value.filter(Boolean);
    
    console.log(lat, long);

    let loadingTimeout;

    if (query !== 'current location') {
        loadingTimeout = startTheatreSearch();
    }

    try {
        const response = await fetch(`/api/lookup-theatres-by-coords?${
            new URLSearchParams([
                ...Object.entries({ lat, long, limit }),
                ...theatreChains.map(chain => ['theatreChains', chain])
            ])
        }`);
        const data = await response.json();
    
        displayResponse(response, data);
        displayTheatreResults(data, query);
    } finally {
        if (query !== 'current location') resetTheatreSearch(loadingTimeout);
    };

    return
}