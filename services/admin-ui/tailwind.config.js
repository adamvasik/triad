/** @type {import('tailwindcss').Config} */
export default {
    content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
    theme: {
        extend: {
            // -------------------------------------------------------
            // 🌈 COLOR SYSTEM — Inspired by the TRIAD logo (blue gradient + neutral grays)
            // -------------------------------------------------------
            colors: {
                // 🔵 Brand colors — main gradient tones from the logo
                primary: {
                    DEFAULT: "#007BFF", // main brand blue — buttons, links, accents
                    light: "#33A1FF", // hover / subtle gradients
                    dark: "#005FCC", // active / focus states
                    foreground: "#FFFFFF", // text/icons on primary backgrounds
                },

                // 🔷 Secondary accent — lighter blue tone for highlights
                secondary: {
                    DEFAULT: "#00B8F0", // complementary cyan from gradient
                    light: "#4CD3FF", // hover or glow accents
                    dark: "#008EC2", // contrast text or subtle borders
                    foreground: "#FFFFFF",
                },

                // ⚪️ Neutral palette — for backgrounds, borders, and text
                neutral: {
                    50: "#F9FAFB", // main background
                    100: "#F3F4F6", // card / surface background
                    200: "#E5E7EB", // light borders / separators
                    300: "#D1D5DB", // subtle text
                    400: "#9CA3AF", // secondary text
                    500: "#6B7280", // placeholder / muted text
                    600: "#4B5563", // normal text
                    700: "#374151", // headings
                    800: "#1F2937", // dark backgrounds
                    900: "#111827", // dark mode background
                },

                // ✅ Success — confirmation, completed states
                success: {
                    DEFAULT: "#16A34A",
                    light: "#4ADE80",
                    dark: "#15803D",
                    foreground: "#FFFFFF",
                },

                // ⚠️ Warning — caution or pending actions
                warning: {
                    DEFAULT: "#FACC15",
                    light: "#FDE68A",
                    dark: "#CA8A04",
                    foreground: "#1F2937",
                },

                // ❌ Error — destructive actions or failed states
                error: {
                    DEFAULT: "#EF4444",
                    light: "#FCA5A5",
                    dark: "#B91C1C",
                    foreground: "#FFFFFF",
                },

                // 🔘 Info — neutral messages, tooltips, or system states
                info: {
                    DEFAULT: "#3B82F6",
                    light: "#93C5FD",
                    dark: "#1E40AF",
                    foreground: "#FFFFFF",
                },

                // 🖤 Base — for dark mode / elevated surfaces
                base: {
                    DEFAULT: "#0F172A", // dark background
                    surface: "#1E293B", // card / container background
                    border: "#334155", // border lines
                    foreground: "#E2E8F0", // text on dark surfaces
                },

                // ✨ Special UI tones — gradients, focus rings, shadows
                gradient: {
                    start: "#007BFF",
                    middle: "#00B8F0",
                    end: "#33A1FF",
                },

                overlay: "rgba(0, 0, 0, 0.5)", // modal backdrop
                focus: "#2563EB", // input / button focus outline
            },

            // -------------------------------------------------------
            // 🖋 TYPOGRAPHY SYSTEM — clean sans-serif + modern heading contrast
            // -------------------------------------------------------
            fontFamily: {
                sans: ["Inter", "system-ui", "sans-serif"], // primary UI font
                heading: ["Poppins", "system-ui", "sans-serif"], // titles / logos
                mono: ["JetBrains Mono", "monospace"], // code / technical
            },

            // -------------------------------------------------------
            // 📏 SPACING & RADIUS — for consistent modern UI design
            // -------------------------------------------------------
            borderRadius: {
                sm: "0.25rem",
                DEFAULT: "0.5rem", // cards, buttons
                lg: "1rem",
                xl: "1.5rem",
                full: "9999px", // pills / avatars
            },

            boxShadow: {
                sm: "0 1px 2px 0 rgba(0,0,0,0.05)",
                DEFAULT: "0 2px 6px rgba(0,0,0,0.1)",
                md: "0 4px 10px rgba(0,0,0,0.15)",
                lg: "0 8px 20px rgba(0,0,0,0.2)",
                glow: "0 0 15px rgba(0, 123, 255, 0.4)", // brand glow (hover)
            },

            // -------------------------------------------------------
            // 🌓 DARK MODE SUPPORT — color tokens automatically adapt
            // -------------------------------------------------------
            darkMode: "class",
        },
    },
    plugins: [],
};
