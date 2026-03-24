// ===== Game State =====
const ROUNDS_PER_GAME = 5;
const MAX_POINTS_PER_ROUND = 5000;

let currentMode = 'world';
let currentRound = 0;
let totalScore = 0;
let roundLocations = [];
let guessMarker = null;
let guessMap = null;
let resultMap = null;
let roundResults = [];
let panelExpanded = false;

// ===== DOM Elements =====
const screens = {
    start: document.getElementById('start-screen'),
    game: document.getElementById('game-screen'),
    result: document.getElementById('result-screen'),
    final: document.getElementById('final-screen'),
};

// ===== Screen Management =====
function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[name].classList.add('active');
}

// ===== Utility =====
function shuffleArray(arr) {
    const shuffled = [...arr];
    for (let i = shuffled.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
}

function haversineDistance(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLng = (lng2 - lng1) * Math.PI / 180;
    const a = Math.sin(dLat / 2) ** 2 +
              Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
              Math.sin(dLng / 2) ** 2;
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function calculatePoints(distanceKm) {
    if (distanceKm < 1) return MAX_POINTS_PER_ROUND;
    // Exponential decay: closer = way more points
    return Math.round(MAX_POINTS_PER_ROUND * Math.exp(-distanceKm / 2000));
}

function formatDistance(km) {
    if (km < 1) return `${Math.round(km * 1000)} m`;
    if (km < 100) return `${km.toFixed(1)} km`;
    return `${Math.round(km)} km`;
}

// ===== Start Game =====
function startGame(mode) {
    currentMode = mode;
    currentRound = 0;
    totalScore = 0;
    roundResults = [];
    roundLocations = shuffleArray(LOCATIONS[mode]).slice(0, ROUNDS_PER_GAME);
    showScreen('game');
    initGuessMap();
    startRound();
}

// ===== Init Guess Map =====
function initGuessMap() {
    if (guessMap) {
        guessMap.remove();
        guessMap = null;
    }
    guessMarker = null;

    guessMap = L.map('guess-map', {
        center: [30, 0],
        zoom: 1,
        minZoom: 1,
        maxZoom: 18,
        zoomControl: false,
        attributionControl: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
    }).addTo(guessMap);

    L.control.zoom({ position: 'topright' }).addTo(guessMap);

    guessMap.on('click', function (e) {
        const { lat, lng } = e.latlng;
        if (guessMarker) {
            guessMarker.setLatLng([lat, lng]);
        } else {
            guessMarker = L.marker([lat, lng], {
                icon: L.divIcon({
                    className: 'guess-marker',
                    html: '<div style="width:16px;height:16px;background:#7b2ff7;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.5);"></div>',
                    iconSize: [16, 16],
                    iconAnchor: [8, 8],
                }),
            }).addTo(guessMap);
        }
        document.getElementById('guess-btn').disabled = false;
    });

    // Fix map rendering after panel toggle
    setTimeout(() => guessMap.invalidateSize(), 100);
}

// ===== Start Round =====
function startRound() {
    const loc = roundLocations[currentRound];
    document.getElementById('round-counter').textContent = `Round ${currentRound + 1}/${ROUNDS_PER_GAME}`;
    document.getElementById('total-score').textContent = `Score: ${totalScore.toLocaleString()}`;

    // Load Street View
    const iframe = document.getElementById('streetview');
    iframe.src = `https://www.google.com/maps/embed?pb=!4v0!6m8!1m7!1s!2m2!1d${loc.lat}!2d${loc.lng}!3f0!4f0!5f0.7820865974627469&maptype=streetview`;

    // Reset guess
    if (guessMarker) {
        guessMap.removeLayer(guessMarker);
        guessMarker = null;
    }
    document.getElementById('guess-btn').disabled = true;
    guessMap.setView([30, 0], 1);

    // Collapse panel
    const panel = document.getElementById('guess-panel');
    panel.classList.remove('expanded');
    panel.classList.add('collapsed');
    panelExpanded = false;
    setTimeout(() => guessMap.invalidateSize(), 300);
}

// ===== Submit Guess =====
function submitGuess() {
    if (!guessMarker) return;

    const loc = roundLocations[currentRound];
    const guessLatLng = guessMarker.getLatLng();
    const distance = haversineDistance(loc.lat, loc.lng, guessLatLng.lat, guessLatLng.lng);
    const points = calculatePoints(distance);

    totalScore += points;
    roundResults.push({ location: loc, distance, points, guess: guessLatLng });

    showResult(loc, guessLatLng, distance, points);
}

// ===== Show Result =====
function showResult(location, guess, distance, points) {
    showScreen('result');

    // Text
    let emoji, text;
    if (distance < 50) { emoji = '&#127881;'; text = 'Incroyable !'; }
    else if (distance < 300) { emoji = '&#128079;'; text = 'Bien joué !'; }
    else if (distance < 1000) { emoji = '&#128076;'; text = 'Pas mal !'; }
    else if (distance < 3000) { emoji = '&#129300;'; text = 'Peut mieux faire'; }
    else { emoji = '&#128517;'; text = 'Aïe...'; }

    document.getElementById('result-text').innerHTML = `${emoji} ${text}`;
    document.getElementById('result-distance').textContent =
        `${location.name}, ${location.country} — ${formatDistance(distance)}`;
    document.getElementById('result-points').textContent = `+${points.toLocaleString()} points`;

    document.getElementById('next-btn').textContent =
        currentRound >= ROUNDS_PER_GAME - 1 ? 'Voir le résultat final' : 'Suivant';

    // Result map
    if (resultMap) {
        resultMap.remove();
        resultMap = null;
    }

    resultMap = L.map('result-map', {
        zoomControl: true,
        attributionControl: false,
    });

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
        maxZoom: 19,
    }).addTo(resultMap);

    // Markers
    const actualIcon = L.divIcon({
        className: '',
        html: '<div style="width:20px;height:20px;background:#00d2ff;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.5);"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
    });

    const guessIcon = L.divIcon({
        className: '',
        html: '<div style="width:20px;height:20px;background:#7b2ff7;border:3px solid #fff;border-radius:50%;box-shadow:0 2px 8px rgba(0,0,0,0.5);"></div>',
        iconSize: [20, 20],
        iconAnchor: [10, 10],
    });

    L.marker([location.lat, location.lng], { icon: actualIcon })
        .addTo(resultMap)
        .bindPopup(`<b>${location.name}</b>`);

    L.marker([guess.lat, guess.lng], { icon: guessIcon })
        .addTo(resultMap)
        .bindPopup('Votre réponse');

    // Line between
    L.polyline([
        [location.lat, location.lng],
        [guess.lat, guess.lng]
    ], { color: '#7b2ff7', weight: 2, dashArray: '8, 8' }).addTo(resultMap);

    // Fit bounds
    const bounds = L.latLngBounds([
        [location.lat, location.lng],
        [guess.lat, guess.lng]
    ]);
    resultMap.fitBounds(bounds, { padding: [60, 60], maxZoom: 12 });
}

