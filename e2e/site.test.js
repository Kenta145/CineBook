// Drives the running site in a real browser. Start it first with scripts/dev.sh run
// (it needs the demo data), then: npm run test:browser
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

const SITE = process.env.SITE_URL || 'http://127.0.0.1:5000';
let browser;
before(async () => { browser = await chromium.launch(); });
after(async () => { await browser.close(); });

async function openSite(options = {}) {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    page.setDefaultTimeout(8000);
    page.problems = [];
    page.on('pageerror', error => page.problems.push(error.message));
    page.on('console', message => {
        if (/Content Security Policy/.test(message.text())) page.problems.push(message.text());
    });
    page.on('dialog', dialog => { page.lastDialog = dialog.message(); dialog.accept(); });
    await page.goto(SITE);
    await page.waitForSelector('.movie-card:not(.skeleton)');
    return page;
}

async function login(page, kind, email) {
    await page.click('[data-action=openAuthModal]');
    if (kind === 'agency') await page.click('[data-auth-type=agency]');
    await page.fill('#login-form [name=email_or_username]', email);
    await page.fill('#login-form [name=password]', 'demo-password');
    await page.click('#login-form button');
    await page.waitForSelector('[data-page=logout]');
}

test('book two seats from All Cities, see them, cancel them, log out', async () => {
    const page = await openSite({ timezoneId: 'America/New_York' });
    await login(page, 'user', 'user@example.com');
    await page.waitForSelector('.movie-card:not(.skeleton)');
    await page.locator('.movie-card', { hasText: 'Kolkata Nights' }).click();
    const button = page.locator('.showtime-btn').last();
    const time = (await button.innerText()).trim();
    assert.match(time, /^(11:00 AM|03:00 PM|07:00 PM)$/, 'theater time, whatever the visitor time zone');
    const screening = await button.getAttribute('data-screening-id');
    await button.click();
    await page.click('#proceed-to-seats-btn');
    await page.waitForSelector('.seat-row');

    const hour = { '11:00 AM': '11:00', '03:00 PM': '15:00', '07:00 PM': '19:00' }[time];
    assert.ok((await page.innerText('.section-title')).endsWith(hour), 'seat page shows the same time');

    const seats = page.locator('#seats-container .seat.available');
    const chosen = [];
    for (const index of [20, 21]) {
        chosen.push(await seats.nth(index).getAttribute('data-seat-number'));
        await seats.nth(index).click();
    }
    await page.click('#hold-seats-btn');
    assert.match(await page.innerText('#hold-countdown'), /^(5:00|4:5\d)$/);

    // Going back keeps the same seats selected.
    await page.click('#change-seats-btn');
    await page.waitForSelector('.seat-row');
    assert.equal(await page.innerText('#selectedSeatsDisplay'), chosen.join(', '));

    // Someone else sees them as taken.
    const other = await openSite();
    const status = await other.evaluate(async id => (await fetch(`/screenings/${id}/seats`)).json(), screening);
    for (const seat of chosen) assert.ok(status.held.includes(seat));

    await page.click('#hold-seats-btn');
    await page.click('#confirm-booking-btn');
    await page.waitForSelector('.ticket');
    const reference = await page.innerText('.ticket-qr strong');
    const ticket = await page.innerText('.ticket-details');
    assert.ok(ticket.includes(chosen.join(', ')) && ticket.includes(hour), ticket);
    await page.waitForFunction(() => document.querySelector('.ticket-qr img').naturalWidth > 0);

    await page.click('.ticket-actions [data-page=bookings]');
    const card = page.locator('.mgmt-card', { hasText: reference });
    assert.match(await card.innerText(), new RegExp(`Seats: ${chosen.join(', ')}`));
    await card.locator('[data-action=openTicket]').click();
    await page.waitForSelector('.ticket');
    await page.click('.ticket-actions [data-page=bookings]');
    await card.locator('[data-action=cancelBooking]').click();
    await card.waitFor({ state: 'detached' });

    await page.click('[data-page=logout]');
    await page.waitForSelector('[data-action=openAuthModal]');
    assert.equal(await page.evaluate(async () => (await fetch('/user/bookings')).status), 401);
    assert.deepEqual(page.problems, []);
});

test('seat map has as many seats as the screen', async () => {
    const page = await openSite();
    await login(page, 'user', 'user@example.com');
    const show = await page.evaluate(async () => {
        for (const movie of await (await fetch('/movies/by_city/1')).json()) {
            const found = movie.screenings.find(s => s.capacity === 45);
            if (found) return { movie: movie.movie_id, screening: found.screening_id };
        }
    });
    await page.evaluate(id => renderMovieDetailsPage(id), show.movie);
    await page.click(`[data-screening-id="${show.screening}"]`);
    await page.click('#proceed-to-seats-btn');
    await page.waitForSelector('.seat-row');
    assert.equal(await page.locator('#seats-container .seat').count(), 45);
});

