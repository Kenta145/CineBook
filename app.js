

const API_BASE_URL = 'http://127.0.0.1:5000';
const USD_TO_INR_RATE = 83;

let state = { movies: [], currentUser: null, currentAgency: null };

document.addEventListener('DOMContentLoaded', init);

async function init() {
    loadSessionData();
    updateUIs();
    setupEventListeners();
    await renderPage('home');
}

async function apiFetch(endpoint, options = {}) {
    options.credentials = 'include';
    if (options.body) options.headers = { 'Content-Type': 'application/json', ...options.headers };
    const response = await fetch(API_BASE_URL + endpoint, options);
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Request failed with status ${response.status}`);
    return result;
}

function loadSessionData() {
    const user = localStorage.getItem('currentUser');
    if (user) state.currentUser = JSON.parse(user);
    const agency = localStorage.getItem('currentAgency');
    if (agency) state.currentAgency = JSON.parse(agency);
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
            <li><a href="#" data-page="logout">Logout (${state.currentAgency.name})</a></li>
        `;
    } else {
        navHTML = `
            <li><a href="#" data-page="home">Home</a></li>
            ${state.currentUser ? `<li><a href="#" data-page="bookings">My Bookings</a></li>` : ''}
            ${state.currentUser ? `<li><a href="#" data-page="logout">Logout (${state.currentUser.name})</a></li>` : `<li><a href="#" data-action="openAuthModal">Login / Register</a></li>`}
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
            if (actionBtn.dataset.action === 'openAuthModal') renderAuthModal();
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
    modalContent.innerHTML = `<div class="modal-header"><h2 class="section-title">${title}</h2><span class="close-button">&times;</span></div><div class="modal-body">${content}</div><div class="message-area"></div>`;
    modal.style.display = 'flex';
}

function showMessageInModal(text, type = 'error') {
    const messageArea = document.querySelector('#universalModal .message-area');
    if (messageArea) messageArea.innerHTML = `<p class="${type}-message">${text}</p>`;
}

function formatDate(dateString) {
    if (!dateString) return 'N/A';
    const date = new Date(dateString);
    const day = String(date.getUTCDate()).padStart(2, '0');
    const month = String(date.getUTCMonth() + 1).padStart(2, '0');
    const year = date.getUTCFullYear();
    const hours = String(date.getUTCHours()).padStart(2, '0');
    const minutes = String(date.getUTCMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hours}:${minutes}`;
}

