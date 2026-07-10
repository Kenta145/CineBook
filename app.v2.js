const API_BASE_URL = 'http://127.0.0.1:5000';
const USD_TO_INR_RATE = 83; 

let moviesData = []; 
let currentUser = null;
let currentAgency = null;
let selectedMovie = null;
let selectedShowtime = null;
let selectedSeats = [];

async function init() {
    loadUserData();
    loadAgencyData();
    updateUIs(); 
    setupNavigation();
    setupMobileMenu();
    renderPage('home');
    await populateCityDropdown('citySelectHeader');
}

function loadUserData() {
    const userData = localStorage.getItem('currentUser');
    if (userData) {
        currentUser = JSON.parse(userData);
    }
}

function loadAgencyData() {
    const agencyData = localStorage.getItem('currentAgency');
    if (agencyData) {
        currentAgency = JSON.parse(agencyData);
    }
}

function updateUIs() {
    const navLinks = document.getElementById('navLinks');
    let navHTML = '';

    if (currentAgency) {
        navHTML = `
            <li><a href="#" data-page="agencyDashboard" class="active">Dashboard</a></li>
            <li><a href="#" data-page="manageTheaters">Theaters</a></li>
            <li><a href="#" data-page="manageMovies">Movies</a></li>
            <li><a href="#" data-page="manageScreenings">Screenings</a></li>
            <li><a href="#" data-page="agencyLogout">Logout (${currentAgency.name})</a></li>
        `;
    } else {
        const authLink = currentUser
            ? `<li><a href="#" data-page="logout">Logout (${currentUser.name})</a></li>`
            : `<li><a href="#" data-action="openAuthModal">Login / Register</a></li>`;

        navHTML = `
            <li><a href="#" data-page="home" class="active">Home</a></li>
            <li><a href="#" data-page="movies">Movies</a></li>
            ${currentUser ? '<li><a href="#" data-page="bookings">My Bookings</a></li>' : ''}
            ${authLink}
        `;
    }
    navLinks.innerHTML = navHTML;
}

function setupNavigation() {
    document.addEventListener('click', (e) => {
        const pageLink = e.target.closest('[data-page]');
        
        if (pageLink) {
            e.preventDefault();
            const page = pageLink.dataset.page;

            if (page === 'logout') handleLogout();
            else if (page === 'agencyLogout') handleAgencyLogout();
            else renderPage(page);

            document.querySelectorAll('.nav-links a').forEach(link => link.classList.remove('active'));
            pageLink.classList.add('active');
        }

        const closeBtn = e.target.closest('[data-action="closeAuthModal"]');
        if (e.target.matches('[data-action="openAuthModal"]')) {
            e.preventDefault();
            const authType = e.target.dataset.authType || 'user';
            showAuthModal(authType);
        } else if (closeBtn) {
            e.preventDefault();
            closeAuthModal();
        }

        if (e.target.matches('.auth-toggle-btn')) toggleAuthType(e.target.dataset.authType);
        if (e.target.matches('.auth-mode-btn')) {
            const authType = e.target.closest('.auth-form-section').id.replace('AuthForms', '');
            toggleAuthMode(authType, e.target.dataset.authMode);
        }
        
        const movieCardButton = e.target.closest('[data-movie-id]');
        if (movieCardButton) {
            const movieId = parseInt(movieCardButton.dataset.movieId);
            showMovieDetails(movieId);
        }
    });

    document.getElementById('authModal').addEventListener('click', (e) => {
        if (e.target.id === 'authModal') closeAuthModal();
    });
}

function setupMobileMenu() {
    const toggle = document.getElementById('mobileMenuToggle');
    const navLinks = document.getElementById('navLinks');
    toggle.addEventListener('click', () => navLinks.classList.toggle('active'));
}

function renderPage(page) {
    const mainContent = document.getElementById('mainContent');
    document.querySelectorAll('.error-message, .success-message').forEach(msg => msg.remove());

    switch(page) {
        case 'home': renderHomePage(); break;
        case 'movies': renderMoviesPage(); break;
        case 'bookings': renderBookingsPage(); break;
        case 'agencyDashboard': renderAgencyDashboard(); break;
        case 'manageTheaters': renderManageTheatersPage(); break;
        case 'manageMovies': renderManageMoviesPage(); break;
        case 'manageScreenings': renderManageScreeningsPage(); break;
        default: renderHomePage();
    }
    window.scrollTo(0, 0);
}

async function fetchMoviesFromBackend(cityId = null) {
    const url = cityId ? `${API_BASE_URL}/movies/by_city/${cityId}` : `${API_BASE_URL}/movies`;
    try {
        const response = await fetch(url, { credentials: 'include' });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const data = await response.json();
        moviesData = data.map(movie => {
            const screenings = movie.screenings || [];
            let startingPrice = "N/A";
            if (screenings.length > 0) {
                const prices = screenings.map(s => parseFloat(s.price));
                const minPrice = Math.min(...prices);
                startingPrice = `₹${(minPrice * USD_TO_INR_RATE).toFixed(2)}`;
            }

            return {
                id: movie.movie_id,
                title: movie.title,
                genre: movie.genre,
                duration: `${movie.duration_minutes} min`,
                poster: movie.poster_url || "https://via.placeholder.com/400x600.png?text=No+Image",
                description: movie.description,
                screenings: screenings,
                startingPrice: startingPrice
            };
        });
        if (document.getElementById('moviesGrid')) {
             document.getElementById('moviesGrid').innerHTML = renderMovieCards(moviesData);
        }
    } catch (error) {
        console.error("Error fetching movies:", error);
    }
}

