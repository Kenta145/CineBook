


let state = { movies: [], currentUser: null, currentAgency: null };

document.addEventListener('DOMContentLoaded', init);

async function init() {
    await loadSession();
    updateUIs();
    setupEventListeners();
    await renderPage('home');
}

// Anything typed by a user or agency must go through this before it is put in the page.
function esc(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

function rupees(amount) {
    return `₹${Number(amount).toFixed(2)}`;
}

function posterUrl(movie) {
    if (movie.poster_url) return esc(movie.poster_url);
    const title = esc(movie.title || movie.movie_title);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="600"><rect width="400" height="600" fill="#2b2b33"/><text x="200" y="300" fill="#fff" font-family="sans-serif" font-size="28" text-anchor="middle" textLength="${Math.min(340, title.length * 16)}" lengthAdjust="spacingAndGlyphs">${title}</text></svg>`;
    return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

async function apiFetch(endpoint, options = {}) {
    if (options.body) options.headers = { 'Content-Type': 'application/json', ...options.headers };
    const response = await fetch(endpoint, options);
    const result = await response.json().catch(() => ({}));
    if (response.status === 401 && (state.currentUser || state.currentAgency)) {
        // The login ended on the server, so stop showing the person as logged in.
        state.currentUser = null;
        state.currentAgency = null;
        updateUIs();
    }
    if (!response.ok) throw new Error(result.error || `Request failed with status ${response.status}`);
    return result;
}

async function loadSession() {
    try {
        const session = await apiFetch('/session');
        state.currentUser = session.user;
        state.currentAgency = session.agency;
    } catch (error) { console.error('Could not check who is logged in:', error); }
}

function updateUIs() {
    const navLinks = document.getElementById('navLinks');
    let navHTML = '';
    if (state.currentAgency) {
        navHTML = `
            <li><a href="#" data-page="agencyDashboard">Dashboard</a></li>
            <li><a href="#" data-page="manageTheaters">Theaters</a></li>
            <li><a href="#" data-page="manageMovies">Movies</a></li>
            <li><a href="#" data-page="manageScreenings">Screenings</a></li>
            <li><a href="#" data-page="checkTickets">Check Tickets</a></li>
            <li><a href="#" data-page="logout">Logout (${esc(state.currentAgency.name)})</a></li>
        `;
    } else {
        navHTML = `
            <li><a href="#" data-page="home">Home</a></li>
            ${state.currentUser ? `<li><a href="#" data-page="bookings">My Bookings</a></li>` : ''}
            ${state.currentUser ? `<li><a href="#" data-page="logout">Logout (${esc(state.currentUser.name)})</a></li>` : `<li><a href="#" data-action="openAuthModal">Login / Register</a></li>`}
        `;
    }
    navLinks.innerHTML = navHTML;
    updateActiveNav(document.body.dataset.currentPage || 'home');
}

function setupEventListeners() {
    document.body.addEventListener('click', e => {
        const pageLink = e.target.closest('[data-page]');
        const actionBtn = e.target.closest('[data-action]');
        const movieCard = e.target.closest('[data-movie-id]');
        if (pageLink) {
            e.preventDefault();
            const page = pageLink.dataset.page;
            if (page === 'logout') handleLogout();
            else renderPage(page);
        }
        if (actionBtn) {
            e.preventDefault();
            const actions = { openAuthModal: renderAuthModal, cancelBooking, deleteTheater, deleteMovieFromAgency, deleteScreening, openTicket: renderTicketPage, manageScreens: renderScreensModal };
            actions[actionBtn.dataset.action]?.(actionBtn.dataset.id);
        }
        if (movieCard) {
            renderMovieDetailsPage(movieCard.dataset.movieId);
        }
    });

    document.getElementById('universalModal').addEventListener('click', e => {
        if (e.target.id === 'universalModal' || e.target.closest('.close-button')) {
            document.getElementById('universalModal').style.display = 'none';
        }
    });
    
    document.getElementById('citySelectHeader').addEventListener('change', async (e) => {
        localStorage.setItem('selectedCityId', e.target.value);
        if (document.body.dataset.currentPage === 'home' || !document.body.dataset.currentPage) {
            await renderHomePage();
        }
    });
}

async function renderPage(page) {
    document.body.dataset.currentPage = page;
    updateActiveNav(page);
    const mainContent = document.getElementById('mainContent');
    mainContent.innerHTML = '<h1>Loading...</h1>';
    const pageRenderers = {
        'home': renderHomePage,
        'movies': renderHomePage,
        'bookings': renderBookingsPage,
        'agencyDashboard': renderAgencyDashboard,
        'manageTheaters': renderManageTheatersPage,
        'manageMovies': renderManageMoviesPage,
        'manageScreenings': renderManageScreeningsPage,
        'checkTickets': renderCheckTicketsPage,
    };
    const renderer = pageRenderers[page] || renderHomePage;
    await renderer();
    window.scrollTo(0, 0);
}

function updateActiveNav(currentPage) {
    document.querySelectorAll('#navLinks a').forEach(link => {
        link.classList.toggle('active', link.dataset.page === currentPage);
    });
}

function showModal(title, content) {
    const modal = document.getElementById('universalModal');
    const modalContent = document.getElementById('modalContent');
    modalContent.innerHTML = `<div class="modal-header"><h2 class="section-title">${esc(title)}</h2><span class="close-button">&times;</span></div><div class="modal-body">${content}</div><div class="message-area"></div>`;
    modal.style.display = 'flex';
}

function showMessageInModal(text, type = 'error') {
    const messageArea = document.querySelector('#universalModal .message-area');
    if (messageArea) messageArea.innerHTML = `<p class="${type}-message">${esc(text)}</p>`;
}

function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    const hours = String(date.getHours()).padStart(2, '0');
    const minutes = String(date.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}`;
}

// --- Authentication ---
async function handleLogout() {
    try {
        await apiFetch('/logout', { method: 'POST' });
    } catch (error) { alert(`Could not log out: ${error.message}`); return; }
    state.currentUser = null;
    state.currentAgency = null;
    updateUIs();
    renderPage('home');
}

function renderAuthModal() {
    const content = `
        <div class="auth-toggle-container">
            <button class="auth-toggle-btn active" data-auth-type="user">User</button>
            <button class="auth-toggle-btn" data-auth-type="agency">Agency</button>
        </div>
        <div id="forms-inner-wrapper"></div>
    `;
    showModal("Welcome", content);
    renderLoginRegisterForms('user');
    document.querySelector('#universalModal .modal-body').addEventListener('click', e => {
        const authTypeBtn = e.target.closest('[data-auth-type]');
        if (authTypeBtn) {
            document.querySelector('.auth-toggle-container').classList.toggle('slide-right', authTypeBtn.dataset.authType === 'agency');
            document.querySelectorAll('.auth-toggle-btn').forEach(b => b.classList.remove('active'));
            authTypeBtn.classList.add('active');
            renderLoginRegisterForms(authTypeBtn.dataset.authType);
        }
        const authModeBtn = e.target.closest('[data-auth-mode]');
        if (authModeBtn) {
            toggleAuthMode(authModeBtn.dataset.authMode);
        }
    });
}
function renderLoginRegisterForms(authType, mode = 'login') {
    const wrapper = document.getElementById('forms-inner-wrapper');
    if (!wrapper) return;
    const isUser = authType === 'user';
    wrapper.innerHTML = `
        <div class="auth-mode-toggle">
            <button class="auth-mode-btn" data-auth-mode="login">Login</button>
            <button class="auth-mode-btn" data-auth-mode="register">Register</button>
        </div>
        <div id="login-form-container">
             <form id="login-form">
                <div class="form-group"><label>${isUser ? 'Username or Email' : 'Agency Name or Email'}</label><input type="text" name="email_or_username" required></div>
                <div class="form-group"><label>Password</label><input type="password" name="password" required></div>
                <button type="submit" class="btn" style="width:100%">Login</button>
            </form>
        </div>
        <div id="register-form-container">
            <form id="register-form">
                <div class="form-group"><label>${isUser ? 'Username' : 'Agency Name'}</label><input type="text" name="name" required></div>
                <div class="form-group"><label>Email</label><input type="email" name="email" required></div>
                <div class="form-group"><label>Password</label><input type="password" name="password" minlength="8" placeholder="At least 8 characters" required></div>
                <button type="submit" class="btn" style="width:100%">Register</button>
            </form>
        </div>`;
    wrapper.querySelector('#login-form').onsubmit = (e) => handleAuthSubmit(e, authType, 'login');
    wrapper.querySelector('#register-form').onsubmit = (e) => handleAuthSubmit(e, authType, 'register');
    toggleAuthMode(mode);
}
function toggleAuthMode(mode) {
    const isLogin = mode === 'login';
    document.querySelectorAll('.auth-mode-btn').forEach(b => b.classList.remove('active'));
    document.querySelector(`.auth-mode-btn[data-auth-mode="${mode}"]`)?.classList.add('active');
    const container = document.querySelector('.auth-mode-toggle');
    if (container) container.classList.toggle('slide-right', !isLogin);
    document.getElementById('login-form-container').style.display = isLogin ? 'block' : 'none';
    document.getElementById('register-form-container').style.display = !isLogin ? 'block' : 'none';
}
async function handleAuthSubmit(event, authType, authMode) {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());
    const endpoint = `/${authType}/${authMode}`;
    try {
        let payload = {};
        if (authType === 'user' && authMode === 'register') {
            payload = { username: data.name, email: data.email, password: data.password };
        } else if (authMode === 'login') {
            payload = { email_or_username: data.email_or_username, password: data.password };
        } else {
            payload = data;
        }
        const result = await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(payload) });
        if (authMode === 'login') {
            if (authType === 'user') {
                state.currentUser = { id: result.user_id, name: result.username };
                state.currentAgency = null;
            } else {
                state.currentAgency = { id: result.agency_id, name: result.agency_name };
                state.currentUser = null;
            }
            document.getElementById('universalModal').style.display = 'none';
            updateUIs();
            await renderPage(authType === 'user' ? 'home' : 'agencyDashboard');
        } else {
            renderLoginRegisterForms(authType, 'login');
            showMessageInModal('Registration successful! Please login.', 'success');
        }
    } catch (error) { showMessageInModal(error.message); }
}