// --- Authentication ---
function handleLogout() {
    localStorage.clear();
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
                <div class="form-group"><label>Password</label><input type="password" name="password" required></div>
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
                localStorage.setItem('currentUser', JSON.stringify(state.currentUser));
            } else {
                state.currentAgency = { id: result.agency_id, name: result.agency_name };
                localStorage.setItem('currentAgency', JSON.stringify(state.currentAgency));
            }
            document.getElementById('universalModal').style.display = 'none';
            updateUIs();
            await renderPage(authType === 'user' ? 'home' : 'agencyDashboard');
        } else {
            showMessageInModal('Registration successful! Please login.', 'success');
            renderLoginRegisterForms(authType, 'login');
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
        const endpoint = cityId ? `/movies/by_city/${cityId}` : '/movies';
        const movies = await apiFetch(endpoint);
        state.movies = movies;
        if (movies.length === 0) {
            moviesGrid.innerHTML = `<p>No movies found for this location.</p>`;
            return;
        }
        moviesGrid.innerHTML = movies.map(movie => `
            <div class="movie-card" data-movie-id="${movie.movie_id}">
                <img src="${movie.poster_url || 'https://via.placeholder.com/400x600'}" alt="${movie.title}" class="movie-poster">
                <div class="movie-card-overlay">
                    <h3 class="movie-title">${movie.title}</h3>
                    <p class="movie-genre">${movie.genre || 'N/A'}</p>
                    <button class="btn btn-secondary">View Details</button>
                </div>
            </div>`).join('');
    } catch (error) {
        moviesGrid.innerHTML = `<p class="error-message">Error: ${error.message}</p>`;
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
        citySelect.innerHTML = '<option value="" style="color: var(--text-secondary); background-color: var(--dark-bg);">All Cities</option>' + cities.map(city => `<option value="${city.city_id}" style="color: var(--primary-color); background-color: var(--dark-bg);">${city.name}</option>`).join('');
        const storedCityId = localStorage.getItem('selectedCityId');
        if (storedCityId) citySelect.value = storedCityId;
    } catch (error) { console.error("Error populating cities:", error); }
}
async function renderMovieDetailsPage(movieId) {
    const mainContent = document.getElementById('mainContent');
    mainContent.innerHTML = `<h1>Loading...</h1>`;
    let movie = state.movies.find(m => m.movie_id == movieId);
    if (!movie || !movie.screenings) {
        try {
            const cityId = localStorage.getItem('selectedCityId');
            if(!cityId) {
                 mainContent.innerHTML = `<p class="error-message">Please select a city to see movie details.</p>`;
                 return;
            }
            const movies = await apiFetch(`/movies/by_city/${cityId}`);
            state.movies = movies;
            movie = state.movies.find(m => m.movie_id == movieId);
            if (!movie) throw new Error("Movie not found in this city.");
        } catch(error) {
             mainContent.innerHTML = `<p class="error-message">${error.message}</p>`;
             return;
        }
    }
    let startingPrice = "N/A";
    if (movie.screenings && movie.screenings.length > 0) {
        startingPrice = `₹${(Math.min(...movie.screenings.map(s => parseFloat(s.price))) * USD_TO_INR_RATE).toFixed(2)}`;
    }

    const screeningsByDate = (movie.screenings || []).reduce((acc, screening) => {
        const date = new Date(screening.start_time).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
        if (!acc[date]) {
            acc[date] = {};
        }
        if (!acc[date][screening.theater_name]) {
            acc[date][screening.theater_name] = [];
        }
        acc[date][screening.theater_name].push(screening);
        return acc;
    }, {});

    mainContent.innerHTML = `
        <div class="movie-detail-container">
            <div class="back-link"><button class="btn btn-secondary" onclick="renderPage('home')"><i class="fas fa-arrow-left"></i> Back to Movies</button></div>
            <div class="movie-detail-layout">
                <div class="movie-detail-left">
                    <img src="${movie.poster_url || 'https://via.placeholder.com/400x600'}" alt="${movie.title}" class="movie-detail-poster">
                </div>
                <div class="movie-detail-right">
                    <div class="movie-detail-info">
                        <h1>${movie.title}</h1>
                        <div class="movie-badges">
                            <span class="badge"><i class="fas fa-clock"></i> ${movie.duration_minutes || 'N/A'} min</span>
                            <span class="badge"><i class="fas fa-tag"></i> ${movie.genre || 'N/A'}</span>
                            <span class="badge"><i class="fas fa-rupee-sign"></i> Starts from ${startingPrice}</span>
                        </div>
                        <p class="movie-description">${movie.description || 'No description available.'}</p>
                    </div>
                    <div class="showtimes-section">
                        <h2>Select Showtime</h2>
                        <div class="showtimes-grid" id="showtimes-grid">
                            ${Object.keys(screeningsByDate).length > 0 ? Object.entries(screeningsByDate).map(([date, theaters]) => `
                                <div class="showtime-date-group">
                                    <h3>${date}</h3>
                                    ${Object.entries(theaters).map(([theater, screenings]) => `
                                        <div class="showtime-theater-group">
                                            <h4>${theater}</h4>
                                            <div class="showtime-buttons">
                                                ${screenings.map(s => `
                                                    <button class="showtime-btn" data-screening-id="${s.screening_id}" data-start-time="${s.start_time}" data-price="${s.price}" data-theater-name="${s.theater_name}">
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
            selectedShowtime = { id: btn.dataset.screeningId, time: btn.dataset.startTime, price: parseFloat(btn.dataset.price), theaterName: btn.dataset.theaterName };
            document.getElementById('proceed-to-seats-btn').disabled = false;
        };
    });
    document.getElementById('proceed-to-seats-btn').onclick = () => {
        if (!state.currentUser) { renderAuthModal(); return; }
        if (!selectedShowtime) { alert('Please select a showtime.'); return; }
        renderSeatSelection(movie, selectedShowtime);
    };
}
async function renderSeatSelection(movie, showtime) {
    const mainContent = document.getElementById('mainContent');
    mainContent.innerHTML = `<h1>Loading seats...</h1>`;
    let selectedSeats = [];
    try {
        const bookedSeats = await apiFetch(`/screenings/${showtime.id}/booked_seats`);
        mainContent.innerHTML = `
            <div class="seat-selection-container">
                <div class="back-link"><button class="btn btn-secondary" onclick="renderMovieDetailsPage(${movie.movie_id})"><i class="fas fa-arrow-left"></i> Back</button></div>
                <h2 class="section-title">${movie.title} - ${formatDate(showtime.time)}</h2>
                <div class="screen-view">
                    <div class="screen"></div>
                </div>
                <div id="seats-container" class="seats-grid"></div>
                <div class="seat-legend">
                    <div class="legend-item"><div class="seat available"></div><span>Available</span></div>
                    <div class="legend-item"><div class="seat selected"></div><span>Selected</span></div>
                    <div class="legend-item"><div class="seat booked"></div><span>Booked</span></div>
                </div>
                <div class="booking-summary">
                    <div class="summary-item">
                        <span>Selected Seats:</span>
                        <span id="selectedSeatsDisplay">None</span>
                    </div>
                    <div class="summary-item">
                        <span>Total Amount:</span>
                        <span id="totalAmount">₹0.00</span>
                    </div>
                    <button id="confirm-booking-btn" class="btn" style="width: 100%; margin-top: 1rem;">Confirm Booking</button>
                </div>
            </div>`;
        const seatsContainer = document.getElementById('seats-container');
        for (let r = 0; r < 8; r++) {
            const row = document.createElement('div');
            row.classList.add('seat-row');
            for (let s = 1; s <= 10; s++) {
                const seat = document.createElement('div');
                const seatNumber = `${String.fromCharCode(65 + r)}${s}`;
                seat.classList.add('seat');
                seat.dataset.seatNumber = seatNumber;

                if (s === 3 || s === 8) {
                    seat.style.marginRight = '1.5rem';
                }

                if (bookedSeats.includes(seatNumber)) {
                    seat.classList.add('booked');
                } else {
                    seat.classList.add('available');
                    seat.onclick = () => {
                        const isSelected = seat.classList.toggle('selected');
                        if (isSelected) {
                            selectedSeats.push(seatNumber);
                        } else {
                            selectedSeats = selectedSeats.filter(sn => sn !== seatNumber);
                        }
                        const count = selectedSeats.length;
                        document.getElementById('selectedSeatsDisplay').textContent = count > 0 ? selectedSeats.join(', ') : 'None';
                        document.getElementById('totalAmount').textContent = `₹${(count * showtime.price * USD_TO_INR_RATE).toFixed(2)}`;
                    };
                }
                row.appendChild(seat);
            }
            seatsContainer.appendChild(row);
        }
        document.getElementById('confirm-booking-btn').onclick = () => confirmBooking(movie, showtime, selectedSeats);
    } catch (error) { mainContent.innerHTML = `<p class="error-message">Error loading seats: ${error.message}</p>`; }
}