async function renderHomePage() {
    mainContent.innerHTML = `
        <section class="hero-section">
            <div class="container hero-content">
                <h1>Book Your Movie Tickets Online</h1>
                <p>Experience the magic of cinema from the comfort of your home</p>
                <div class="search-bar">
                    <input type="text" id="searchInput" placeholder="Search for movies..."><button class="btn" onclick="searchMovies()"><i class="fas fa-search"></i> Search</button>
                </div>
            </div>
        </section>
        <div class="container"><h2 class="section-title">Featured Movies</h2><div class="movies-grid" id="moviesGrid"></div></div>
    `;
    setupSearchFunction();
    await fetchMoviesFromBackend(document.getElementById('citySelectHeader').value || null);
}

function setupSearchFunction() {
    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
        searchInput.addEventListener('input', (e) => {
            const query = e.target.value.toLowerCase();
            const filtered = moviesData.filter(movie => movie.title.toLowerCase().includes(query) || movie.genre.toLowerCase().includes(query));
            document.getElementById('moviesGrid').innerHTML = renderMovieCards(filtered);
        });
    }
}

function searchMovies() {
    const query = document.getElementById('searchInput').value.toLowerCase();
    const filtered = moviesData.filter(movie => movie.title.toLowerCase().includes(query) || movie.genre.toLowerCase().includes(query));
    document.getElementById('moviesGrid').innerHTML = renderMovieCards(filtered);
}

async function renderMoviesPage() {
    mainContent.innerHTML = `
        <div class="container"><h2 class="section-title">All Movies</h2><div class="movies-grid" id="moviesGrid"></div></div>
    `;
    await fetchMoviesFromBackend(document.getElementById('citySelectHeader').value || null);
}

async function populateCityDropdown(selectId = 'citySelect') {
    const citySelect = document.getElementById(selectId);
    if (!citySelect) return;
    try {
        const response = await fetch(`${API_BASE_URL}/cities`, { credentials: 'include' });
        if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
        
        const cities = await response.json();
        citySelect.innerHTML = `<option value="">${selectId === 'citySelectHeader' ? 'All Cities' : '-- Select a City --'}</option>` 
            + cities.map(city => `<option value="${city.city_id}">${city.name}</option>`).join('');

        const storedCityId = localStorage.getItem('selectedCityId');
        if (storedCityId && citySelect.querySelector(`option[value="${storedCityId}"]`)) {
            citySelect.value = storedCityId;
        }
        if (citySelect.value) await handleCityChange({ target: citySelect });
    } catch (error) {
        console.error("Error populating cities:", error);
    }
}

async function handleCityChange(event) {
    const cityId = event.target.value;
    localStorage.setItem('selectedCityId', cityId); 
    await fetchMoviesFromBackend(cityId);
    document.querySelectorAll('select[id^="citySelect"]').forEach(select => {
        if (select.id !== event.target.id) select.value = cityId;
    });
}

function renderMovieCards(movies) {
    if (movies.length === 0) return `<div class="empty-state" style="grid-column: 1/-1;"><i class="fas fa-film"></i><p>No movies found</p></div>`;
    return movies.map(movie => `
        <div class="movie-card">
            <img src="${movie.poster}" alt="${movie.title}" class="movie-poster">
            <div class="movie-info">
                <h3 class="movie-title">${movie.title}</h3>
                <div class="movie-meta"><span>${movie.duration}</span></div>
                <p style="color: var(--text-secondary); font-size: 0.9rem; margin-bottom: 1rem;">${movie.genre}</p>
                <button class="btn" data-movie-id="${movie.id}">Book Now</button>
            </div>
        </div>
    `).join('');
}

