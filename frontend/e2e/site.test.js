// Drives the running site in a real browser. Start it first with scripts/dev.sh run
// (it needs the demo data), then: npm run test:browser
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { after, before, describe, test } from "node:test";
import { chromium, devices } from "playwright";

const SITE = process.env.SITE_URL || "http://127.0.0.1:5000";
const AXE = createRequire(import.meta.url).resolve("axe-core/axe.min.js");
const PHONE = devices["iPhone SE (3rd gen)"] ?? devices["iPhone SE"];
const EMAILS = { user: "user@example.com", agency: "agency@example.com", admin: "admin@example.com" };
const sessions = {};
let browser;

before(async () => {
  browser = await chromium.launch();
  // Log in once per account: the site limits login attempts.
  for (const kind of ["user", "agency", "admin"]) {
    const page = await open("/login" + (kind === "user" ? "" : `?as=${kind}`));
    await page.getByLabel(/^Email/).fill(EMAILS[kind]);
    await page.getByLabel("Password", { exact: true }).fill("demo-password");
    await page.getByRole("button", { name: "Log in" }).click();
    await page.getByRole("button", { name: "Account" }).waitFor();
    sessions[kind] = await page.context().storageState();
  }
});
after(() => browser.close());

async function open(path, { as, phone, theme, ...options } = {}) {
  const context = await browser.newContext({ ...(phone && PHONE), ...options, storageState: as && sessions[as] });
  // axe is added from here, which the page's own content policy would refuse.
  if (theme) await context.addInitScript((choice) => localStorage.setItem("theme", choice), theme);
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.problems = [];
  page.on("pageerror", (error) => page.problems.push(error.message));
  page.on("console", (message) => {
    if (/Content Security Policy/.test(message.text())) page.problems.push(message.text());
  });
  await page.goto(SITE + path);
  await page.locator("h1").waitFor();
  return page;
}

const seatLabel = (seat) => seat.replace(/^([A-Z]+)(\d+)$/, "Row $1, seat $2");
const api = (page, path) => page.evaluate(async (url) => (await fetch(`/api${url}`)).json(), path);
async function findShow(page, matches = () => true) {
  for (const { movie_id } of await api(page, "/movies")) {
    const { screenings } = await api(page, `/movies/${movie_id}`);
    const show = screenings.findLast(matches);
    if (show) return { ...show, movie_id };
  }
}

/** Opens a show's seat map with nothing held from an earlier test or run. */
async function openSeats(page, matches) {
  const show = await findShow(page, matches);
  await page.evaluate((id) => fetch(`/api/holds/${id}`, { method: "DELETE" }), show.screening_id);
  await page.goto(`${SITE}/shows/${show.screening_id}`);
  await page.locator("[data-testid=seat]:enabled").first().waitFor();
  return show;
}

