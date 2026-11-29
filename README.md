# DonaTrack

DonaTrack is a multi-page web application built with HTML5, CSS, JavaScript, Handlebars and Vite. Each page is a standalone HTML entry; JavaScript handles navigation events, API requests and session state, while all visual design stays in external stylesheets.

## Requirements

- Node.js 20.19+ or 22.12+
- npm

## Local development

```sh
npm install
npm run dev
```

Vite serves the public landing page at `/` and the native pages under `/sin-react/`. To create a production build, run `npm run build`; `npm run preview` serves that build locally. Run `npm run lint` for ESLint checks.

Set `VITE_API_GATEWAY_URL` to the backend gateway when it is not available at `http://localhost:8084`. For Google sign-in and public registration, configure `VITE_GOOGLE_CLIENT_ID` with the OAuth client ID for the application origin.

## Structure

- `index.html`: public entry page.
- `sin-react/*.html`: standalone application pages.
- `src/sin-react/`: page controllers, shared API/session helpers, Handlebars templates and styles.
- `vite.config.ts`: multi-page build inputs.
