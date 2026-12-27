import { useUserContext } from "../providers/user";
import { IconButton } from "./button";

const ThemeIcon = () =>{
    const { isDark, toggleTheme } = useUserContext();

    return <IconButton icon={isDark() ? "sun" : "moon"} label={isDark() ? "Use light theme" : "Use dark theme"} onClick={toggleTheme} />;
}

export default ThemeIcon;