// ===== Next Round =====
function nextRound() {
    currentRound++;
    if (currentRound >= ROUNDS_PER_GAME) {
        showFinalScreen();
    } else {
        showScreen('game');
        initGuessMap();
        startRound();
    }
}

// ===== Final Screen =====
function showFinalScreen() {
    showScreen('final');

    document.getElementById('final-score-value').textContent = totalScore.toLocaleString();

    // Stars
    const maxTotal = MAX_POINTS_PER_ROUND * ROUNDS_PER_GAME;
    const ratio = totalScore / maxTotal;
    let stars = 0;
    if (ratio >= 0.9) stars = 5;
    else if (ratio >= 0.7) stars = 4;
    else if (ratio >= 0.5) stars = 3;
    else if (ratio >= 0.3) stars = 2;
    else if (ratio >= 0.1) stars = 1;

    document.getElementById('final-stars').innerHTML =
        '<span style="color:#FFD700;">&#9733;</span>'.repeat(stars) +
        '<span style="color:#333;">&#9733;</span>'.repeat(5 - stars);

    // Summary
    const summaryEl = document.getElementById('round-summary');
    summaryEl.innerHTML = roundResults.map((r, i) => `
        <div class="summary-row">
            <span class="location-name">R${i + 1}. ${r.location.name}</span>
            <span class="row-distance">${formatDistance(r.distance)}</span>
            <span class="row-score">${r.points.toLocaleString()} pts</span>
        </div>
    `).join('');
}

// ===== Event Listeners =====
document.querySelectorAll('.mode-card').forEach(card => {
    card.addEventListener('click', () => {
        startGame(card.dataset.mode);
    });
});

document.getElementById('guess-btn').addEventListener('click', submitGuess);
document.getElementById('next-btn').addEventListener('click', nextRound);
document.getElementById('play-again-btn').addEventListener('click', () => showScreen('start'));

document.getElementById('panel-toggle').addEventListener('click', () => {
    const panel = document.getElementById('guess-panel');
    panelExpanded = !panelExpanded;
    panel.classList.toggle('expanded', panelExpanded);
    panel.classList.toggle('collapsed', !panelExpanded);
    document.getElementById('toggle-arrow').innerHTML = panelExpanded ? '&#9660;' : '&#9650;';
    setTimeout(() => guessMap.invalidateSize(), 300);
});