async function confirmBooking(movie, showtime, seats) {
    if (seats.length === 0) { alert('Please select at least one seat.'); return; }
    try {
        await apiFetch('/bookings', { method: 'POST', body: JSON.stringify({ user_id: state.currentUser.id, screening_id: showtime.id, seats: seats }) });
        renderTicket({ movieTitle: movie.title, theaterName: showtime.theaterName, startTime: showtime.time, seats: seats, totalAmount: seats.length * showtime.price });
    } catch (error) { alert(`Booking failed: ${error.message}`); }
}

function renderTicket(details) {
    document.getElementById('mainContent').innerHTML = `
        <div class="ticket-container">
            <div class="ticket">
                <div class="ticket-header">
                    <i class="fas fa-ticket-alt"></i>
                    <h2>Booking Confirmed!</h2>
                    <p>Thank you for your purchase.</p>
                </div>
                <div class="ticket-body">
                    <div class="ticket-details">
                        <div class="ticket-row"><span>Movie:</span><span>${details.movieTitle}</span></div>
                        <div class="ticket-row"><span>Theater:</span><span>${details.theaterName}</span></div>
                        <div class="ticket-row"><span>Date & Time:</span><span>${formatDate(details.startTime)}</span></div>
                        <div class="ticket-row"><span>Seats:</span><span>${details.seats.join(', ')}</span></div>
                        <div class="ticket-row total"><span>Total:</span><span>₹${(details.totalAmount * USD_TO_INR_RATE).toFixed(2)}</span></div>
                    </div>
                    <div class="ticket-qr">
                        <img src="https://api.qrserver.com/v1/create-qr-code/?size=150x150&data=BookingID-12345" alt="QR Code">
                    </div>
                </div>
                <div class="ticket-actions">
                    <button class="btn" onclick="renderPage('home')">Back to Home</button>
                    <button class="btn btn-secondary" onclick="renderPage('bookings')">View My Bookings</button>
                </div>
                <div class="ticket-rip"></div>
            </div>
        </div>`;
}