function showMovieDetails(movieId) {
    selectedMovie = moviesData.find(m => m.id === movieId);
    if (!selectedMovie) return;
    mainContent.innerHTML = `
        <div class="movie-detail-container">
            <div class="back-link">
                <button class="btn btn-secondary" onclick="renderPage('home')"><i class="fas fa-arrow-left"></i> Back to List</button>
            </div>
            <div class="movie-detail-header">
                <img src="${selectedMovie.poster}" alt="${selectedMovie.title}" class="movie-detail-poster">
                <div class="movie-detail-info">
                    <h1>${selectedMovie.title}</h1>
                    <div class="movie-badges">
                        <span class="badge"><i class="fas fa-clock"></i> ${selectedMovie.duration}</span>
                        <span class="badge"><i class="fas fa-tag"></i> ${selectedMovie.genre}</span>
                        <span class="badge"><i class="fas fa-rupee-sign"></i> Starts from ${selectedMovie.startingPrice}</span>
                    </div>
                    <p>${selectedMovie.description}</p>
                </div>
            </div>
            <div class="showtimes-section">
                <h2>Select Showtime</h2>
                <div class="showtimes-grid">
                    ${selectedMovie.screenings.map(s => `
                        <button class="showtime-btn" onclick="selectShowtime('${s.screening_id}', '${s.start_time}', '${s.price}')">
                            ${new Date(s.start_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                            <br>@ ${s.theater_name} (Screen ${s.screen_number})
                        </button>
                    `).join('')}
                </div>
            </div>
            <div style="text-align: center; margin-top: 2rem;"><button class="btn" onclick="proceedToSeatSelection()" id="proceedBtn" disabled>Proceed to Seat Selection</button></div>
        </div>
    `;
}

function selectShowtime(screeningId, showtime, price) {
    selectedShowtime = { id: screeningId, time: showtime, price: parseFloat(price) };
    document.querySelectorAll('.showtime-btn').forEach(btn => btn.classList.remove('selected'));
    const targetButton = Array.from(document.querySelectorAll('.showtime-btn')).find(btn => btn.onclick.toString().includes(screeningId));
    if (targetButton) targetButton.classList.add('selected');
    document.getElementById('proceedBtn').disabled = false;
}

function proceedToSeatSelection() {
    if (!currentUser) { alert('Please login to book tickets'); showAuthModal('user', 'login'); return; }
    if (!selectedShowtime) { alert('Please select a showtime'); return; }
    renderSeatSelection();
}

async function renderSeatSelection() {
    selectedSeats = [];
    let bookedSeats = [];
    try {
        const response = await fetch(`${API_BASE_URL}/screenings/${selectedShowtime.id}/booked_seats`, { credentials: 'include' });
        if (response.ok) bookedSeats = await response.json();
    } catch (error) { console.error('Error fetching booked seats:', error); }

    mainContent.innerHTML = `
        <div class="seat-selection-container">
            <div class="back-link">
                <button class="btn btn-secondary" onclick="showMovieDetails(${selectedMovie.id})"><i class="fas fa-arrow-left"></i> Back to Showtimes</button>
            </div>
            <h2 class="section-title">${selectedMovie.title} - ${formatDate(selectedShowtime.time)}</h2>
            <div class="screen">SCREEN</div>
            <div class="seat-legend">
                <div class="legend-item"><div class="legend-box" style="background: var(--seat-available);"></div><span>Available</span></div>
                <div class="legend-item"><div class="legend-box" style="background: var(--seat-selected);"></div><span>Selected</span></div>
                <div class="legend-item"><div class="legend-box" style="background: var(--seat-booked);"></div><span>Booked</span></div>
            </div>
            <div class="seats-grid">${generateSeats(80, bookedSeats)}</div>
            <div class="booking-summary">
                <div class="summary-row"><span>Selected Seats:</span><span id="selectedSeatsDisplay">None</span></div>
                <div class="summary-row"><span>Number of Tickets:</span><span id="ticketCount">0</span></div>
                <div class="summary-row"><span>Price per Ticket:</span><span>₹${(selectedShowtime.price * USD_TO_INR_RATE).toFixed(2)}</span></div>
                <div class="summary-row"><span>Total Amount:</span><span id="totalAmount">₹0.00</span></div>
                <button class="btn" onclick="confirmBooking()" style="width: 100%; margin-top: 1rem;">Confirm Booking</button>
            </div>
        </div>
    `;
    setupSeatSelection();
}

function generateSeats(total, bookedSeats) {
    let html = '';
    for (let i = 1; i <= total; i++) {
        const row = String.fromCharCode(65 + Math.floor((i - 1) / 10));
        const seat = ((i - 1) % 10) + 1;
        const seatNumber = `${row}${seat}`;
        const isBooked = bookedSeats.includes(seatNumber);
        html += `<div class="seat ${isBooked ? 'booked' : ''}" data-seat="${seatNumber}">${seatNumber}</div>`;
    }
    return html;
}

function setupSeatSelection() {
    document.querySelectorAll('.seat:not(.booked)').forEach(seat => {
        seat.addEventListener('click', () => {
            const seatNumber = seat.dataset.seat;
            const index = selectedSeats.indexOf(seatNumber);
            if (index > -1) {
                selectedSeats.splice(index, 1);
                seat.classList.remove('selected');
            } else {
                selectedSeats.push(seatNumber);
                seat.classList.add('selected');
            }
            updateBookingSummary();
        });
    });
}

function updateBookingSummary() {
    const count = selectedSeats.length;
    const total = count * selectedShowtime.price * USD_TO_INR_RATE;
    document.getElementById('selectedSeatsDisplay').textContent = count > 0 ? selectedSeats.join(', ') : 'None';
    document.getElementById('ticketCount').textContent = count;
    document.getElementById('totalAmount').textContent = `₹${total.toFixed(2)}`;
}

async function confirmBooking() {
    if (selectedSeats.length === 0) { alert('Please select at least one seat'); return; }
    if (!currentUser) { alert('You must be logged in to book a ticket.'); showAuthModal('user', 'login'); return; }
    
    try {
        const response = await fetch(`${API_BASE_URL}/bookings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ user_id: currentUser.id, screening_id: selectedShowtime.id, seats: selectedSeats }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Failed to create booking.');
        
        const screeningInfo = selectedMovie.screenings.find(s => s.screening_id == selectedShowtime.id);
        if (!screeningInfo) throw new Error("Could not find screening info to generate ticket.");

        renderTicket({
            id: result.transaction_id,
            movieTitle: selectedMovie.title,
            theater: screeningInfo.theater_name,
            showtime: selectedShowtime.time,
            seats: selectedSeats,
            totalAmount: selectedSeats.length * selectedShowtime.price
        });
    } catch (error) {
        console.error("Error during booking:", error);
        alert(`Booking failed: ${error.message}`);
    }
}

function renderTicket(booking) {
    mainContent.innerHTML = `
        <div class="ticket-container">
            <div class="ticket">
                <div class="ticket-header"><h2><i class="fas fa-ticket-alt"></i> Booking Confirmed!</h2><p style="color: var(--success-color);">Your ticket has been booked successfully</p></div>
                <div class="ticket-details">
                    <div class="ticket-row"><span>Movie:</span><span>${booking.movieTitle}</span></div>
                    <div class="ticket-row"><span>Theater:</span><span>${booking.theater}</span></div>
                    <div class="ticket-row"><span>Date & Time:</span><span>${formatDate(booking.showtime)}</span></div>
                    <div class="ticket-row"><span>Seats:</span><span>${booking.seats.join(', ')}</span></div>
                    <div class="ticket-row"><span>Total Amount:</span><span>₹${(booking.totalAmount * USD_TO_INR_RATE).toFixed(2)}</span></div>
                    <div class="ticket-row"><span>Booking ID:</span><span>#${booking.id}</span></div>
                </div>
                <div class="qr-code"><div class="qr-placeholder"><i class="fas fa-qrcode"></i></div><p style="color: var(--text-secondary); margin-top: 1rem;">Scan at theater entrance</p></div>
                <div class="ticket-actions">
                    <button class="btn" onclick="downloadTicket()"><i class="fas fa-download"></i> Download</button>
                    <button class="btn btn-secondary" onclick="renderPage('home')"><i class="fas fa-home"></i> Home</button>
                </div>
            </div>
        </div>
    `;
}

function downloadTicket() { alert('Ticket download feature will be available soon!'); }

async function renderBookingsPage() {
    if (!currentUser) { showAuthModal('user', 'login'); return; }
    mainContent.innerHTML = `<div class="bookings-container"><h2 class="section-title">My Bookings</h2><div id="bookingsList">Loading...</div></div>`;
    
    try {
        const response = await fetch(`${API_BASE_URL}/user/bookings`, {credentials: 'include'});
        if (!response.ok) throw new Error((await response.json()).error || 'Failed to fetch bookings.');
        
        const bookings = await response.json();
        const bookingsListDiv = document.getElementById('bookingsList');
        if (bookings.length === 0) {
            bookingsListDiv.innerHTML = `<div class="empty-state"><i class="fas fa-ticket-alt"></i><p>You haven't booked any tickets yet</p><button class="btn" onclick="renderPage('movies')">Browse Movies</button></div>`;
            return;
        }

        const groupedBookings = bookings.reduce((acc, b) => {
            if (!acc[b.transaction_id]) {
                acc[b.transaction_id] = {
                    ...b,
                    seats: [b.seat_number]
                };
            } else {
                acc[b.transaction_id].seats.push(b.seat_number);
            }
            return acc;
        }, {});

        bookingsListDiv.innerHTML = Object.values(groupedBookings).map(b => `
            <div class="booking-card">
                <img src="${b.poster_url || 'https://via.placeholder.com/100x150'}" alt="${b.movie_title}" class="booking-poster">
                <div class="booking-details">
                    <h3>${b.movie_title}</h3>
                    <p class="booking-meta"><i class="fas fa-calendar"></i> ${formatDate(b.start_time)}</p>
                    <p class="booking-meta"><i class="fas fa-couch"></i> Seats: ${b.seats.join(', ')}</p>
                    <p class="booking-meta"><i class="fas fa-building"></i> ${b.theater_name}</p>
                </div>
                <div class="booking-actions">
                     <p style="font-size: 1.2rem; color: var(--text-secondary);">Transaction ID:</p>
                     <p style="font-size: 0.8rem; font-weight: bold; color: var(--primary-color); word-break: break-all;">${b.transaction_id}</p>
                    <button class="btn-danger" onclick="cancelBooking('${b.transaction_id}')" style="margin-top: 1rem;">Cancel Booking</button>
                </div>
            </div>
        `).join('');
    } catch (error) {
        document.getElementById('bookingsList').innerHTML = `<p class="error-message">${error.message}</p>`;
    }
}

async function cancelBooking(transactionId) {
    if (!confirm('Are you sure you want to cancel this entire booking?')) return;

    try {
        const response = await fetch(`${API_BASE_URL}/bookings/${transactionId}`, {
            method: 'DELETE',
            credentials: 'include'
        });

        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Failed to cancel booking.');

        alert('Booking canceled successfully!');
        await renderBookingsPage();
    } catch (error) {
        alert(`Error: ${error.message}`);
    }
}

function handleLogout() {
    currentUser = null;
    localStorage.removeItem('currentUser');
    updateUIs();
    renderPage('home');
}

function handleAgencyLogout() {
    currentAgency = null;
    localStorage.removeItem('currentAgency');
    updateUIs();
    renderPage('home');
}

function showAuthModal(authType = 'user', authMode = 'login') {
    const authModal = document.getElementById('authModal');
    authModal.style.display = 'flex';
    document.querySelectorAll('.auth-toggle-btn').forEach(btn => btn.classList.remove('active'));
    document.querySelector(`.auth-toggle-btn[data-auth-type="${authType}"]`).classList.add('active');

    const authToggleContainer = document.querySelector('.auth-toggle-container');
    if (authToggleContainer) {
        authToggleContainer.classList.toggle('slide-right', authType === 'agency');
    }

    document.getElementById('userAuthForms').classList.toggle('active', authType === 'user');
    document.getElementById('agencyAuthForms').classList.toggle('active', authType === 'agency');
    toggleAuthMode(authType, authMode);
}

function closeAuthModal() { document.getElementById('authModal').style.display = 'none'; }
function toggleAuthType(type) { showAuthModal(type, 'login'); }

function toggleAuthMode(authType, mode) {
    document.querySelectorAll(`#${authType}AuthForms .auth-mode-btn`).forEach(btn => btn.classList.remove('active'));
    document.querySelector(`#${authType}AuthForms .auth-mode-btn[data-auth-mode="${mode}"]`).classList.add('active');
    document.getElementById(`${authType}LoginBox`).classList.toggle('active', mode === 'login');
    document.getElementById(`${authType}RegisterBox`).classList.toggle('active', mode === 'register');

    const authModeToggleContainer = document.querySelector(`#${authType}AuthForms .auth-mode-toggle`);
    if (authModeToggleContainer) {
        authModeToggleContainer.classList.toggle('slide-right', mode === 'register');
    }
}

async function handleLogin(event) {
    event.preventDefault();
    const [email_or_username, password, messageDiv] = [document.getElementById('loginEmail').value, document.getElementById('loginPassword').value, document.getElementById('userLoginMessage')];
    try {
        const response = await fetch(`${API_BASE_URL}/user/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email_or_username, password }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Login failed');
        currentUser = { id: result.user_id, name: result.username };
        localStorage.setItem('currentUser', JSON.stringify(currentUser));
        updateUIs();
        messageDiv.innerHTML = '<div class="success-message">Login successful!</div>';
        closeAuthModal();
        renderPage('home');
    } catch (error) {
        messageDiv.innerHTML = `<div class="error-message">${error.message}</div>`;
    }
}

async function handleRegister(event) {
    event.preventDefault();
    const [name, email, password, confirmPassword, messageDiv] = [document.getElementById('registerName').value, document.getElementById('registerEmail').value, document.getElementById('registerPassword').value, document.getElementById('registerConfirmPassword').value, document.getElementById('userRegisterMessage')];
    if (password !== confirmPassword) { messageDiv.innerHTML = '<div class="error-message">Passwords do not match</div>'; return; }
    try {
        const response = await fetch(`${API_BASE_URL}/user/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ username: name, email, password }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Registration failed');
        messageDiv.innerHTML = '<div class="success-message">Registration successful! Please login.</div>';
        toggleAuthMode('user', 'login');
    } catch (error) {
        messageDiv.innerHTML = `<div class="error-message">${error.message}</div>`;
    }
}

async function handleAgencyLogin(event) {
    event.preventDefault();
    const [email, password, messageDiv] = [document.getElementById('agencyLoginEmail').value, document.getElementById('agencyLoginPassword').value, document.getElementById('agencyLoginMessage')];
    try {
        const response = await fetch(`${API_BASE_URL}/agency/login`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ email, password }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Login failed');
        currentAgency = { id: result.agency_id, name: result.agency_name };
        localStorage.setItem('currentAgency', JSON.stringify(currentAgency));
        updateUIs();
        messageDiv.innerHTML = '<div class="success-message">Login successful!</div>';
        closeAuthModal();
        renderPage('agencyDashboard');
    } catch (error) {
        messageDiv.innerHTML = `<div class="error-message">${error.message}</div>`;
    }
}

async function handleAgencyRegister(event) {
    event.preventDefault();
    const [name, email, password, confirmPassword, messageDiv] = [document.getElementById('agencyRegisterName').value, document.getElementById('agencyRegisterEmail').value, document.getElementById('agencyRegisterPassword').value, document.getElementById('agencyRegisterConfirmPassword').value, document.getElementById('agencyRegisterMessage')];
    if (password !== confirmPassword) { messageDiv.innerHTML = '<div class="error-message">Passwords do not match</div>'; return; }
    try {
        const response = await fetch(`${API_BASE_URL}/agency/register`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ name, email, password }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Registration failed');
        messageDiv.innerHTML = '<div class="success-message">Registration successful! Please login.</div>';
        toggleAuthMode('agency', 'login');
    } catch (error) {
        messageDiv.innerHTML = `<div class="error-message">${error.message}</div>`;
    }
}

function renderAgencyDashboard() {
    if (!currentAgency) { showAuthModal('agency', 'login'); return; }
    mainContent.innerHTML = `<div class="container"><h2 class="section-title">Agency Dashboard</h2><p>Welcome, ${currentAgency.name}!</p></div>`;
}

async function renderManageTheatersPage() {
    if (!currentAgency) { showAuthModal('agency', 'login'); return; }
    mainContent.innerHTML = `
        <div class="container">
            <div class="management-header"><h2 class="section-title">Your Theaters</h2><button id="addTheaterBtn" class="btn"><i class="fas fa-plus"></i> Add New Theater</button></div>
            <div id="theatersList" class="management-list-full">Loading...</div>
        </div>
    `;
    await loadAgencyTheaters();
    document.getElementById('addTheaterBtn').addEventListener('click', openAddTheaterModal);
}

async function openAddTheaterModal() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content">
            <span class="close-button">&times;</span>
            <h2 class="section-title">Add a New Theater</h2>
            <form id="addTheaterForm">
                <div class="form-group"><label for="theaterName">Theater Name</label><input type="text" id="theaterName" required></div>
                <div class="form-group"><label for="theaterAddress">Address</label><input type="text" id="theaterAddress" required></div>
                <div class="form-group"><label for="theaterCity">City</label><select id="theaterCity" required></select></div>
                <button type="submit" class="btn">Add Theater</button>
            </form>
        </div>
    `;
    document.body.appendChild(modal);
    const closeModal = () => document.body.removeChild(modal);
    modal.querySelector('.close-button').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    await populateCityDropdown('theaterCity');
    modal.querySelector('#addTheaterForm').addEventListener('submit', async (e) => {
        await handleAddTheater(e);
        const didErrorOccur = modal.querySelector('.error-message');
        if (!didErrorOccur) closeModal();
    });
}

async function loadAgencyTheaters() {
    const theatersListDiv = document.getElementById('theatersList');
    try {
        const response = await fetch(`${API_BASE_URL}/agency/theaters`, { credentials: 'include' });
        if (!response.ok) throw new Error((await response.json()).error || 'Failed to fetch theaters.');
        const theaters = await response.json();
        if (theaters.length === 0) { theatersListDiv.innerHTML = '<p>You have not added any theaters yet.</p>'; return; }
        theatersListDiv.innerHTML = theaters.map(theater => `
            <div class="mgmt-card">
                <div class="mgmt-card-content">
                    <div class="mgmt-card-details">
                        <div class="mgmt-card-text">
                            <h4>${theater.name}</h4>
                            <p>${theater.address}, ${theater.city_name}</p>
                        </div>
                    </div>
                    <div class="mgmt-card-actions">
                         <button class="btn btn-secondary" onclick="viewTheaterScreens(${theater.theater_id})">Manage Screens</button>
                         <button class="btn-danger" onclick="deleteTheater(${theater.theater_id})">Delete</button>
                    </div>
                </div>
            </div>
        `).join('');
    } catch (error) { theatersListDiv.innerHTML = `<p class="error-message">${error.message}</p>`; }
}

async function handleAddTheater(event) {
    event.preventDefault();
    const [name, address, city_id] = [document.getElementById('theaterName').value, document.getElementById('theaterAddress').value, document.getElementById('theaterCity').value];
    try {
        const response = await fetch(`${API_BASE_URL}/agency/theaters`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify({ name, address, city_id }),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Failed to add theater.');
        alert('Theater added successfully!');
        await loadAgencyTheaters();
    } catch (error) { alert(`Error: ${error.message}`); }
}

async function deleteTheater(theaterId) {
    if (!confirm('Are you sure you want to delete this theater and all its screens and screenings? This action cannot be undone.')) return;
    try {
        const response = await fetch(`${API_BASE_URL}/agency/theaters/${theaterId}`, { method: 'DELETE', credentials: 'include' });
        if (!response.ok) throw new Error((await response.json()).error || 'Failed to delete theater.');
        alert('Theater deleted successfully!');
        await loadAgencyTheaters();
    } catch (error) { alert(`Error: ${error.message}`); }
}

async function viewTheaterScreens(theaterId) {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content">
            <span class="close-button">&times;</span>
            <h2 class="section-title">Manage Screens for Theater ${theaterId}</h2>
            <div class="management-page">
                <div class="management-list" id="screensListContainer"><h3>Existing Screens</h3><div id="screensList">Loading...</div></div>
                <div class="management-form">
                    <h3>Add New Screen</h3>
                    <form id="addScreenForm">
                         <div class="form-group"><label for="screenNumber">Screen Number</label><input type="number" id="screenNumber" required></div>
                         <div class="form-group"><label for="screenCapacity">Capacity</label><input type="number" id="screenCapacity" value="100" required></div>
                         <button type="submit" class="btn">Add Screen</button>
                    </form>
                </div>
            </div>
        </div>
    `;
    document.body.appendChild(modal);
    const closeModal = () => document.body.removeChild(modal);
    modal.querySelector('.close-button').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };

    const screensListDiv = modal.querySelector('#screensList');
    try {
        const screensResponse = await fetch(`${API_BASE_URL}/agency/theaters/${theaterId}/screens`, { credentials: 'include' });
        if (!screensResponse.ok) throw new Error('Could not load screens.');
        const screens = await screensResponse.json();
        screensListDiv.innerHTML = screens.length > 0
            ? screens.map(s => `<div class="list-item-small"><span>Screen ${s.screen_number} (Capacity: ${s.capacity})</span><button class="btn-danger-small" onclick="deleteScreen(${theaterId}, ${s.screen_id})">X</button></div>`).join('')
            : '<p>No screens added yet.</p>';
    } catch(e) { screensListDiv.innerHTML = '<p class="error-message">Could not load screens.</p>'; }

    modal.querySelector('#addScreenForm').addEventListener('submit', async (e) => {
        e.preventDefault();
        const [screen_number, capacity] = [document.getElementById('screenNumber').value, document.getElementById('screenCapacity').value];
        try {
            const addResponse = await fetch(`${API_BASE_URL}/agency/theaters/${theaterId}/screens`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                credentials: 'include',
                body: JSON.stringify({ screen_number, capacity }),
            });
            const result = await addResponse.json();
            if (!addResponse.ok) throw new Error(result.error || 'Failed to add screen.');
            alert('Screen added!');
            closeModal();
            viewTheaterScreens(theaterId);
        } catch (error) { alert(`Error: ${error.message}`); }
    });
}

