// Runs before the page is drawn. Everyone starts in dark mode until they choose light.
if (localStorage.getItem("theme") === "light") document.documentElement.classList.remove("dark");