// ... All agency and other functions follow
async function renderBookingsPage() {
    if (!state.currentUser) { renderPage('home'); return; }
    document.getElementById('mainContent').innerHTML = `<h1 class="section-title">My Bookings</h1><div id="item-list"></div>`;
    const listEl = document.getElementById('item-list');
    listEl.innerHTML = `<p>Loading...</p>`;
    try {
        const bookings = await apiFetch('/user/bookings');
        if (bookings.length === 0) { listEl.innerHTML = `<p>You have no bookings.</p>`; return; }
        
        const grouped = bookings.reduce((acc, b) => {
            const key = b.transaction_id || b.booking_id; // Fallback for older data
            acc[key] = acc[key] || { ...b, seats: [] };
            acc[key].seats.push(b.seat_number);
            return acc;
        }, {});

        listEl.innerHTML = Object.values(grouped).map(b => `
            <div class="mgmt-card">
                <div class="mgmt-card-content">
                    <img src="${b.poster_url || 'https://via.placeholder.com/80x120'}" alt="${b.movie_title}" style="height: 120px; width: 80px; object-fit: cover; border-radius: 4px;">
                    <div class="mgmt-card-details">
                        <h4>${b.movie_title}</h4>
                        <p>${b.theater_name}</p>
                        <p>${formatDate(b.start_time)}</p>
                        <p>Seats: ${b.seats.sort().join(', ')}</p>
                    </div>
                    <div class="mgmt-card-actions">
                        <button class="btn-danger" onclick="cancelBooking(${b.booking_id})">Cancel</button>
                    </div>
                </div>
            </div>`).join('');
    } catch (error) { listEl.innerHTML = `<p class="error-message">Error: ${error.message}</p>`; }
}

