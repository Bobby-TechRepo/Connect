import type { ThemePreference } from "../common";

// Remembered in the browser as well, so that the sign-in and loading screens match the last session
const saved = (): ThemePreference =>{
    const theme = localStorage.getItem("theme");
    if(theme === "light" || theme === "dark"){
        return theme;
    }
    return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export const applyTheme = (theme: ThemePreference = saved()) =>{
    const isDark = theme === "dark";
    document.body.classList.toggle("dark", isDark);
    document.body.classList.toggle("light", !isDark);
    localStorage.setItem("theme", isDark ? "dark" : "light");
}
