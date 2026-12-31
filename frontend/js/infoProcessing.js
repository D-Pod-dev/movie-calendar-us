export function capitalCase(str) {
    return str.split(' ').map((word) => 
        word[0].toUpperCase() + word.slice(1).toLowerCase()
    ).join(' ');
}

export function metersToMiles(d) { return d * 0.000621371 };