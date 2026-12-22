const token = (name) => `rgb(var(--${name}) / <alpha-value>)`;

/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Atkinson Hyperlegible Next Variable"', "system-ui", "sans-serif"],
        mono: ['"Atkinson Hyperlegible Mono Variable"', "ui-monospace", "monospace"],
      },
      colors: {
        page: token("page"),
        panel: token("panel"),
        sunken: token("sunken"),
        line: token("line"),
        control: token("control"),
        ink: token("ink"),
        muted: token("muted"),
        accent: {
          DEFAULT: token("accent"),
          hover: token("accent-hover"),
          text: token("accent-text"),
        },
        danger: token("danger"),
        warn: token("warn"),
        ok: token("ok"),
        added: token("added"),
        deleted: token("deleted"),
      },
    },
  },
  plugins: [],
};
