import React from "react";
import { Moon, Sun } from "lucide-react";
import { useTheme } from "../../context/ThemeContext";
import { IconButton } from "./AppHeader";

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  return (
    <IconButton label={isDark ? "Use light theme" : "Use dark theme"} icon={isDark ? Sun : Moon} onClick={toggleTheme} />
  );
}
