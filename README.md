# PhoenixRide

React and Vite migration of Divine Kojo Gankui’s delivery website for Accra, Ghana.
The original logo and six services are retained. The courier, packing and handover scenes are AI-generated brand illustrations.

## Run on Windows

Install Node.js 22.12 or newer (Node 24 is suitable). Extract the ZIP and open the folder containing package.json in VS Code. In its terminal run

```powershell
npm ci
npm run dev
```

Open the local address printed by Vite. Stop the server with Ctrl+C. Run the dev command again to resume editing. Vite serves the app directly without XAMPP.

## Checks and deployment

- Run `npm test` for the tracking, validation and draft tests.
- Run `npm run build` to generate the static site in `dist/`.
- Run `npm run preview` to serve that build locally. Use a web server for the production files.
- Upload the contents of `dist/` if you host the frontend on a static web host.

## Where to edit

- `src/main.jsx` mounts the app and loads styles.
- `src/App.jsx` arranges sections and shares the selected service with the form.
- `src/content.js` lists services and menu links.
- `src/components/Home.jsx` contains the homepage, highlights, service cards and process.
- `src/components/Navigation.jsx` handles the responsive menu and footer.
- `src/components/Booking.jsx` validates details, prepares a review screen and retains inputs during edits.
- `src/components/Tracking.jsx` renders the demo timeline.
- `src/delivery.js` contains contact settings, validation, draft creation and demo lookup.
- `src/styles/` separates common, homepage and form styles. The original logo and three compressed slideshow photos are in `public/images/`.

## Before accepting orders

The form prepares a draft. A customer must send it through their email app or copy it into a message. PhoenixRide must confirm the booking manually. The frontend has no database, automated dispatch or live location access.

Confirm the email address in `src/delivery.js`. Calls and WhatsApp are hidden while the business number is unverified. To enable both, set `businessPhone` to the verified number in international format, with +233 and the nine subscriber digits for a Ghanaian number. Check the service coverage and support hours before public launch.

Tracking uses the sample number `PR-2026-00001`. For live operations, connect the booking and lookup functions to an authenticated order management backend and replace the demo copy and sample data.

## Motion and interaction

- The homepage cycles through three photos every seven seconds. The headline and actions stay in place. Choosing a photo pauses playback. Use Play to resume.
- The footer’s Reduce motion switch saves the setting in the browser when storage is available. The device's reduced-motion preference always takes priority. Visitors can still choose a photo manually.
- Visit the tracking section and choose the sample shipment to replay the route. The route is an illustration. It does not use real tracking data.
- The slideshow lives in `src/components/Slideshow.jsx`, and the demo route is in `src/components/Route.jsx`. Edit `src/styles/motion.css` for timing, transitions and effects. `src/useMotion.js` manages preferences and one-time scroll entrances.
- Built with React, native CSS animations and IntersectionObserver. No extra animation package is required.
