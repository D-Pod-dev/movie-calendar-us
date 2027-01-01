import { 
    lookupTheatres, 
    getClosestTheatres,
    rerunLastSearch,
    populateTheatreSidebar, 
    updateSelectedTheatreDisplay, 
    getTheatresByCoords, 
    loadChainFilters,
} from './theatreLookup.js';
import { displayStatus, displayDebugData } from './utils/dataDisplay.js';
import { Resizable } from './utils/resizable.js';
import { showModal, closeModals } from './utils/modal.js';
import { MultiSelect, initMultiselects } from './utils/searchableMultiselect.js';

// add imported functions to window (make callable from index.html)
window.lookupTheatres = lookupTheatres;
window.getClosestTheatres = getClosestTheatres;
window.rerunLastSearch = rerunLastSearch;
window.populateTheatreSidebar = populateTheatreSidebar;
window.displayDebugData = displayDebugData;
window.closeModals = closeModals;
window.getTheatresByCoords = getTheatresByCoords;

// make enter key submit search
document.getElementById('theatre-query-input').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') {
        lookupTheatres();
    };
});

// MAKE DEBUG PANEL RESIZABLE
const debugPanel = document.getElementById('debug-panel');
const dropdown = document.querySelector('.code-dropdown');
const panelDimensions = debugPanel.getBoundingClientRect();

const panelResizable = new Resizable(debugPanel, 
    {
        isResizable: false, 
        minWidth: panelDimensions.width,
        minHeight: panelDimensions.height + 30,
        fitToWindow: true
    });

dropdown.addEventListener('toggle', () => {
    // console.log('dropdown toggled');
    
    if (dropdown.open) {
        panelResizable.enable();
    } else {
        panelResizable.disable();
        panelResizable.fitContent();
    };
});

// 
document.querySelector('main').style.paddingBottom = `${panelDimensions.height}px`

updateSelectedTheatreDisplay();

// open domain warning modal
if (localStorage.getItem("hideDomainWarning") !== "true" && window.location.hostname !== 'movie-calendar-us.vercel.app') {
    showModal('domain-warning');
};

await loadChainFilters();
initMultiselects();