describe("booking", () => {
  test("on a phone: browse, log in midway, book, open the ticket, cancel", async () => {
    const page = await open("/", { phone: true, timezoneId: "America/New_York" });
    await page.locator(".movie-card", { hasText: "Kolkata Nights" }).first().click();
    const showtime = page.locator("[data-testid=showtime]").last();
    const shownTime = await showtime.locator("strong").innerText();
    assert.match(shownTime, /^(11:00\sam|3:00\spm|7:00\spm)$/i, "theater time, whatever the visitor time zone");
    await showtime.tap();

    const seats = page.locator("[data-testid=seat]:enabled");
    await seats.first().waitFor();
    const picked = [];
    for (const index of [23, 24]) {
      picked.push((await seats.nth(index).getAttribute("aria-label")).replace(/Row (.*), seat /, "$1"));
      await seats.nth(index).tap();
    }
    await page.getByRole("button", { name: "Log in to book" }).tap();
    await page.getByLabel(/^Email or/).fill(EMAILS.user);
    await page.getByLabel("Password", { exact: true }).fill("demo-password");
    await page.getByRole("button", { name: "Log in" }).tap();

    // Back on the seat map with the same seats.
    for (const seat of picked) await page.locator(`[aria-label="${seatLabel(seat)}"][aria-pressed=true]`).waitFor();
    const showId = page.url().match(/shows\/(\d+)/)[1];
    await page.getByRole("button", { name: "Proceed to payment" }).tap();
    await page.getByRole("heading", { name: "Checkout" }).waitFor();
    assert.match(await page.getByRole("timer").innerText(), /^(5:00|4:5\d)$/);

    // The hold survives a refresh, and others see the seats as taken.
    await page.reload();
    await page.getByRole("timer").waitFor();
    const other = await open(`/shows/${showId}`);
    for (const seat of picked) await other.getByLabel(`${seatLabel(seat)}, taken`, { exact: true }).waitFor();

    // A declined payment books nothing and leads back to checkout.
    await page.getByRole("button", { name: /^Pay ₹/ }).tap();
    await page.getByText("This is a test payment").waitFor();
    await page.getByRole("button", { name: "Decline payment" }).tap();
    await page.getByRole("alert").getByText("Nothing was charged").waitFor();
    await page.getByRole("button", { name: /^Pay ₹/ }).tap();
    await page.getByRole("button", { name: "Approve payment" }).tap();
    await page.getByRole("heading", { name: "You’re booked" }).waitFor();
    const ticket = await page.locator("[data-testid=ticket]").innerText();
    assert.ok(picked.every((seat) => ticket.includes(seat)) && ticket.toLowerCase().includes(shownTime.toLowerCase()), ticket);
    await page.waitForFunction(() => document.querySelector("[data-testid=ticket] img").naturalWidth > 0);
    const reference = ticket.match(/CB-\w{10}/)[0];

    await page.getByRole("link", { name: "All my tickets" }).tap();
    const item = page.locator("[data-testid=booking]", { hasText: reference });
    await item.getByRole("button", { name: /^Cancel/ }).tap();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel booking" }).tap();
    await item.waitFor({ state: "detached" });
    await page.getByRole("tab", { name: /^Cancelled/ }).tap();
    await page.getByText("You cancelled this booking").first().waitFor();

    await page.getByRole("button", { name: "Account" }).tap();
    await page.getByRole("menuitem", { name: "Log out" }).tap();
    await page.getByRole("link", { name: "Log in" }).waitFor();
    assert.equal((await api(page, "/user/bookings")).error, "Please log in as a user.");
    assert.deepEqual(page.problems, []);
  });

  test("every seat on the map can be clicked, and there are as many as the screen has", async () => {
    const page = await open("/", { as: "user" });
    await openSeats(page, (s) => s.capacity === 45);
    const seats = page.locator("[data-testid=seat]");
    await seats.first().waitFor();
    assert.equal(await seats.count(), 45);
    for (const seat of await page.locator("[data-testid=seat]:enabled").all()) {
      await seat.click();
      assert.equal(await seat.getAttribute("aria-pressed"), "true");
      await seat.click();
    }
  });

  test("each seat type has its own price, down to the ticket", async () => {
    const page = await open("/", { as: "user" });
    const { prices } = await openSeats(page, (s) => s.capacity === 45);
    const pick = async (name) => {
      const seat = page.getByRole("button", { name });
      const label = (await seat.first().getAttribute("aria-label")).match(/^Row (\w+), seat (\d+)/);
      await seat.first().click();
      return label[1] + label[2];
    };
    const regular = await pick(/^Row A, seat \d+$/);
    const premium = await pick(/premium$/);
    const recliner = await pick(/recliner$/);
    const rupees = (amount) => `₹${Number(amount).toLocaleString("en-IN")}`;
    const total = rupees(Number(prices.regular) + Number(prices.premium) + Number(prices.recliner));
    await page.locator("[data-testid=summary]").getByText(total, { exact: true }).waitFor();
    await page.getByRole("button", { name: "Proceed to payment" }).click();
    for (const [name, price] of [["Regular", prices.regular], ["Premium", prices.premium], ["Recliner", prices.recliner]]) {
      await page.getByText(`${name}, 1 × ${rupees(price)}`).waitFor();
    }
    await page.getByRole("button", { name: `Pay ${total}` }).click();
    await page.getByRole("button", { name: "Approve payment" }).click();
    const ticket = page.locator("[data-testid=ticket]");
    await ticket.waitFor();
    assert.match(
      (await ticket.innerText()).replace(/\s+/g, " "),
      new RegExp(`Regular seat ${regular} Premium seat ${premium} Recliner seat ${recliner}`),
    );
  });

  test("the keyboard is enough to choose seats", async () => {
    const page = await open("/", { as: "user" });
    await openSeats(page);
    const seat = page.locator("[data-testid=seat]:enabled").first();
    await seat.focus();
    await page.keyboard.press("Space");
    await page.keyboard.press("Tab");
    await page.keyboard.press("Enter");
    await page.locator("[data-testid=summary]", { hasText: "2 seats:" }).waitFor();
  });

  test("more than ten seats are refused with a reason", async () => {
    const page = await open("/", { as: "user" });
    await openSeats(page);
    const seats = page.locator("[data-testid=seat]:enabled");
    await seats.first().waitFor();
    for (let index = 0; index < 11; index++) await seats.nth(index).click();
    await page.getByRole("alert").getByText("up to 10 seats").waitFor();
    assert.equal(await page.locator("[data-testid=seat][aria-pressed=true]").count(), 10);
  });

  test("checkout explains when the seats are no longer held", async () => {
    const page = await open("/", { as: "user" });
    await page.clock.install();
    await openSeats(page);
    await page.locator("[data-testid=seat]:enabled").last().click();
    await page.getByRole("button", { name: "Proceed to payment" }).click();
    await page.getByRole("timer").waitFor();
    await page.clock.runFor(301_000);
    await page.getByRole("heading", { name: "Your seats are no longer held" }).waitFor();
  });
});