// --- User-Facing Pages ---
async function renderHomePage() {
    document.getElementById('mainContent').innerHTML = `<h1 class="section-title">Now Showing</h1><div class="movies-grid" id="moviesGrid"></div>`;
    await populateCityDropdown('citySelectHeader');
    await fetchMoviesAndRender(localStorage.getItem('selectedCityId'));
}
async function fetchMoviesAndRender(cityId) {
    const moviesGrid = document.getElementById('moviesGrid');
    moviesGrid.innerHTML = Array.from({ length: 8 }).map(renderSkeletonMovieCard).join(''); // Show 8 skeleton cards

    try {
        const endpoint = cityId ? `/movies/by_city/${cityId}` : '/movies?showing=1';
        const movies = await apiFetch(endpoint);
        state.movies = movies;
        if (movies.length === 0) {
            moviesGrid.innerHTML = `<p>No movies found for this location.</p>`;
            return;
        }
        moviesGrid.innerHTML = movies.map(movie => `
            <div class="movie-card" data-movie-id="${movie.movie_id}">
                <img src="${posterUrl(movie)}" alt="${esc(movie.title)}" class="movie-poster">
                <div class="movie-card-overlay">
                    <h3 class="movie-title">${esc(movie.title)}</h3>
                    <p class="movie-genre">${esc(movie.genre || 'N/A')}</p>
                    <button class="btn btn-secondary">View Details</button>
                </div>
            </div>`).join('');
    } catch (error) {
        moviesGrid.innerHTML = `<p class="error-message">Error: ${esc(error.message)}</p>`;
    }
}