async function deleteScreen(theaterId, screenId) {
     if (!confirm('Are you sure you want to delete this screen? All associated screenings will be lost.')) return;
    try {
        const deleteResponse = await fetch(`${API_BASE_URL}/agency/theaters/${theaterId}/screens/${screenId}`, { method: 'DELETE', credentials: 'include' });
        if (!deleteResponse.ok) throw new Error((await deleteResponse.json()).error || 'Failed to delete screen.');
        alert('Screen deleted!');
        document.querySelector('.modal').remove();
        viewTheaterScreens(theaterId);
    } catch(e) { alert(`Error: ${e.message}`); }
}

async function renderManageMoviesPage() {
    if (!currentAgency) { showAuthModal('agency', 'login'); return; }
    mainContent.innerHTML = `
        <div class="container">
            <div class="management-header"><h2 class="section-title">Your Movie Catalog</h2><button id="addMovieBtn" class="btn"><i class="fas fa-plus"></i> Add New Movie</button></div>
            <div id="moviesList" class="management-list-full mgmt-movies-grid">Loading...</div>
        </div>
    `;
    await loadAgencyMovies();
    document.getElementById('addMovieBtn').addEventListener('click', openAddMovieModal);
}

async function openAddMovieModal() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content">
            <span class="close-button">&times;</span>
            <h2 class="section-title">Add a New Movie</h2>
            <form id="addMovieForm">
                <div class="form-group"><label for="movieTitle">Title</label><input type="text" id="movieTitle" required></div>
                <div class="form-group"><label for="movieDescription">Description</label><textarea id="movieDescription" rows="3" required></textarea></div>
                <div class="form-group"><label for="movieGenre">Genre</label><input type="text" id="movieGenre" required></div>
                <div class="form-group"><label for="movieDuration">Duration (minutes)</label><input type="number" id="movieDuration" required></div>
                <div class="form-group"><label for="moviePosterUrl">Poster URL</label><input type="url" id="moviePosterUrl"></div>
                <div class="form-group"><label for="movieReleaseDate">Release Date</label><input type="date" id="movieReleaseDate"></div>
                <button type="submit" class="btn">Add Movie</button>
            </form>
        </div>
    `;
    document.body.appendChild(modal);
    const closeModal = () => document.body.removeChild(modal);
    modal.querySelector('.close-button').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    modal.querySelector('#addMovieForm').addEventListener('submit', async (e) => {
        await handleAddMovie(e);
        const didErrorOccur = modal.querySelector('.error-message');
        if (!didErrorOccur) closeModal();
    });
}

async function loadAgencyMovies() {
    const moviesListDiv = document.getElementById('moviesList');
    try {
        const response = await fetch(`${API_BASE_URL}/agency/movies`, { credentials: 'include' });
        if (!response.ok) throw new Error((await response.json()).error || 'Failed to fetch movies.');
        const movies = await response.json();
        if (movies.length === 0) { moviesListDiv.innerHTML = '<p>You have not added any movies yet.</p>'; return; }
        moviesListDiv.innerHTML = movies.map(movie => `
            <div class="mgmt-card">
                <div class="mgmt-card-content">
                    <div class="mgmt-card-details">
                        <img src="${movie.poster_url || 'https://via.placeholder.com/60x90.png?text=No+Img'}" alt="Poster">
                        <div class="mgmt-card-text">
                            <h4>${movie.title}</h4>
                            <p>${movie.genre} | ${movie.duration_minutes} min</p>
                        </div>
                    </div>
                    <div class="mgmt-card-actions">
                         <button class="btn-danger" onclick="deleteMovie(${movie.movie_id})">Delete</button>
                    </div>
                </div>
            </div>
        `).join('');
    } catch (error) { moviesListDiv.innerHTML = `<p class="error-message">${error.message}</p>`; }
}

async function handleAddMovie(event) {
    event.preventDefault();
    const movieData = {
        title: document.getElementById('movieTitle').value,
        description: document.getElementById('movieDescription').value,
        genre: document.getElementById('movieGenre').value,
        duration_minutes: document.getElementById('movieDuration').value,
        poster_url: document.getElementById('moviePosterUrl').value,
        release_date: document.getElementById('movieReleaseDate').value
    };
    try {
        const response = await fetch(`${API_BASE_URL}/agency/movies`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(movieData),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Failed to add movie.');
        alert('Movie added successfully!');
        await loadAgencyMovies();
    } catch (error) { alert(`Error: ${error.message}`); }
}

async function deleteMovie(movieId) {
    if (!confirm('Are you sure you want to delete this movie? This will also delete all associated screenings.')) return;
    try {
        const response = await fetch(`${API_BASE_URL}/agency/movies/${movieId}`, { method: 'DELETE', credentials: 'include' });
        if (!response.ok) throw new Error((await response.json()).error || 'Failed to delete movie.');
        alert('Movie deleted successfully!');
        await loadAgencyMovies();
    } catch (error) { alert(`Error: ${error.message}`); }
}

async function renderManageScreeningsPage() {
    if (!currentAgency) { showAuthModal('agency', 'login'); return; }
    mainContent.innerHTML = `
         <div class="container">
            <div class="management-header"><h2 class="section-title">Your Scheduled Screenings</h2><button id="addScreeningBtn" class="btn"><i class="fas fa-plus"></i> Schedule New Screening</button></div>
            <div id="screeningsList" class="management-list-full">Loading...</div>
        </div>
    `;
    await loadAgencyScreenings();
    document.getElementById('addScreeningBtn').addEventListener('click', openAddScreeningModal);
}

async function openAddScreeningModal() {
    const modal = document.createElement('div');
    modal.className = 'modal';
    modal.style.display = 'flex';
    modal.innerHTML = `
        <div class="modal-content">
            <span class="close-button">&times;</span><h2 class="section-title">Schedule a New Screening</h2>
            <form id="addScreeningForm">
                <div class="form-group"><label for="screeningMovie">Movie</label><select id="screeningMovie" required></select></div>
                <div class="form-group"><label for="screeningTheater">Theater</label><select id="screeningTheater" required></select></div>
                <div class="form-group"><label for="screeningScreen">Screen</label><select id="screeningScreen" required></select></div>
                <div class="form-group"><label for="screeningStartTime">Start Time</label><input type="datetime-local" id="screeningStartTime" required></div>
                <div class="form-group"><label for="screeningEndTime">End Time</label><input type="datetime-local" id="screeningEndTime" required></div>
                <div class="form-group"><label for="screeningPrice">Price</label><input type="number" step="0.01" id="screeningPrice" required></div>
                <button type="submit" class="btn">Add Screening</button>
            </form>
        </div>
    `;
    document.body.appendChild(modal);
    const closeModal = () => document.body.removeChild(modal);
    modal.querySelector('.close-button').onclick = closeModal;
    modal.onclick = (e) => { if (e.target === modal) closeModal(); };
    await populateScreeningDropdowns();
    modal.querySelector('#addScreeningForm').addEventListener('submit', async (e) => {
        await handleAddScreening(e);
        const didErrorOccur = modal.querySelector('.error-message');
        if (!didErrorOccur) closeModal();
    });
}

async function populateScreeningDropdowns() {
    const movieSelect = document.getElementById('screeningMovie');
    const theaterSelect = document.getElementById('screeningTheater');
    const screenSelect = document.getElementById('screeningScreen');
    
    try {
        const [moviesResponse, theatersResponse] = await Promise.all([
            fetch(`${API_BASE_URL}/agency/movies`, { credentials: 'include' }),
            fetch(`${API_BASE_URL}/agency/theaters`, { credentials: 'include' })
        ]);
        if (!moviesResponse.ok) throw new Error('Failed to load movies.');
        if (!theatersResponse.ok) throw new Error('Failed to load theaters.');

        const movies = await moviesResponse.json();
        const theaters = await theatersResponse.json();

        movieSelect.innerHTML = '<option value="">-- Select Movie --</option>' + movies.map(m => `<option value="${m.movie_id}">${m.title}</option>`).join('');
        theaterSelect.innerHTML = '<option value="">-- Select Theater --</option>' + theaters.map(t => `<option value="${t.theater_id}">${t.name}</option>`).join('');
        
        theaterSelect.addEventListener('change', async (e) => {
            const theaterId = e.target.value;
            screenSelect.innerHTML = '<option value="">Loading...</option>';
            if (!theaterId) {
                screenSelect.innerHTML = '<option value="">-- Select Theater First --</option>';
                return;
            }
            try {
                const screensResponse = await fetch(`${API_BASE_URL}/agency/theaters/${theaterId}/screens`, { credentials: 'include' });
                if (!screensResponse.ok) throw new Error('Failed to load screens for the selected theater.');
                const screens = await screensResponse.json();
                screenSelect.innerHTML = '<option value="">-- Select Screen --</option>' + screens.map(s => `<option value="${s.screen_id}">Screen ${s.screen_number}</option>`).join('');
            } catch (error) {
                screenSelect.innerHTML = `<option value="">Error loading screens</option>`;
                console.error(error);
            }
        });
        screenSelect.innerHTML = '<option value="">-- Select Theater First --</option>';
    } catch(error) {
        console.error("Error populating dropdowns:", error);
        movieSelect.innerHTML = `<option value="">Error</option>`;
        theaterSelect.innerHTML = `<option value="">Error</option>`;
    }
}

async function handleAddScreening(event) {
    event.preventDefault();
    const screeningData = {
        movie_id: document.getElementById('screeningMovie').value,
        screen_id: document.getElementById('screeningScreen').value,
        start_time: document.getElementById('screeningStartTime').value,
        end_time: document.getElementById('screeningEndTime').value,
        price: document.getElementById('screeningPrice').value,
    };
    try {
        const response = await fetch(`${API_BASE_URL}/agency/screenings`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            credentials: 'include',
            body: JSON.stringify(screeningData),
        });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error || 'Failed to add screening.');
        alert('Screening added successfully!');
        await loadAgencyScreenings();
    } catch (error) { alert(`Error: ${error.message}`); }
}

async function loadAgencyScreenings() {
    const screeningsListDiv = document.getElementById('screeningsList');
    try {
        const response = await fetch(`${API_BASE_URL}/agency/screenings`, { credentials: 'include' });
        if (!response.ok) throw new Error((await response.json()).error || 'Failed to fetch screenings.');
        const screenings = await response.json();
        if (screenings.length === 0) {
            screeningsListDiv.innerHTML = '<p>You have not scheduled any screenings yet.</p>';
            return;
        }
        screeningsListDiv.innerHTML = screenings.map(s => `
            <div class="mgmt-card">
                <div class="mgmt-card-content">
                    <div class="mgmt-card-details">
                        <div class="mgmt-card-text">
                            <h4>${s.movie_title}</h4>
                            <p>Screen ${s.screen_number} at ${s.theater_name} | ${formatDate(s.start_time)}</p>
                        </div>
                    </div>
                    <div class="mgmt-card-actions">
                        <button class="btn-danger" onclick="deleteScreening(${s.screening_id})">Delete</button>
                    </div>
                </div>
            </div>
        `).join('');
    } catch (error) { screeningsListDiv.innerHTML = `<p class="error-message">${error.message}</p>`; }
}

async function deleteScreening(screeningId) {
    if (!confirm('Are you sure you want to delete this screening?')) return;
    try {
        const response = await fetch(`${API_BASE_URL}/agency/screenings/${screeningId}`, { method: 'DELETE', credentials: 'include' });
        if (!response.ok) throw new Error((await response.json()).error || 'Failed to delete screening.');
        alert('Screening deleted successfully!');
        await loadAgencyScreenings();
    } catch (error) { alert(`Error: ${error.message}`); }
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

document.addEventListener('DOMContentLoaded', init);