test("search and filters narrow the list, and stay after a refresh", async () => {
  const page = await open("/");
  await page.getByRole("button", { name: "Comedy" }).click();
  await page.getByText("3 movies found").waitFor();
  assert.equal(await page.locator(".movie-card").count(), 3);
  await page.reload();
  await page.getByText("3 movies found").waitFor();
  await page.getByRole("searchbox").fill("hindi");
  await page.getByText("2 movies found").waitFor(); // one of them dubbed
  await page.getByRole("searchbox").fill("zzz");
  await page.getByText("No movie matches").waitFor();
  await page.getByRole("link", { name: "All movies" }).click();
  await page.getByRole("region", { name: "Now showing" }).waitFor();
  assert.equal(await page.getByRole("searchbox").inputValue(), "");
});

describe("home page", () => {
  test("choosing a city changes the movies, and is remembered", async () => {
    const page = await open("/");
    const choose = async (name) => {
      await page.getByRole("button", { name: /^City:/ }).click();
      await page.getByRole("dialog").getByRole("button", { name }).click();
    };
    await choose("Lucknow");
    await page.getByText("No movies are showing in Lucknow yet").waitFor();
    assert.equal(await page.getByLabel("Featured movies").count(), 0);
    await page.reload();
    await page.getByRole("button", { name: "City: Lucknow" }).waitFor();
    await choose("All cities");
    await page.locator(".movie-card").first().waitFor();
  });

  test("coming soon lists unreleased movies with their dates", async () => {
    const page = await open("/");
    await page.getByRole("link", { name: "See all: Coming soon" }).click();
    await page.getByText("4 movies found").waitFor();
    const card = page.locator(".movie-card", { hasText: "Monsoon Mail" });
    assert.match(await card.innerText(), /Coming soon[\s\S]*Malayalam/);
    const badge = await card.getByText("Coming soon", { exact: true }).boundingBox();
    const corner = await card.boundingBox();
    assert.ok(badge.y - corner.y < 20, "the badge sits on the poster's corner");
    await page.reload();
    await card.click();
    await page.getByText(/^Coming on .*not on sale yet/).waitFor();
  });

  test("rows scroll with their arrows, and group movies by language and genre", async () => {
    const page = await open("/");
    const row = page.getByRole("region", { name: "Now showing" });
    const last = row.locator(".movie-card").last();
    assert.equal(await row.getByRole("button", { name: /earlier$/ }).isDisabled(), true);
    const more = row.getByRole("button", { name: /more$/ });
    while (await more.isEnabled()) {
      await more.click();
      await page.waitForTimeout(700);
    }
    const { x, width } = await last.boundingBox();
    assert.ok(x + width <= 1280, "the last movie is fully in view");

    const hindi = page.getByRole("region", { name: "In Hindi" });
    for (const card of await hindi.locator(".movie-card").all()) assert.match(await card.innerText(), /Hindi/);
    await hindi.getByRole("link", { name: /^See all/ }).click();
    await page.waitForURL("**/?language=Hindi");
  });

  test("day buttons show what is on that day, and open the movie on it", async () => {
    const page = await open("/");
    const tomorrow = page.getByRole("button", { name: "Tomorrow" });
    await tomorrow.click();
    await page.getByText(/movies found$/).waitFor();
    assert.equal(await tomorrow.getAttribute("aria-pressed"), "true");
    await page.locator(".movie-card").first().click();
    await page.locator("[data-testid=day][aria-pressed=true]", { hasText: "Tomorrow" }).waitFor();
    await page.goBack();
    await tomorrow.click();
    await page.getByRole("region", { name: "Now showing" }).waitFor();
    await page.getByRole("button", { name: "This weekend" }).click();
    await page.waitForURL("**/?day=weekend");
  });

  test("formats and languages narrow movies and showtimes", async () => {
    const page = await open("/");
    await page.getByRole("button", { name: "IMAX", exact: true }).click();
    await page.getByText(/movies? found$/).waitFor();
    await page.locator(".movie-card").first().click();
    const versions = page.getByRole("group", { name: "Format and language" });
    const choice = versions.getByRole("button", { name: /^IMAX/ }).first();
    const name = (await choice.innerText()).trim();
    await choice.click();
    await versions.getByRole("button", { name, pressed: true }).waitFor();
    const times = await page.locator("[data-testid=showtime]").allInnerTexts();
    assert.ok(times.length > 0 && times.every((text) => text.includes(name)), times.join(" | "));
    await page.locator("[data-testid=showtime]").first().click();
    await page.getByRole("heading", { name: "Select your seats" }).waitFor();
    await page.getByText(name, { exact: true }).waitFor();
  });

  test("theaters follow the city, and the footer changes it", async () => {
    const page = await open("/");
    await page.getByRole("region", { name: "Theaters in all cities" }).getByRole("heading", { name: "Galaxy Saket" }).waitFor();
    const footer = page.getByRole("contentinfo");
    assert.equal(await footer.getByRole("link", { name: "GitHub" }).getAttribute("href"), "https://github.com/Kenta145");
    assert.equal(await footer.getByRole("link", { name: "LinkedIn" }).getAttribute("href"), "https://www.linkedin.com/in/kenta145/");
    await footer.getByRole("button", { name: "Mumbai" }).click();
    const mumbai = page.getByRole("region", { name: "Theaters in Mumbai" });
    await mumbai.waitFor();
    assert.deepEqual((await mumbai.getByRole("heading", { level: 3 }).allInnerTexts()).sort(), ["Galaxy Bandra", "Galaxy Powai"]);
    await mumbai.getByRole("link").first().click();
    await page.waitForURL("**/movies/*");
  });

  test("searching from another page goes home, and hides the banner", async () => {
    const page = await open("/login");
    await page.getByRole("searchbox").fill("bengali");
    await page.getByText("2 movies found").waitFor();
    assert.equal(await page.getByRole("searchbox").inputValue(), "bengali");
    assert.equal(await page.getByLabel("Featured movies").count(), 0);
    await page.getByRole("searchbox").fill("");
    await page.getByLabel("Featured movies").waitFor();
  });

  test("the banner moves by itself until paused, and stays still for reduced motion", async () => {
    const slide = (page, number) => page.getByText(new RegExp(`^${number} of 5: `));
    const page = await open("/");
    await page.getByRole("button", { name: "Next movie" }).click();
    await slide(page, 2).waitFor({ state: "attached" });
    await page.getByRole("button", { name: "Pause slides" }).click();
    await page.mouse.move(5, 700);
    await page.waitForTimeout(6800);
    assert.equal(await slide(page, 2).count(), 1);
    await page.getByRole("button", { name: "Play slides" }).click();
    await page.mouse.move(5, 700);
    await page.locator("body").evaluate(() => document.activeElement.blur());
    await slide(page, 3).waitFor({ state: "attached" });

    const calm = await open("/", { reducedMotion: "reduce" });
    await calm.getByRole("button", { name: "Play slides" }).waitFor();
  });

  test("everyone starts in dark mode, and choosing light is remembered", async () => {
    const page = await open("/", { colorScheme: "light" });
    const isDark = () => page.evaluate(() => document.documentElement.classList.contains("dark"));
    assert.equal(await isDark(), true);
    await page.getByRole("button", { name: "Use light mode" }).click();
    await page.reload();
    await page.getByRole("button", { name: "Use dark mode" }).waitFor();
    assert.equal(await isDark(), false);
    assert.deepEqual(page.problems, []);
  });
});