function renderSkeletonMovieCard() {
    return `
        <div class="movie-card skeleton">
            <div class="skeleton-poster"></div>
            <div class="skeleton-info">
                <div class="skeleton-title"></div>
                <div class="skeleton-genre"></div>
            </div>
        </div>
    `;
}

async function populateCityDropdown(selectId) {
    const citySelect = document.getElementById(selectId);
    if (!citySelect) return;
    try {
        const cities = await apiFetch('/cities');
        citySelect.innerHTML = '<option value="" style="color: var(--text-secondary); background-color: var(--dark-bg);">All Cities</option>' + cities.map(city => `<option value="${city.city_id}" style="color: var(--primary-color); background-color: var(--dark-bg);">${esc(city.name)}</option>`).join('');
        const storedCityId = localStorage.getItem('selectedCityId');
        if (storedCityId) citySelect.value = storedCityId;
    } catch (error) { console.error("Error populating cities:", error); }
}
async function renderMovieDetailsPage(movieId) {
    const mainContent = document.getElementById('mainContent');
    mainContent.innerHTML = `<h1>Loading...</h1>`;
    const cityId = localStorage.getItem('selectedCityId');
    let movie;
    try {
        movie = await apiFetch(`/movies/${movieId}${cityId ? `?city_id=${cityId}` : ''}`);
    } catch (error) {
        mainContent.innerHTML = `<p class="error-message">${esc(error.message)}</p>`;
        return;
    }
    let startingPrice = "N/A";
    if (movie.screenings && movie.screenings.length > 0) {
        startingPrice = rupees(Math.min(...movie.screenings.map(s => parseFloat(s.price))));
    }

    const screeningsByDate = (movie.screenings || []).reduce((acc, screening) => {
        const date = new Date(screening.start_time).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
        if (!acc[date]) {
            acc[date] = {};
        }
        const theater = `${screening.theater_name}, ${screening.city_name}`;
        if (!acc[date][theater]) {
            acc[date][theater] = [];
        }
        acc[date][theater].push(screening);
        return acc;
    }, {});

    mainContent.innerHTML = `
        <div class="movie-detail-container">
            <div class="back-link"><button class="btn btn-secondary" data-page="home"><i class="fas fa-arrow-left"></i> Back to Movies</button></div>
            <div class="movie-detail-layout">
                <div class="movie-detail-left">
                    <img src="${posterUrl(movie)}" alt="${esc(movie.title)}" class="movie-detail-poster">
                </div>
                <div class="movie-detail-right">
                    <div class="movie-detail-info">
                        <h1>${esc(movie.title)}</h1>
                        <div class="movie-badges">
                            <span class="badge"><i class="fas fa-clock"></i> ${movie.duration_minutes || 'N/A'} min</span>
                            <span class="badge"><i class="fas fa-tag"></i> ${esc(movie.genre || 'N/A')}</span>
                            <span class="badge"><i class="fas fa-rupee-sign"></i> Starts from ${startingPrice}</span>
                        </div>
                        <p class="movie-description">${esc(movie.description) || 'No description available.'}</p>
                    </div>
                    <div class="showtimes-section">
                        <h2>Select Showtime</h2>
                        <div class="showtimes-grid" id="showtimes-grid">
                            ${Object.keys(screeningsByDate).length > 0 ? Object.entries(screeningsByDate).map(([date, theaters]) => `
                                <div class="showtime-date-group">
                                    <h3>${date}</h3>
                                    ${Object.entries(theaters).map(([theater, screenings]) => `
                                        <div class="showtime-theater-group">
                                            <h4>${esc(theater)}</h4>
                                            <div class="showtime-buttons">
                                                ${screenings.map(s => `
                                                    <button class="showtime-btn" data-screening-id="${s.screening_id}">
                                                        ${new Date(s.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                                    </button>
                                                `).join('')}
                                            </div>
                                        </div>
                                    `).join('')}
                                </div>
                            `).join('') : '<p>No showtimes available for this movie.</p>'}
                        </div>
                    </div>
                    <div style="text-align: center; margin-top: 2rem;"><button id="proceed-to-seats-btn" class="btn" disabled>Select Seats</button></div>
                </div>
            </div>
        </div>
    `;

    let selectedShowtime = null;
    mainContent.querySelectorAll('.showtime-btn').forEach(btn => {
        btn.onclick = () => {
            mainContent.querySelectorAll('.showtime-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const show = movie.screenings.find(s => s.screening_id == btn.dataset.screeningId);
            selectedShowtime = { id: show.screening_id, time: show.start_time, price: parseFloat(show.price), theaterName: show.theater_name, capacity: show.capacity };
            document.getElementById('proceed-to-seats-btn').disabled = false;
        };
    });
    document.getElementById('proceed-to-seats-btn').onclick = () => {
        if (!state.currentUser) { renderAuthModal(); return; }
        if (!selectedShowtime) { alert('Please select a showtime.'); return; }
        renderSeatSelection(movie, selectedShowtime);
    };
}
// Rows of ten: A1-A10 ... Z1-Z10, AA1 ... The server checks seats with the same
// layout (backend/cinebook/seats.py).
function seatLabel(index) {
    let letters = '';
    for (let row = Math.floor(index / 10) + 1; row > 0; row = Math.floor((row - 1) / 26)) {
        letters = String.fromCharCode(65 + (row - 1) % 26) + letters;
    }
    return `${letters}${index % 10 + 1}`;
}

async function renderSeatSelection(movie, showtime) {
    const mainContent = document.getElementById('mainContent');
    mainContent.innerHTML = `<h1>Loading seats...</h1>`;
    let taken;
    try {
        taken = await apiFetch(`/screenings/${showtime.id}/seats`);
    } catch (error) {
        mainContent.innerHTML = `<p class="error-message">Error loading seats: ${esc(error.message)}</p>`;
        return;
    }
    const unavailable = new Set([...taken.booked, ...taken.held]);
    const selected = new Set(taken.yours); // seats still held from a moment ago

    mainContent.innerHTML = `
        <div class="seat-selection-container">
            <div class="back-link"><button class="btn btn-secondary" data-movie-id="${movie.movie_id}"><i class="fas fa-arrow-left"></i> Back</button></div>
            <h2 class="section-title">${esc(movie.title)} - ${formatDate(showtime.time)}</h2>
            <div class="screen-view">
                <div class="screen"></div>
            </div>
            <div id="seats-container" class="seats-grid"></div>
            <div class="seat-legend">
                <div class="legend-item"><div class="seat available"></div><span>Available</span></div>
                <div class="legend-item"><div class="seat selected"></div><span>Selected</span></div>
                <div class="legend-item"><div class="seat booked"></div><span>Taken</span></div>
            </div>
            <div class="booking-summary">
                <div class="summary-item">
                    <span>Selected Seats:</span>
                    <span id="selectedSeatsDisplay"></span>
                </div>
                <div class="summary-item">
                    <span>Total Amount:</span>
                    <span id="totalAmount"></span>
                </div>
                <button id="hold-seats-btn" class="btn" style="width: 100%; margin-top: 1rem;">Continue</button>
            </div>
        </div>`;

    const showSummary = () => {
        document.getElementById('selectedSeatsDisplay').textContent = [...selected].join(', ') || 'None';
        document.getElementById('totalAmount').textContent = rupees(selected.size * showtime.price);
    };
    const seatsContainer = document.getElementById('seats-container');
    for (let first = 0; first < showtime.capacity; first += 10) {
        const row = document.createElement('div');
        row.classList.add('seat-row');
        for (let s = 1; s <= Math.min(10, showtime.capacity - first); s++) {
            const seat = document.createElement('div');
            const seatNumber = seatLabel(first + s - 1);
            seat.classList.add('seat', unavailable.has(seatNumber) ? 'booked' : 'available');
            seat.classList.toggle('selected', selected.has(seatNumber));
            seat.dataset.seatNumber = seatNumber;
            seat.title = seatNumber;
            if (s === 3 || s === 8) seat.style.marginRight = '1.5rem';
            if (!unavailable.has(seatNumber)) {
                seat.onclick = () => {
                    if (seat.classList.toggle('selected')) selected.add(seatNumber);
                    else selected.delete(seatNumber);
                    showSummary();
                };
            }
            row.appendChild(seat);
        }
        seatsContainer.appendChild(row);
    }
    showSummary();

    const continueButton = document.getElementById('hold-seats-btn');
    continueButton.onclick = async () => {
        if (selected.size === 0) { alert('Please select at least one seat.'); return; }
        continueButton.disabled = true;
        const seats = [...selected];
        try {
            const hold = await apiFetch('/holds', { method: 'POST', body: JSON.stringify({ screening_id: showtime.id, seats }) });
            renderCheckout(movie, showtime, seats, hold.seconds_left);
        } catch (error) {
            alert(error.message);
            if (state.currentUser) renderSeatSelection(movie, showtime); // shows which seats are now taken
        }
    };
}

function renderCheckout(movie, showtime, seats, secondsLeft) {
    document.getElementById('mainContent').innerHTML = `
        <div class="checkout">
            <h1 class="section-title">Confirm your booking</h1>
            <p class="hold-timer">Your seats are held for <strong id="hold-countdown"></strong></p>
            <div class="booking-summary">
                <div class="summary-item"><span>Movie:</span><span>${esc(movie.title)}</span></div>
                <div class="summary-item"><span>Theater:</span><span>${esc(showtime.theaterName)}</span></div>
                <div class="summary-item"><span>Date & Time:</span><span>${formatDate(showtime.time)}</span></div>
                <div class="summary-item"><span>Seats:</span><span>${seats.join(', ')}</span></div>
                <div class="summary-item"><span>Total:</span><span>${rupees(seats.length * showtime.price)}</span></div>
                <button id="confirm-booking-btn" class="btn" style="width: 100%; margin-top: 1rem;">Confirm Booking</button>
                <button id="change-seats-btn" class="btn btn-secondary" style="width: 100%; margin-top: 1rem;">Change Seats</button>
            </div>
        </div>`;
    window.scrollTo(0, 0);
    const countdown = document.getElementById('hold-countdown');
    const confirmButton = document.getElementById('confirm-booking-btn');
    const endsAt = Date.now() + secondsLeft * 1000;
    const tick = () => {
        if (!countdown.isConnected) { clearInterval(timer); return; } // the customer moved on
        const left = Math.max(0, Math.round((endsAt - Date.now()) / 1000));
        countdown.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        if (left === 0 && !confirmButton.disabled) {
            clearInterval(timer);
            alert('Your seats are no longer held. Please choose again.');
            renderSeatSelection(movie, showtime);
        }
    };
    const timer = setInterval(tick, 1000);
    tick();

    document.getElementById('change-seats-btn').onclick = () => renderSeatSelection(movie, showtime);
    confirmButton.onclick = async () => {
        confirmButton.disabled = true;
        try {
            renderTicket(await apiFetch('/bookings', { method: 'POST', body: JSON.stringify({ screening_id: showtime.id, seats }) }), true);
        } catch (error) {
            alert(`Booking failed: ${error.message}`);
            if (state.currentUser) renderSeatSelection(movie, showtime);
        }
    };
}

async function renderTicketPage(reference) {
    try {
        renderTicket(await apiFetch(`/bookings/${reference}`));
    } catch (error) { alert(`Error: ${error.message}`); }
}

function renderTicket(booking, isNew = false) {
    document.getElementById('mainContent').innerHTML = `
        <div class="ticket-container">
            <div class="ticket">
                <div class="ticket-header">
                    <h2>${isNew ? 'Booking Confirmed!' : 'Your Ticket'}</h2>
                    <p>${booking.checked_in_at ? 'This ticket has been used.' : 'Show this code at the theater entrance.'}</p>
                </div>
                <div class="ticket-qr">
                    <img src="/bookings/${booking.reference}/qr.svg" alt="QR code for ${booking.reference}">
                    <strong>${booking.reference}</strong>
                </div>
                <div class="ticket-details">
                    <div class="ticket-row"><span>Movie:</span><span>${esc(booking.movie_title)}</span></div>
                    <div class="ticket-row"><span>Theater:</span><span>${esc(booking.theater_name)}, Screen ${booking.screen_number}</span></div>
                    <div class="ticket-row"><span>Address:</span><span>${esc(booking.theater_address)}</span></div>
                    <div class="ticket-row"><span>Date & Time:</span><span>${formatDate(booking.start_time)}</span></div>
                    <div class="ticket-row"><span>Seats:</span><span>${booking.seats.join(', ')}</span></div>
                    <div class="ticket-row total"><span>Total:</span><span>${rupees(booking.total)}</span></div>
                </div>
            </div>
            <div class="ticket-actions">
                <button class="btn" data-page="home">Back to Home</button>
                <button class="btn btn-secondary" data-page="bookings">View My Bookings</button>
            </div>
        </div>`;
    window.scrollTo(0, 0);
}

async function renderBookingsPage() {
    if (!state.currentUser) { renderPage('home'); return; }
    document.getElementById('mainContent').innerHTML = `<h1 class="section-title">My Bookings</h1><div id="item-list"></div>`;
    const listEl = document.getElementById('item-list');
    listEl.innerHTML = `<p>Loading...</p>`;
    try {
        const bookings = await apiFetch('/user/bookings');
        if (bookings.length === 0) { listEl.innerHTML = `<p>You have no bookings.</p>`; return; }
        listEl.innerHTML = bookings.map(b => {
            const canCancel = !b.checked_in_at && new Date(b.start_time) > new Date();
            return `
            <div class="mgmt-card">
                <div class="mgmt-card-content">
                    <img src="${posterUrl(b)}" alt="${esc(b.movie_title)}" style="height: 120px; width: 80px; object-fit: cover; border-radius: 4px;">
                    <div class="mgmt-card-details">
                        <div class="mgmt-card-text">
                            <h4>${esc(b.movie_title)}</h4>
                            <p>${esc(b.theater_name)}, Screen ${b.screen_number}</p>
                            <p>${formatDate(b.start_time)}</p>
                            <p>Seats: ${b.seats.join(', ')} | ${rupees(b.total)}</p>
                            <p>${b.reference}</p>
                        </div>
                    </div>
                    <div class="mgmt-card-actions">
                        <button class="btn btn-secondary" data-action="openTicket" data-id="${b.reference}">Ticket</button>
                        ${canCancel ? `<button class="btn-danger" data-action="cancelBooking" data-id="${b.reference}">Cancel</button>` : ''}
                    </div>
                </div>
            </div>`;
        }).join('');
    } catch (error) { listEl.innerHTML = `<p class="error-message">Error: ${esc(error.message)}</p>`; }
}

async function cancelBooking(reference) {
    if (!confirm('Cancel this booking and all its seats?')) return;
    try {
        await apiFetch(`/bookings/${reference}`, { method: 'DELETE' });
        await renderBookingsPage();
    } catch (error) { alert(`Error: ${error.message}`); }
}

// --- Agency Pages ---
async function renderScreensModal(theaterId) {
    showModal('Screens', `
        <div id="screen-list"><p>Loading...</p></div>
        <form id="screen-form">
            <div class="form-group"><label for="screen-number">Screen number</label><input type="number" id="screen-number" name="screen_number" min="1" max="999" required></div>
            <div class="form-group"><label for="screen-capacity">Number of seats</label><input type="number" id="screen-capacity" name="capacity" min="1" max="1000" value="100" required></div>
            <button type="submit" class="btn" style="width:100%">Add Screen</button>
        </form>`);
    const listEl = document.getElementById('screen-list');
    const form = document.getElementById('screen-form');
    const url = `/agency/theaters/${theaterId}/screens`;
    const clearMessage = () => { document.querySelector('#universalModal .message-area').innerHTML = ''; };

    const load = async () => {
        const screens = await apiFetch(url);
        listEl.innerHTML = screens.map(s => `
            <div class="screen-item">
                <span>Screen ${s.screen_number} (${s.capacity} seats)</span>
                <button type="button" class="btn-danger" data-screen-id="${s.screen_id}">Delete</button>
            </div>`).join('') || '<p>No screens yet. Add one to start scheduling shows.</p>';
        form.elements.screen_number.value = Math.max(0, ...screens.map(s => s.screen_number)) + 1;
    };
    form.onsubmit = async e => {
        e.preventDefault();
        clearMessage();
        try {
            await apiFetch(url, { method: 'POST', body: JSON.stringify(Object.fromEntries(new FormData(form))) });
            await load();
        } catch (error) { showMessageInModal(error.message); }
    };
    listEl.onclick = async e => {
        const button = e.target.closest('[data-screen-id]');
        if (!button || !confirm('Delete this screen, its shows, and any tickets customers have for them?')) return;
        clearMessage();
        try {
            await apiFetch(`${url}/${button.dataset.screenId}`, { method: 'DELETE' });
            await load();
        } catch (error) { showMessageInModal(error.message); }
    };
    try { await load(); } catch (error) { listEl.innerHTML = ''; showMessageInModal(error.message); }
}

function renderCheckTicketsPage() {
    if (!state.currentAgency) { renderPage('home'); return; }
    document.getElementById('mainContent').innerHTML = `
        <h1 class="section-title">Check Tickets</h1>
        <p>Type the ticket number, or scan the QR code with a barcode scanner connected to this device.</p>
        <form id="check-in-form" class="check-in-form">
            <div class="form-group"><label for="ticket-number">Ticket number</label><input type="text" id="ticket-number" name="reference" placeholder="CB-..." autocomplete="off" required></div>
            <button type="submit" class="btn">Check In</button>
        </form>
        <div id="check-in-result" role="status"></div>`;
    const input = document.getElementById('ticket-number');
    const result = document.getElementById('check-in-result');
    input.focus();
    document.getElementById('check-in-form').onsubmit = async e => {
        e.preventDefault();
        const reference = input.value;
        input.value = ''; // ready for the next scan
        input.focus();
        try {
            const ticket = await apiFetch('/agency/check-in', { method: 'POST', body: JSON.stringify({ reference }) });
            result.innerHTML = `<p class="success-message">Let them in: ${esc(ticket.movie_title)}, ${esc(ticket.theater_name)} Screen ${ticket.screen_number}, seats ${ticket.seats.join(', ')}</p>`;
        } catch (error) {
            result.innerHTML = `<p class="error-message">Do not admit ${esc(reference)}: ${esc(error.message)}</p>`;
        }
    };
}

function renderAgencyDashboard() { if (!state.currentAgency) { renderPage('home'); return; } document.getElementById('mainContent').innerHTML = ` <h1 class="section-title">Welcome, ${esc(state.currentAgency.name)}</h1> <p>Use the navigation above to manage your content.</p> `; }
async function renderManageTheatersPage() { if (!state.currentAgency) { renderPage('home'); return; } document.getElementById('mainContent').innerHTML = ` <div class="management-header"> <h2 class="section-title">Your Theaters</h2> <button id="add-btn" class="btn">Add Theater</button> </div> <div class="management-list" id="item-list"></div> `; document.getElementById('add-btn').onclick = () => renderTheaterModal(); await loadTheaters(); }
async function loadTheaters() { const listEl = document.getElementById('item-list'); listEl.innerHTML = `<p>Loading...</p>`; try { const theaters = await apiFetch('/agency/theaters'); if (theaters.length === 0) { listEl.innerHTML = '<p>No theaters found.</p>'; return; } listEl.innerHTML = theaters.map(t => `<div class="mgmt-card"><div class="mgmt-card-content"><div class="mgmt-card-details"><div class="mgmt-card-text"><h4>${esc(t.name)}</h4><p>${esc(t.address)}, ${esc(t.city_name)}</p></div></div><div class="mgmt-card-actions"><button class="btn btn-secondary" data-action="manageScreens" data-id="${t.theater_id}">Screens</button><button class="btn-danger" data-action="deleteTheater" data-id="${t.theater_id}">Delete</button></div></div></div>`).join(''); } catch (error) { listEl.innerHTML = `<p class="error-message">Error: ${esc(error.message)}</p>`; } }
async function renderTheaterModal() { const formContent = ` <form id="theater-form"> <div class="form-group"><label>Theater Name</label><input type="text" name="name" required></div> <div class="form-group"><label>Address</label><input type="text" name="address" required></div> <div class="form-group"><label>City</label><select name="city_id" id="modal-city-select" required></select></div> <button type="submit" class="btn" style="width:100%">Add Theater</button> </form> `; showModal('Add New Theater', formContent); await populateCityDropdown('modal-city-select'); document.getElementById('theater-form').onsubmit = async (e) => { e.preventDefault(); const data = Object.fromEntries(new FormData(e.target).entries()); try { await apiFetch('/agency/theaters', { method: 'POST', body: JSON.stringify(data) }); document.getElementById('universalModal').style.display = 'none'; await loadTheaters(); } catch (error) { showMessageInModal(error.message); } }; }
async function deleteTheater(theaterId) { if (!confirm('This will delete the theater, its screens and shows, and any tickets customers have for them. Are you sure?')) return; try { await apiFetch(`/agency/theaters/${theaterId}`, { method: 'DELETE' }); await loadTheaters(); } catch (error) { alert(`Error: ${error.message}`); } }
async function renderManageMoviesPage() { if (!state.currentAgency) { renderPage('home'); return; } document.getElementById('mainContent').innerHTML = ` <div class="management-header"><h2 class="section-title">Your Movie Catalog</h2><button id="add-btn" class="btn">Add Movie</button></div> <div class="management-list" id="item-list" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));"></div> `; document.getElementById('add-btn').onclick = () => renderMovieModal(); await loadAgencyMovies(); }
async function loadAgencyMovies() { const listEl = document.getElementById('item-list'); listEl.innerHTML = `<p>Loading...</p>`; try { const movies = await apiFetch('/agency/movies'); if (movies.length === 0) { listEl.innerHTML = '<p>No movies found.</p>'; return; } listEl.innerHTML = movies.map(m => ` <div class="mgmt-card"><div class="mgmt-card-content" style="flex-direction:column; align-items:start;"><img src="${posterUrl(m)}" alt="${esc(m.title)}" style="width:100%; height: 250px; object-fit: cover;"><div class="mgmt-card-details" style="padding-top:1rem;"><div class="mgmt-card-text"><h4>${esc(m.title)}</h4><p>${esc(m.genre || 'N/A')} | ${m.duration_minutes || 'N/A'} min</p></div></div><div class="mgmt-card-actions" style="width:100%;"><button class="btn-danger" data-action="deleteMovieFromAgency" data-id="${m.movie_id}" style="width:100%">Delete</button></div></div></div> `).join(''); } catch (error) { listEl.innerHTML = `<p class="error-message">Error: ${esc(error.message)}</p>`; } }
async function renderMovieModal() { const formContent = ` <form id="movie-form"> <p>Add a movie to your catalog. If it already exists, it will be linked.</p> <div class="form-group"><label>Movie Title</label><input type="text" name="title" required></div> <div class="form-group"><label>Description</label><textarea name="description"></textarea></div> <div class="form-group"><label>Genre</label><input type="text" name="genre"></div> <div class="form-group"><label>Duration (minutes)</label><input type="number" name="duration_minutes"></div> <div class="form-group"><label>Poster URL</label><input type="url" name="poster_url"></div> <button type="submit" class="btn" style="width:100%">Add Movie</button> </form>`; showModal('Add New Movie', formContent); document.getElementById('movie-form').onsubmit = async (e) => { e.preventDefault(); const data = Object.fromEntries(new FormData(e.target).entries()); try { await apiFetch('/agency/movies', { method: 'POST', body: JSON.stringify(data) }); document.getElementById('universalModal').style.display = 'none'; await loadAgencyMovies(); } catch (error) { showMessageInModal(error.message); } }; }
async function deleteMovieFromAgency(movieId) { if (!confirm('Remove this movie from your catalog?')) return; try { await apiFetch(`/agency/movies/${movieId}`, { method: 'DELETE' }); await loadAgencyMovies(); } catch (error) { alert(`Error: ${error.message}`); } }
async function renderManageScreeningsPage() { if (!state.currentAgency) { renderPage('home'); return; } document.getElementById('mainContent').innerHTML = ` <div class="management-header"><h2 class="section-title">Your Screenings</h2><button id="add-btn" class="btn">Add Screening</button></div> <div class="management-list" id="item-list"></div> `; document.getElementById('add-btn').onclick = () => renderScreeningModal(); await loadAgencyScreenings(); }
async function loadAgencyScreenings() { const listEl = document.getElementById('item-list'); listEl.innerHTML = `<p>Loading...</p>`; try { const screenings = await apiFetch('/agency/screenings'); if (screenings.length === 0) { listEl.innerHTML = '<p>No screenings found.</p>'; return; } listEl.innerHTML = screenings.map(s => ` <div class="mgmt-card"><div class="mgmt-card-content"><div class="mgmt-card-details"><div class="mgmt-card-text"><h4>${esc(s.movie_title)}</h4><p>${esc(s.theater_name)} (Screen ${s.screen_number}) | ${formatDate(s.start_time)}</p></div></div><div class="mgmt-card-actions"><button class="btn-danger" data-action="deleteScreening" data-id="${s.screening_id}">Delete</button></div></div></div> `).join(''); } catch (error) { listEl.innerHTML = `<p class="error-message">Error: ${esc(error.message)}</p>`; } }
async function renderScreeningModal() { const formContent = ` <form id="screening-form"> <div class="form-group"><label>Movie</label><select name="movie_id" required></select></div> <div class="form-group"><label>Theater</label><select id="theater-select" name="theater_id" required></select></div> <div class="form-group"><label>Screen</label><select name="screen_id" required></select></div> <div class="form-group"><label>Start Time</label><input type="datetime-local" name="start_time" required></div> <div class="form-group"><label>Ticket price (₹)</label><input type="number" step="0.01" name="price" required></div> <button type="submit" class="btn" style="width:100%">Add Screening</button> </form> `; showModal('Add New Screening', formContent); const movieSelect = document.querySelector('[name="movie_id"]'); const theaterSelect = document.querySelector('[name="theater_id"]'); const screenSelect = document.querySelector('[name="screen_id"]'); try { const [movies, theaters] = await Promise.all([apiFetch('/agency/movies'), apiFetch('/agency/theaters')]); movieSelect.innerHTML = '<option value="">Select Movie</option>' + movies.map(m => `<option value="${m.movie_id}">${esc(m.title)}</option>`).join(''); theaterSelect.innerHTML = '<option value="">Select Theater</option>' + theaters.map(t => `<option value="${t.theater_id}">${esc(t.name)}</option>`).join(''); } catch(e) { showMessageInModal('Could not load data.'); } theaterSelect.onchange = async () => { const theaterId = theaterSelect.value; screenSelect.innerHTML = '<option value="">Loading...</option>'; if (!theaterId) { screenSelect.innerHTML = '<option value="">Select Theater First</option>'; return; } try { const screens = await apiFetch(`/agency/theaters/${theaterId}/screens`); screenSelect.innerHTML = '<option value="">Select Screen</option>' + screens.map(s => `<option value="${s.screen_id}">Screen ${s.screen_number}</option>`).join(''); } catch (e) { screenSelect.innerHTML = '<option value="">Error</option>'; } }; document.getElementById('screening-form').onsubmit = async (e) => { e.preventDefault(); const data = Object.fromEntries(new FormData(e.target).entries()); try { await apiFetch('/agency/screenings', { method: 'POST', body: JSON.stringify(data) }); document.getElementById('universalModal').style.display = 'none'; await loadAgencyScreenings(); } catch (error) { showMessageInModal(error.message); } }; }
async function deleteScreening(screeningId) { if (!confirm('Delete this screening and any tickets customers have for it?')) return; try { await apiFetch(`/agency/screenings/${screeningId}`, { method: 'DELETE' }); await loadAgencyScreenings(); } catch (error) { alert(`Error: ${error.message}`); } }