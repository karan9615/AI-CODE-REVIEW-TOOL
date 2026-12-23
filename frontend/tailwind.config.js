const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;
const status = (name) => ({ DEFAULT: token(name), soft: token(`${name}-soft`) });

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Geist Variable"', "system-ui", "sans-serif"],
        mono: ['"Geist Mono Variable"', "ui-monospace", "monospace"],
      },
      colors: {
        page: token("page"),
        panel: token("panel"),
        sunken: token("sunken"),
        line: token("line"),
        control: token("control"),
        ink: token("ink"),
        muted: token("muted"),
        accent: { ...status("accent"), hover: token("accent-hover"), text: token("accent-text") },
        danger: status("danger"),
        warn: status("warn"),
        ok: status("ok"),
        added: { DEFAULT: token("added"), gutter: token("added-gutter") },
        deleted: { DEFAULT: token("deleted"), gutter: token("deleted-gutter") },
        // The logo's own background. The same in both themes.
        brand: { DEFAULT: "#0D0F1C", raised: "#1A1C2E", line: "#262940", muted: "#A5A7C2" },
        // The picture next to the sign-in form: the logo's violet, darkened. The same in both themes.
        picture: { DEFAULT: "#1F1450", line: "#4A3C8C", text: "#B9AEE8", added: "#15403F", deleted: "#451A4C" },
      },
      boxShadow: {
        card: "0 1px 2px rgb(var(--shadow) / 0.04), 0 2px 8px -2px rgb(var(--shadow) / 0.05)",
        float: "0 4px 12px rgb(var(--shadow) / 0.08), 0 16px 40px -8px rgb(var(--shadow) / 0.18)",
      },
      keyframes: {
        slide: { "0%": { transform: "translateX(-100%)" }, "100%": { transform: "translateX(350%)" } },
      },
      animation: { slide: "slide 1.6s ease-in-out infinite" },
    },
  },
  plugins: [],
};