describe("agency", () => {
  test("new theater, screen, movie and show, then a clash is explained", async () => {
    const page = await open("/manage/theaters", { as: "agency" });
    const stamp = Date.now();
    const theater = `Test Theater ${stamp}`;
    // Markup in a title must stay text.
    const movie = `<img src=x onerror="window.injected=1"> ${stamp}`;

    await page.getByRole("button", { name: "Add theater" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByLabel("Name").fill(theater);
    await dialog.getByLabel("Address").fill("Somewhere");
    await dialog.getByLabel("City").selectOption({ label: "Pune" });
    await dialog.getByRole("button", { name: "Add theater" }).click();
    const panel = page.locator("[data-testid=theater]", { hasText: theater });
    await panel.getByText("No screens yet").waitFor();
    await panel.getByLabel("Seats").fill("35");
    await panel.getByRole("button", { name: "Add screen" }).click();
    await panel.getByText("Screen 1, 35 seats").waitFor();
    // Rows A to D: make the last one recliners.
    await panel.getByRole("button", { name: /^Edit screen 1/ }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("From row").selectOption("D");
    await dialog.getByLabel("Type").selectOption("Recliner");
    await dialog.getByRole("button", { name: "Apply" }).click();
    await dialog.getByText("30 regular, 5 recliner").waitFor();
    await dialog.getByRole("checkbox", { name: "2D" }).uncheck();
    await dialog.getByRole("checkbox", { name: "IMAX" }).check();
    await dialog.getByRole("button", { name: "Save screen" }).click();
    await dialog.waitFor({ state: "detached" });
    await panel.getByText("30 regular, 5 recliner").waitFor();
    await panel.getByText("IMAX", { exact: true }).waitFor();
    assert.equal(await panel.getByLabel("Screen number").inputValue(), "2");

    await page.getByRole("link", { name: "Movies" }).click();
    await page.getByRole("button", { name: "Add movie" }).click();
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Title").fill(movie);
    await dialog.getByRole("button", { name: "Add movie" }).click();
    await page.getByRole("heading", { name: movie }).waitFor();
    assert.equal(await page.evaluate(() => window.injected), undefined);

    await page.getByRole("link", { name: "Shows" }).click();
    const addShow = async () => {
      await page.getByRole("button", { name: "Add show" }).click();
      dialog = page.getByRole("dialog");
      await dialog.getByLabel("Movie").selectOption({ label: movie });
      await dialog.getByLabel("Theater").selectOption({ label: `${theater}, Pune` });
      await dialog.getByLabel("Screen").selectOption({ label: "Screen 1, 35 seats" });
      await dialog.getByLabel("Starts").fill("2035-05-05T18:30");
      await dialog.getByLabel("Language").fill("Tamil");
      await dialog.getByLabel("Regular").fill("250");
      assert.equal(await dialog.getByLabel("Premium").count(), 0, "this screen has no premium seats");
      await dialog.getByLabel("Recliner").fill("600");
      await dialog.getByRole("button", { name: "Add show" }).click();
    };
    await addShow();
    const show = page.locator("[data-testid=show]", { hasText: theater });
    await show.waitFor();
    assert.match(await show.innerText(), /6:30\spm[\s\S]*IMAX, Tamil[\s\S]*₹250 \/ ₹600/i);
    await dialog.waitFor({ state: "detached" });
    await addShow();
    await dialog.getByRole("alert").getByText("This screen is showing").waitFor();
    await dialog.getByRole("button", { name: "Close" }).click();

    await page.getByRole("link", { name: "Movies" }).click();
    await page.getByRole("button", { name: `Remove ${movie}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove movie" }).click();
    await page.getByRole("heading", { name: movie }).waitFor({ state: "detached" });
    await page.getByRole("link", { name: "Theaters" }).click();
    await page.getByRole("button", { name: `Delete ${theater}` }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete theater" }).click();
    await panel.waitFor({ state: "detached" });
    assert.deepEqual(page.problems, []);
  });

  test("a sale appears in the report, and the customer sees when the show moves or is deleted", async () => {
    const page = await open("/manage", { as: "agency" });
    const customer = await open("/", { as: "user" });
    const send = (target, method, path, body) =>
      target.evaluate(
        async ([method, path, body]) => {
          const headers = { "Content-Type": "application/json" };
          return (await fetch(`/api${path}`, { method, headers, body: JSON.stringify(body) })).json();
        },
        [method, path, body],
      );
    const [theater] = await api(page, "/agency/theaters");
    const [screen] = await api(page, `/agency/theaters/${theater.theater_id}/screens`);
    const title = `Sales Test ${Date.now()}`;
    const { movie_id } = await send(page, "POST", "/agency/movies", { title });
    const day = 1 + Math.floor(Math.random() * 28);
    const start_time = `${2040 + Math.floor(Math.random() * 50)}-06-${String(day).padStart(2, "0")}T10:00`;
    const { screening_id } = await send(page, "POST", "/agency/screenings", {
      movie_id, screen_id: screen.screen_id, start_time, price: "275", premium_price: "375", recliner_price: "500",
    });
    await send(customer, "POST", "/holds", { screening_id, seats: ["A1", "A2"] });
    const payment = await send(customer, "POST", "/payments", { screening_id });
    await send(customer, "POST", `/payments/${payment.reference}/simulate`, { outcome: "approve" });

    await page.reload();
    const row = page.getByRole("row", { name: new RegExp(title) });
    assert.match(await row.innerText(), /2\s+₹550/);
    await page.locator("[data-testid=chart-day]").last().hover();
    await page.locator("figcaption", { hasText: /tickets?$/ }).waitFor();

    await page.goto(`${SITE}/manage/shows`);
    await page.getByRole("button", { name: new RegExp(`^Edit ${title}`) }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByText("2 seats sold").waitFor();
    assert.equal(await dialog.getByLabel("Regular").inputValue(), "275.00");
    await dialog.getByLabel("Starts").fill(start_time.replace("T10:00", "T14:15"));
    await dialog.getByLabel("Format").selectOption("3D");
    await dialog.getByLabel("Language").fill("Tamil");
    await dialog.getByRole("button", { name: "Save changes" }).click();
    await dialog.waitFor({ state: "detached" });
    const moved = await page.locator("[data-testid=show]", { hasText: title }).innerText();
    assert.match(moved, /2:15\spm[\s\S]*3D, Tamil[\s\S]*2 of/i);
    await customer.goto(`${SITE}/tickets`);
    const ticket = customer.locator("[data-testid=booking]", { hasText: title });
    await ticket.waitFor();
    assert.match(await ticket.innerText(), /New time: [^.]*2:15\spm\. You booked it for [^.]*10:00\sam[\s\S]*3D, Tamil[\s\S]*₹550/i);

    await send(page, "DELETE", `/agency/screenings/${screening_id}`);
    await send(page, "DELETE", `/agency/movies/${movie_id}`);
    await customer.goto(`${SITE}/tickets`);
    const notice = customer.locator("[data-testid=cancelled-shows]");
    await notice.getByText(title).waitFor();
    assert.match(await notice.innerText(), /₹550 refunded/);
  });

  test("the agency side has its own look, and the customer side does not", async () => {
    const page = await open("/manage", { as: "agency" });
    const look = () => page.evaluate(() => document.documentElement.classList.contains("agency"));
    assert.equal(await look(), true);
    await page.getByRole("heading", { name: "Latest bookings" }).waitFor();
    await page.getByRole("link", { name: "Add a show" }).click();
    await page.getByRole("dialog").getByRole("heading", { name: "Add a show" }).waitFor();
    await page.goto(SITE);
    await page.getByRole("link", { name: "Manage" }).waitFor();
    assert.equal(await look(), false);
  });

  test("ticket check explains why a ticket is refused", async () => {
    const page = await open("/manage/check-in", { as: "agency" });
    await page.keyboard.type("CB-<b>x</b>"); // the field is ready without a click
    await page.keyboard.press("Enter");
    await page.getByText("Do not let in").waitFor();
    assert.match(await page.locator("[data-testid=verdict]").innerText(), /CB-<b>x<\/b>: No such ticket/);
  });
});

test("pages that need a login ask for it, and unknown addresses are explained", async () => {
  const page = await open("/tickets");
  await page.waitForURL("**/login?next=%2Ftickets");
  await page.goto(`${SITE}/manage/shows`);
  await page.waitForURL("**/login?as=agency&next=%2Fmanage%2Fshows");
  await page.goto(`${SITE}/nope`);
  await page.getByRole("heading", { name: "There is nothing at this address" }).waitFor();
});

describe("reviews and profile", () => {
  test("someone who saw a movie reviews it, and the admin can remove that", async () => {
    const page = await open("/tickets", { as: "user" });
    await page.getByRole("tab", { name: /^Past/ }).click();
    const past = page.locator("[data-testid=booking]", { hasText: "Paper Tigers" });
    await past.getByRole("button", { name: "Rate this movie" }).click();
    let dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: /^4 stars/ }).check({ force: true });
    await page.keyboard.press("ArrowRight");
    const words = `Seen it. <b>${Date.now()}</b>`;
    await dialog.getByLabel("Your review").fill(words);
    await dialog.getByRole("button", { name: "Save review" }).click();
    await dialog.waitFor({ state: "detached" });
    await past.getByRole("img", { name: "5 out of 5 stars" }).waitFor();
    await past.getByRole("button", { name: "Edit your review" }).waitFor();

    await page.goto(`${SITE}/?q=paper+tigers`);
    await page.locator(".movie-card").getByText(/Rated 4\.\d out of 5 in 4 reviews/).waitFor({ state: "attached" });
    await page.locator(".movie-card").first().click();
    const review = page.locator("[data-testid=review]", { hasText: words });
    await review.getByRole("heading", { name: "demo", exact: true }).waitFor();

    const admin = await open("/admin/reviews", { as: "admin" });
    const listed = admin.locator("[data-testid=review]", { hasText: words });
    await listed.getByRole("button", { name: /^Remove/ }).click();
    await admin.getByRole("dialog").getByRole("button", { name: "Remove review" }).click();
    await listed.waitFor({ state: "detached" });
    await page.reload();
    await page.getByRole("button", { name: "Write a review" }).waitFor();
    assert.equal(await review.count(), 0);
    assert.deepEqual([...page.problems, ...admin.problems], []);
  });

  test("visitors read reviews, and learn who can write one", async () => {
    const page = await open("/?q=ocean+of+stars");
    await page.locator(".movie-card").first().click();
    await page.getByText("See it in IMAX if you can.").waitFor();
    await page.getByText("once you have seen it").waitFor();
    assert.equal(await page.getByRole("button", { name: "Write a review" }).count(), 0);
  });

  test("name and password can be changed", async () => {
    const page = await open("/register");
    const name = `profile${Date.now()}`;
    await page.getByLabel("Username").fill(name);
    await page.getByLabel("Email").fill(`${name}@example.com`);
    await page.getByLabel("Password", { exact: true }).fill("first-password");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("button", { name: "Account" }).click();
    await page.getByRole("menuitem", { name: "Profile" }).click();

    const details = page.getByRole("form", { name: "Your details" });
    await details.getByLabel("Username").fill(`${name}x`);
    await details.getByLabel("Current password").fill("not-the-password");
    await details.getByRole("button", { name: "Save details" }).click();
    await details.getByRole("alert").getByText("current password is wrong").waitFor();
    await details.getByLabel("Current password").fill("first-password");
    await details.getByRole("button", { name: "Save details" }).click();
    await page.getByText("Profile saved").waitFor();

    const password = page.getByRole("form", { name: "Password" });
    await password.getByLabel("Current password").fill("first-password");
    await password.getByLabel("New password").fill("second-password");
    await password.getByRole("button", { name: "Change password" }).click();
    await page.getByText("Password changed").waitFor();
    await page.reload();
    assert.equal(await page.getByLabel("Username").inputValue(), `${name}x`);
    assert.deepEqual(page.problems, []);
  });
});

describe("admin", () => {
  const send = (page, method, path, body) =>
    page.evaluate(
      async ([method, path, body]) => {
        const headers = { "Content-Type": "application/json" };
        return (await fetch(`/api${path}`, { method, headers, body: JSON.stringify(body) })).status;
      },
      [method, path, body],
    );

  test("a code made by the admin lowers the price, and is counted", async () => {
    const page = await open("/admin/discounts", { as: "admin" });
    const code = `TEST${Date.now() % 1e9}`;
    await page.getByRole("button", { name: "Add discount" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Code").fill(code.toLowerCase());
    await dialog.getByLabel("Percent off").fill("20");
    await dialog.getByLabel("Total uses").fill("1");
    await dialog.getByRole("button", { name: "Add discount" }).click();
    await dialog.waitFor({ state: "detached" });

    const customer = await open("/", { as: "user" });
    await openSeats(customer, (s) => s.capacity === 60);
    await customer.getByRole("button", { name: /^Row A, seat \d+$/ }).first().click();
    await customer.getByRole("button", { name: "Proceed to payment" }).click();
    await customer.getByLabel("Discount code").fill("NOSUCHCODE");
    await customer.getByRole("button", { name: "Apply" }).click();
    await customer.getByRole("alert").getByText("does not exist").waitFor();
    await customer.getByLabel("Discount code").fill(code);
    await customer.getByRole("button", { name: "Apply" }).click();
    await customer.getByText(`${code} takes ₹50 off`).waitFor();
    await customer.getByRole("button", { name: "Pay ₹200" }).click();
    await customer.getByRole("heading", { name: "Pay ₹200" }).waitFor();
    await customer.getByRole("button", { name: "Approve payment" }).click();
    await customer.locator("[data-testid=ticket]").getByText("after ₹50 off").waitFor();

    await page.reload();
    const card = page.locator("[data-testid=discount]", { hasText: code });
    await card.getByText("Used 1 of 1 time, ₹50 given").waitFor();
    await card.getByText("Used up").waitFor();
    await card.getByRole("button", { name: `Turn off ${code}` }).click();
    await card.getByText("Off", { exact: true }).waitFor();
    assert.deepEqual([...page.problems, ...customer.problems], []);
  });

  test("blocking logs someone out at once, and can be undone", async () => {
    const visitor = await open("/");
    const name = `visitor${Date.now()}`;
    const account = { username: name, email: `${name}@example.com`, password: "long-enough" };
    await send(visitor, "POST", "/user/register", account);
    assert.equal(await send(visitor, "POST", "/user/login", { email_or_username: name, password: account.password }), 200);

    const page = await open("/admin/users", { as: "admin" });
    await page.getByLabel("Name or email").fill(name);
    await page.getByRole("button", { name: "Search" }).click();
    await page.getByText("1 user matching").waitFor();
    await page.getByRole("button", { name: `Block ${name}`, exact: true }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Block", exact: true }).click();
    await page.getByText("Blocked", { exact: true }).waitFor();
    await visitor.goto(`${SITE}/tickets`);
    await visitor.getByRole("heading", { name: "Welcome back" }).waitFor();
    await page.getByRole("button", { name: `Unblock ${name}` }).click();
    await page.getByRole("button", { name: `Block ${name}`, exact: true }).waitFor();
    assert.deepEqual(page.problems, []);
  });

  test("the report covers all agencies, and others cannot open it", async () => {
    const page = await open("/admin", { as: "admin" });
    await page.getByRole("heading", { name: "Sales by agency" }).waitFor();
    await page.getByRole("row", { name: /^Galaxy Cinemas/ }).waitFor();
    const agency = await open("/admin", { as: "agency" });
    await agency.waitForURL("**/login?as=admin**");
    await agency.getByRole("heading", { name: "Admin login" }).waitFor();
    assert.equal(await agency.getByRole("link", { name: "Create an account" }).count(), 0);
  });
});

describe("accessibility and phone layout", () => {
  test("very long names wrap instead of stretching the page", async () => {
    const long = "Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft";
    const context = await browser.newContext({ ...PHONE, storageState: sessions.user });
    const page = await context.newPage();
    // Give every movie and theater the long name, wherever it appears.
    await page.route("**/api/**", async (route) => {
      const response = await route.fetch();
      if (!/json/.test(response.headers()["content-type"])) return route.fulfill({ response });
      const body = (await response.text()).replace(/"(title|movie_title|theater_name|theater_address)":\s*"(?:[^"\\]|\\.)*"/g, `"$1": "${long}"`);
      return route.fulfill({ response, body });
    });
    const checkWidth = async (where) => {
      await page.locator("h1, h2, h3", { hasText: long }).first().waitFor();
      const [wide, screen] = await page.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth]);
      assert.ok(wide <= screen, `${where} is ${wide}px wide on a ${screen}px screen`);
    };
    await page.goto(SITE);
    await checkWidth("home");
    await openSeats(page);
    await checkWidth("seats");
    await page.locator("[data-testid=seat]:enabled").first().click();
    await page.getByRole("button", { name: "Proceed to payment" }).click();
    await page.getByRole("timer").waitFor();
    await checkWidth("checkout");
    await page.getByRole("button", { name: /^Pay ₹/ }).click();
    await page.getByRole("button", { name: "Approve payment" }).click();
    await page.getByRole("heading", { name: "You’re booked" }).waitFor();
    await checkWidth("ticket");
    await page.goto(`${SITE}/movies/1`);
    await checkWidth("movie");
    await page.goto(`${SITE}/tickets`);
    await page.locator("[data-testid=booking]").first().waitFor();
    await checkWidth("tickets");
  });

  const check = (name, path, options = {}, prepare) => {
    for (const theme of ["light", "dark"]) scan(`${name}, ${theme}`, path, { theme, ...options }, prepare);
  };
  const scan = (name, path, options, prepare = async () => {}) =>
    test(name, async () => {
      const page = await open(path, { phone: true, bypassCSP: true, reducedMotion: "reduce", ...options });
      await prepare(page);
      await page.getByRole("status", { name: "Loading" }).first().waitFor({ state: "detached" });
      const { pageWidth, viewport } = await page.evaluate(() => ({
        pageWidth: document.documentElement.scrollWidth,
        viewport: document.documentElement.clientWidth,
      }));
      assert.ok(pageWidth <= viewport, `page is ${pageWidth}px wide on a ${viewport}px screen`);
      await page.addScriptTag({ path: AXE });
      const { violations } = await page.evaluate(() => axe.run());
      assert.deepEqual(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target).join(" ")}`), []);
    });

  const seatMap = async (page) => {
    await openSeats(page);
    await page.locator("[data-testid=seat]:enabled").first().click();
  };
  check("movies", "/");
  check("movies on a computer", "/", { phone: false });
  check("choosing a city", "/", {}, async (page) => {
    await page.getByRole("button", { name: /^City:/ }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Mumbai" }).waitFor();
  });
  check("filtered movies", "/?genre=Drama", {}, (page) => page.locator(".movie-card").first().waitFor());
  check("movie", "/", {}, async (page) => {
    await page.locator(".movie-card").first().click();
    await page.locator("[data-testid=showtime]").first().waitFor();
  });
  check("seats", "/", { as: "user" }, seatMap);
  check("log in", "/login");
  check("log in as an agency", "/login?as=agency");
  check("create account", "/register?as=agency");
  check("tickets", "/tickets", { as: "user" });
  check("agency shows", "/manage/shows", { as: "agency" });
  check("agency theaters", "/manage/theaters", { as: "agency" });
  check("agency movies", "/manage/movies", { as: "agency" });
  check("edit screen dialog", "/manage/theaters", { as: "agency" }, async (page) => {
    await page.getByRole("button", { name: /^Edit screen/ }).first().click();
    await page.getByRole("button", { name: "Save screen" }).waitFor();
  });
  check("admin report", "/admin", { as: "admin" }, (page) => page.getByRole("heading", { name: "Sales by agency" }).waitFor());
  check("admin users", "/admin/users", { as: "admin" }, (page) => page.locator("[data-testid=account]").first().waitFor());
  check("admin agencies", "/admin/agencies", { as: "admin" }, (page) => page.locator("[data-testid=account]").first().waitFor());
  check("admin discounts", "/admin/discounts", { as: "admin" }, (page) => page.locator("[data-testid=discount]").first().waitFor());
  check("add discount dialog", "/admin/discounts", { as: "admin" }, async (page) => {
    await page.getByRole("button", { name: "Add discount" }).click();
    await page.getByLabel("Percent off").waitFor();
  });
  check("admin reviews", "/admin/reviews", { as: "admin" }, (page) => page.locator("[data-testid=review]").first().waitFor());
  check("profile", "/profile", { as: "user" }, (page) => page.getByLabel("Username").waitFor());
  check("agency profile", "/manage/profile", { as: "agency" }, (page) => page.getByLabel("Agency name").waitFor());
  check("review dialog", "/tickets", { as: "user" }, async (page) => {
    await page.getByRole("tab", { name: /^Past/ }).click();
    await page.getByRole("button", { name: /^(Rate this movie|Edit your review)$/ }).first().click();
    await page.getByRole("button", { name: "Save review" }).waitFor();
  });
  check("admin login", "/login?as=admin");
  check("edit show dialog", "/manage/shows", { as: "agency" }, async (page) => {
    await page.locator("[data-testid=show]").getByRole("button", { name: /^Edit/ }).first().click();
    await page.getByRole("button", { name: "Save changes" }).waitFor();
  });
  check("add show dialog", "/manage/shows", { as: "agency" }, (page) => page.getByRole("button", { name: "Add show" }).click());
  check("checkout", "/", { as: "user" }, async (page) => {
    await seatMap(page);
    await page.getByRole("button", { name: "Proceed to payment" }).click();
    await page.getByRole("timer").waitFor();
  });
  check("ticket", "/tickets", { as: "user" }, async (page) => {
    await openSeats(page);
    await page.locator("[data-testid=seat]:enabled").last().click();
    await page.getByRole("button", { name: "Proceed to payment" }).click();
    await page.getByRole("button", { name: /^Pay ₹/ }).click();
    await page.getByRole("button", { name: "Approve payment" }).click();
    await page.getByRole("heading", { name: "You’re booked" }).waitFor();
  });
  check("dashboard on a computer", "/manage", { as: "agency", phone: false });
  check("payment", "/", { as: "user" }, async (page) => {
    await seatMap(page);
    await page.getByRole("button", { name: "Proceed to payment" }).click();
    await page.getByRole("button", { name: /^Pay ₹/ }).click();
    await page.getByRole("button", { name: "Approve payment" }).waitFor();
  });
  check("agency dashboard", "/manage", { as: "agency" });
  check("check in", "/manage/check-in", { as: "agency" });
});