test('agency can add a movie by title alone, and markup in it stays text', async () => {
    const page = await openSite();
    await login(page, 'agency', 'agency@example.com');
    await page.click('[data-page=manageMovies]');
    await page.click('#add-btn');
    const title = `<img src=x onerror="window.injected=1"> ${Date.now()}`;
    await page.fill('#movie-form [name=title]', title);
    await page.click('#movie-form button');
    const card = page.locator('.mgmt-card', { hasText: title });
    await card.waitFor();
    assert.equal(await page.evaluate(() => window.injected), undefined);
    await card.locator('[data-action=deleteMovieFromAgency]').click();
    await card.waitFor({ state: 'detached' });
    assert.deepEqual(page.problems, []);
});

test('agency can schedule a show, and a clash is explained', async () => {
    const page = await openSite({ timezoneId: 'Asia/Kolkata' });
    await login(page, 'agency', 'agency@example.com');
    await page.click('[data-page=manageScreenings]');
    // A random far-off minute, so repeated runs do not clash with each other.
    const start = new Date(Date.UTC(2035, 0, 1) + Math.floor(Math.random() * 5e6) * 60000).toISOString().slice(0, 16);
    const submit = async () => {
        await page.click('#add-btn');
        await page.waitForFunction(() => document.querySelector('#theater-select')?.options.length > 1);
        await page.selectOption('[name=movie_id]', { index: 1 });
        await page.selectOption('#theater-select', { index: 1 });
        await page.waitForFunction(() => document.querySelector('[name=screen_id]').options.length > 1);
        await page.selectOption('[name=screen_id]', { index: 1 });
        await page.fill('[name=start_time]', start);
        await page.fill('[name=price]', '250');
        await page.click('#screening-form button');
    };
    const [date, time] = start.split('T');
    const shown = `${date.split('-').reverse().join('/')} ${time}`;
    await submit();
    const card = page.locator('.mgmt-card', { hasText: shown });
    await card.waitFor();
    await submit();
    await page.waitForSelector('.message-area .error-message');
    assert.match(await page.innerText('.message-area'), /This screen is showing/);
    await page.click('.close-button');
    await card.locator('[data-action=deleteScreening]').click();
    await card.waitFor({ state: 'detached' });
});

test('seats go back on sale when the countdown runs out', async () => {
    const page = await openSite();
    await login(page, 'user', 'user@example.com');
    await page.evaluate(() => {
        const movie = { movie_id: 1, title: 'Any' };
        renderCheckout(movie, { id: 1, time: '2030-01-01T10:00:00', price: 250, theaterName: 'T', capacity: 80 }, ['A1'], 1);
    });
    await page.waitForSelector('.seat-row');
    assert.match(page.lastDialog, /no longer held/);
});

test('new theater: add a screen, then remove it', async () => {
    const page = await openSite();
    await login(page, 'agency', 'agency@example.com');
    await page.click('[data-page=manageTheaters]');
    await page.click('#add-btn');
    const name = `Test Theater ${Date.now()}`;
    await page.fill('#theater-form [name=name]', name);
    await page.fill('#theater-form [name=address]', 'Somewhere');
    await page.waitForFunction(() => document.querySelector('#modal-city-select').options.length > 1);
    await page.selectOption('#modal-city-select', { index: 1 });
    await page.click('#theater-form button');
    const card = page.locator('.mgmt-card', { hasText: name });
    await card.locator('[data-action=manageScreens]').click();
    await page.waitForSelector('text=No screens yet');
    await page.fill('#screen-capacity', '35');
    await page.click('#screen-form button');
    await page.waitForSelector('text=Screen 1 (35 seats)');
    assert.equal(await page.inputValue('#screen-number'), '2');
    await page.click('#screen-list .btn-danger');
    await page.waitForSelector('text=No screens yet');
    await page.click('.close-button');
    await card.locator('[data-action=deleteTheater]').click();
    await card.waitFor({ state: 'detached' });
    assert.deepEqual(page.problems, []);
});

test('ticket check explains why a ticket is refused', async () => {
    const page = await openSite();
    await login(page, 'agency', 'agency@example.com');
    await page.click('[data-page=checkTickets]');
    await page.fill('#ticket-number', 'CB-<b>x</b>');
    await page.keyboard.press('Enter');
    await page.waitForSelector('#check-in-result .error-message');
    assert.match(await page.innerText('#check-in-result'), /Do not admit CB-<b>x<\/b>: No such ticket/);
});