async function cancelBooking(bookingId) {
    if (!confirm('Are you sure you want to cancel this single seat booking?')) return;
    try {
        await apiFetch(`/bookings/${bookingId}`, { method: 'DELETE' });
        await renderBookingsPage();
    } catch (error) { alert(`Error: ${error.message}`); }
}
function renderAgencyDashboard() { if (!state.currentAgency) { renderPage('home'); return; } document.getElementById('mainContent').innerHTML = ` <h1 class="section-title">Welcome, ${state.currentAgency.name}</h1> <p>Use the navigation above to manage your content.</p> `; }
async function renderManageTheatersPage() { if (!state.currentAgency) { renderPage('home'); return; } document.getElementById('mainContent').innerHTML = ` <div class="management-header"> <h2 class="section-title">Your Theaters</h2> <button id="add-btn" class="btn">Add Theater</button> </div> <div class="management-list" id="item-list"></div> `; document.getElementById('add-btn').onclick = () => renderTheaterModal(); await loadTheaters(); }
async function loadTheaters() { const listEl = document.getElementById('item-list'); listEl.innerHTML = `<p>Loading...</p>`; try { const theaters = await apiFetch('/agency/theaters'); if (theaters.length === 0) { listEl.innerHTML = '<p>No theaters found.</p>'; return; } listEl.innerHTML = theaters.map(t => `<div class="mgmt-card"><div class="mgmt-card-content"><div class="mgmt-card-details"><div class="mgmt-card-text"><h4>${t.name}</h4><p>${t.address}, ${t.city_name}</p></div></div><div class="mgmt-card-actions"><button class="btn-danger" onclick="deleteTheater(${t.theater_id})">Delete</button></div></div></div>`).join(''); } catch (error) { listEl.innerHTML = `<p class="error-message">Error: ${error.message}</p>`; } }
async function renderTheaterModal() { const formContent = ` <form id="theater-form"> <div class="form-group"><label>Theater Name</label><input type="text" name="name" required></div> <div class="form-group"><label>Address</label><input type="text" name="address" required></div> <div class="form-group"><label>City</label><select name="city_id" id="modal-city-select" required></select></div> <button type="submit" class="btn" style="width:100%">Add Theater</button> </form> `; showModal('Add New Theater', formContent); await populateCityDropdown('modal-city-select'); document.getElementById('theater-form').onsubmit = async (e) => { e.preventDefault(); const data = Object.fromEntries(new FormData(e.target).entries()); try { await apiFetch('/agency/theaters', { method: 'POST', body: JSON.stringify(data) }); document.getElementById('universalModal').style.display = 'none'; await loadTheaters(); } catch (error) { showMessageInModal(error.message); } }; }
async function deleteTheater(theaterId) { if (!confirm('This will delete the theater and all its screens and screenings. Are you sure?')) return; try { await apiFetch(`/agency/theaters/${theaterId}`, { method: 'DELETE' }); await loadTheaters(); } catch (error) { alert(`Error: ${error.message}`); } }
async function renderManageMoviesPage() { if (!state.currentAgency) { renderPage('home'); return; } document.getElementById('mainContent').innerHTML = ` <div class="management-header"><h2 class="section-title">Your Movie Catalog</h2><button id="add-btn" class="btn">Add Movie</button></div> <div class="management-list" id="item-list" style="display:grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));"></div> `; document.getElementById('add-btn').onclick = () => renderMovieModal(); await loadAgencyMovies(); }
async function loadAgencyMovies() { const listEl = document.getElementById('item-list'); listEl.innerHTML = `<p>Loading...</p>`; try { const movies = await apiFetch('/agency/movies'); if (movies.length === 0) { listEl.innerHTML = '<p>No movies found.</p>'; return; } listEl.innerHTML = movies.map(m => ` <div class="mgmt-card"><div class="mgmt-card-content" style="flex-direction:column; align-items:start;"><img src="${m.poster_url || 'https://via.placeholder.com/80x120'}" alt="${m.title}" style="width:100%; height: 250px; object-fit: cover;"><div class="mgmt-card-details" style="padding-top:1rem;"><div class="mgmt-card-text"><h4>${m.title}</h4><p>${m.genre || 'N/A'} | ${m.duration_minutes || 'N/A'} min</p></div></div><div class="mgmt-card-actions" style="width:100%;"><button class="btn-danger" onclick="deleteMovieFromAgency(${m.movie_id})" style="width:100%">Delete</button></div></div></div> `).join(''); } catch (error) { listEl.innerHTML = `<p class="error-message">Error: ${error.message}</p>`; } }
async function renderMovieModal() { const formContent = ` <form id="movie-form"> <p>Add a movie to your catalog. If it already exists, it will be linked.</p> <div class="form-group"><label>Movie Title</label><input type="text" name="title" required></div> <div class="form-group"><label>Description</label><textarea name="description"></textarea></div> <div class="form-group"><label>Genre</label><input type="text" name="genre"></div> <div class="form-group"><label>Duration (minutes)</label><input type="number" name="duration_minutes"></div> <div class="form-group"><label>Poster URL</label><input type="url" name="poster_url"></div> <button type="submit" class="btn" style="width:100%">Add Movie</button> </form>`; showModal('Add New Movie', formContent); document.getElementById('movie-form').onsubmit = async (e) => { e.preventDefault(); const data = Object.fromEntries(new FormData(e.target).entries()); try { await apiFetch('/agency/movies', { method: 'POST', body: JSON.stringify(data) }); document.getElementById('universalModal').style.display = 'none'; await loadAgencyMovies(); } catch (error) { showMessageInModal(error.message); } }; }
async function deleteMovieFromAgency(movieId) { if (!confirm('Remove this movie from your catalog?')) return; try { await apiFetch(`/agency/movies/${movieId}`, { method: 'DELETE' }); await loadAgencyMovies(); } catch (error) { alert(`Error: ${error.message}`); } }
async function renderManageScreeningsPage() { if (!state.currentAgency) { renderPage('home'); return; } document.getElementById('mainContent').innerHTML = ` <div class="management-header"><h2 class="section-title">Your Screenings</h2><button id="add-btn" class="btn">Add Screening</button></div> <div class="management-list" id="item-list"></div> `; document.getElementById('add-btn').onclick = () => renderScreeningModal(); await loadAgencyScreenings(); }
async function loadAgencyScreenings() { const listEl = document.getElementById('item-list'); listEl.innerHTML = `<p>Loading...</p>`; try { const screenings = await apiFetch('/agency/screenings'); if (screenings.length === 0) { listEl.innerHTML = '<p>No screenings found.</p>'; return; } listEl.innerHTML = screenings.map(s => ` <div class="mgmt-card"><div class="mgmt-card-content"><div class="mgmt-card-details"><div class="mgmt-card-text"><h4>${s.movie_title}</h4><p>${s.theater_name} (Screen ${s.screen_number}) | ${formatDate(s.start_time)}</p></div></div><div class="mgmt-card-actions"><button class="btn-danger" onclick="deleteScreening(${s.screening_id})">Delete</button></div></div></div> `).join(''); } catch (error) { listEl.innerHTML = `<p class="error-message">Error: ${error.message}</p>`; } }
async function renderScreeningModal() { const formContent = ` <form id="screening-form"> <div class="form-group"><label>Movie</label><select name="movie_id" required></select></div> <div class="form-group"><label>Theater</label><select id="theater-select" name="theater_id" required></select></div> <div class="form-group"><label>Screen</label><select name="screen_id" required></select></div> <div class="form-group"><label>Start Time</label><input type="datetime-local" name="start_time" required></div> <div class="form-group"><label>Price</label><input type="number" step="0.01" name="price" required></div> <button type="submit" class="btn" style="width:100%">Add Screening</button> </form> `; showModal('Add New Screening', formContent); const movieSelect = document.querySelector('[name="movie_id"]'); const theaterSelect = document.querySelector('[name="theater_id"]'); const screenSelect = document.querySelector('[name="screen_id"]'); try { const [movies, theaters] = await Promise.all([apiFetch('/agency/movies'), apiFetch('/agency/theaters')]); movieSelect.innerHTML = '<option value="">Select Movie</option>' + movies.map(m => `<option value="${m.movie_id}">${m.title}</option>`).join(''); theaterSelect.innerHTML = '<option value="">Select Theater</option>' + theaters.map(t => `<option value="${t.theater_id}">${t.name}</option>`).join(''); } catch(e) { showMessageInModal('Could not load data.'); } theaterSelect.onchange = async () => { const theaterId = theaterSelect.value; screenSelect.innerHTML = '<option value="">Loading...</option>'; if (!theaterId) { screenSelect.innerHTML = '<option value="">Select Theater First</option>'; return; } try { const screens = await apiFetch(`/agency/theaters/${theaterId}/screens`); screenSelect.innerHTML = '<option value="">Select Screen</option>' + screens.map(s => `<option value="${s.screen_id}">Screen ${s.screen_number}</option>`).join(''); } catch (e) { screenSelect.innerHTML = '<option value="">Error</option>'; } }; document.getElementById('screening-form').onsubmit = async (e) => { e.preventDefault(); const formData = new FormData(e.target); let data = Object.fromEntries(formData.entries()); const startTime = new Date(data.start_time); const movie = state.movies.find(m => m.movie_id == data.movie_id); const movieDuration = movie ? movie.duration_minutes : 120; const endTime = new Date(startTime.getTime() + (movieDuration * 60000)); data.end_time = endTime.toISOString().slice(0, 19).replace('T', ' '); try { await apiFetch('/agency/screenings', { method: 'POST', body: JSON.stringify(data) }); document.getElementById('universalModal').style.display = 'none'; await loadAgencyScreenings(); } catch (error) { showMessageInModal(error.message); } }; }
async function deleteScreening(screeningId) { if (!confirm('Are you sure you want to delete this screening?')) return; try { await apiFetch(`/agency/screenings/${screeningId}`, { method: 'DELETE' }); await loadAgencyScreenings(); } catch (error) { alert(`Error: ${error.message}`); } }