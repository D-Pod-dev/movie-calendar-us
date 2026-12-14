import { displayStatus, displayDebugData, displayResponse } from './utils/dataDisplay.js';

const searchButton = document.getElementById('theatre-search-button');
const defaultTheatreSearchButtonText = searchButton.textContent;

export function indicateSearching() {
    searchButton.disabled = true;
    
    return setTimeout(() => {
        searchButton.textContent = "Searching...";
    }, 300);
};

export function resetTheatreSearchButton() {
    searchButton.disabled = false;
    searchButton.textContent = defaultTheatreSearchButtonText;
}

export function updateSelectedTheatreDisplay() {
    const selectedTheatre = JSON.parse(localStorage.getItem('selectedTheatre'));
    
    document.getElementById('selected-theatre-message').innerHTML = 
    (selectedTheatre !== null) ? 
    `<b>Your Theatre:</b> <button onclick="populateTheatreSidebar('${selectedTheatre.url}')" class="selectable">${selectedTheatre.name} - ${selectedTheatre.address.addressLocality}</button>`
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
    
    const dataContainer = theatreSidebar.querySelector('section');
    const dataTemplate = theatreSidebar.querySelector('#theatre-info-template').content.cloneNode(true);
    const selectTheatreButton = dataTemplate.querySelector('#select-theatre-button');

    theatreSidebar.hidden = false;
    
    const response = await fetch(`/api/get-theatre-by-id?${new URLSearchParams({ theatreURL })}`);
    const theatre = await response.json();
    displayDebugData(theatre)
    
    dataContainer.innerHTML = '';
    heading.textContent = theatre.name;
    header.querySelector('#fandango-link').href = theatre.url;

    const address = `${theatre.address.streetAddress}, ${theatre.address.addressLocality}, ${theatre.address.addressRegion}`;
    dataTemplate.querySelector('#address').textContent = address;
    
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

function capitalCase(str) {
    return str.split(' ').map((word) => 
        word[0].toUpperCase() + word.slice(1).toLowerCase()
    ).join(' ');
}

export function displayTheatreResults(theatres) {
    // minimum ratio value that defines what results are matches
    const relevanceCutoff = 75;
    
    const resultsContainer = document.getElementById('theatre-list');

    document.getElementById("theatre-results").hidden = false;
    document.getElementById("location-results").hidden = true;
    
    // resultsContainer.innerHTML = theatres.map((theatre, index) =>     
    //         ( // if the first result's ratio is less than the relevance cutoff - no perfect matches
    //             (index === 0 && theatre.ratio <= relevanceCutoff) ?

    //             (`<p style='margin-left: 1rem;'>No perfect matches. `+
    //                 // make an element that will suggest changing search-by term and refocus to it on click
    //                 `(<span class="refocus" id="focus-search-by-input" tabindex="0"
    //                     onclick="document.getElementById('search-by-input').focus();"
    //                     >Maybe try changing the search filter?</span>)
    //                 </p>`
    //             )
                
    //             : ""
    //         )    
    //         +
    //         ( // dropdown containing non-matches rendered before first non-matching result
    //             (theatre.ratio <= relevanceCutoff && 
    //             (index === 0 || theatres[index-1].ratio > relevanceCutoff)) ?

    //             (`<details id='less-relevant-theatre-results'>
    //                 <summary>Less relevant results (${theatres.length-index}) - click to show/hide</summary>`
    //             )
                
    //             : ""
    //         )
    //         + // render theater result (this iterates through results, remember?)
    //         `<li><button class="selectable" onclick="populateTheatreSidebar('${theatre.url}');">
    //             <b>${theatre.name}</b>
    //              - 
    //             ${theatre.address.addressLocality}
    //         </button></li>`
    //         +
    //         ( // close less relevant results details if it's the last result AND there were imperfect matches
    //             (index === theatres.length-1 && theatre.ratio <= 60) ?
    //             "</details>"
    //             : ""
    //         )
    //     ).join('');

    resultsContainer.innerHTML = theatres.map((theatre, index) =>     
            `<li><button class="selectable" onclick="populateTheatreSidebar('${theatre.url}');">
                <b>${theatre.name}</b>
                 - 
                ${theatre.city}, ${theatre.state}
            </button></li>`
            
        ).join('');

        // make the search-by refocus keyboard accessible
        document.getElementById('focus-search-by-input')?.addEventListener('keydown', function(e) {
            if (e.key === "Enter") {
                this.click();
            };
        })
}

export function chooseCityDialog(cities) {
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
                    onclick="getTheatresByCoords(${city.latitude}, ${city.longitude})">${city.name}</button>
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
            getTheatresByCoords(cities[0].latitude, cities[0].longitude);
            return
        };
    }

    document.getElementById("theatre-results").hidden = true;
};

export async function lookupTheatres() {
    let query = document.getElementById('theatre-query-input').value;
    let searchBy = document.getElementById('search-by-input').value;

    if (searchBy !== "city") {
        alert("This search isn't implemented yet.")
        return
    }

    let loadingTimeout = indicateSearching();

    const cityResults = await lookupCity(query);

    console.log(cityResults)

    chooseCityDialog(cityResults);

    clearTimeout(loadingTimeout);
    resetTheatreSearchButton();
};

export async function lookupCity(query) {
    const response = await fetch(`/api/lookup-city?${new URLSearchParams({ query })}`);
    const data = await response.json();

    displayResponse(response, data);

    return data;
};

export async function getTheatresByCoords(lat, long) {
    let loadingTimeout = indicateSearching();
    let resultCount = document.getElementById('theatre-result-count').value;
    
    console.log(lat, long)

    const response = await fetch(`/api/lookup-theatres-by-coords?${new URLSearchParams({ lat, long, resultCount })}`); // line 199
    const data = await response.json();

    clearTimeout(loadingTimeout);
    resetTheatreSearchButton();

    displayResponse(response, data);
    displayTheatreResults(data);
}