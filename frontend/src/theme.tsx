import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { Button } from "./components/button";

/** Dark until the visitor chooses light. public/theme.js applies the choice on load. */
export function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains("dark"));
  const toggle = () => {
    document.documentElement.classList.toggle("dark", !dark);
    localStorage.setItem("theme", dark ? "light" : "dark");
    setDark(!dark);
  };
  return (
    <Button variant="ghost" size="icon" onClick={toggle} aria-label={dark ? "Use light mode" : "Use dark mode"}>
      {dark ? <Sun className="size-5!" /> : <Moon className="size-5!" />}
    </Button>
  );
}
