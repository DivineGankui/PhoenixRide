# PhoenixRide

A React and Vite delivery website for Accra, Ghana, with Django, SQLite and Django admin.

## Run locally on Windows

From the project folder containing package.json, use PowerShell with Node.js 22.14+ and Python 3.10+.

```powershell
py run_local.py
```

The launcher creates an isolated Python environment, installs Django, installs the locked npm dependencies if Vite or Leaflet is missing, builds React and applies database migrations. Create your administrator account at the first prompt. Password characters stay hidden. Use the same start command on later visits. Stop with Ctrl+C.

- [Customer website](http://127.0.0.1:8000/)
- [Book a delivery](http://127.0.0.1:8000/#delivery)
- [Track a delivery](http://127.0.0.1:8000/#tracking)
- [Delivery dashboard](http://127.0.0.1:8000/dashboard/)
- [Django administration](http://127.0.0.1:8000/admin/deliveries/delivery/)

Use the Django address for the built website. Apache alone cannot run the Python API. While editing React, leave Django running and use `npm run dev` in another terminal. Vite forwards /api requests to Django. Restart the launcher to rebuild the version served on port 8000.

## Use all three dashboards together

Restart with `py run_local.py` and reopen each login page once after the upgrade. Old shared cookies are retired. Existing accounts, passwords, bookings and payments stay unchanged.

| Account | Open in a normal tab | Shares sign-in with |
| --- | --- | --- |
| Staff | [Dispatch](http://127.0.0.1:8000/dashboard/) | [Django admin](http://127.0.0.1:8000/admin/) |
| Rider | [Rider dashboard](http://127.0.0.1:8000/rider/) | Rider jobs and notifications |
| Customer | [Customer dashboard](http://127.0.0.1:8000/customer/) | Public booking, tracking and payment pages |

Each row uses separate session and CSRF cookies. Sign out of each row separately on a shared device. One account per row can be active per browser profile. Use the same hostname throughout. A delivery created by dispatch stays unlinked even if a customer is signed in on another tab. To book for the signed-in customer, use the public booking form. If you need an older guest payment, enter the tracking number and original phone number again.

## Customer accounts and history

- Sign up at [Create account](http://127.0.0.1:8000/customer/register/) with a full name, unique username and password. Use [Customer sign in](http://127.0.0.1:8000/customer/login/) on later visits. Select the account icon on the website or **My account** in the mobile menu.
- Customer, rider and staff accounts can stay signed in together in separate tabs of one browser. Use **My account** to change your password, reduce motion or sign out.
- Select **Book a delivery** after signing in. The review shows the account that will receive the booking. Guests can still book. When signing in from the review, return to the booking tab and press **refresh account** before submitting.
- **Deliveries** and **Payments** support search by tracking number, route or service. Open a row for its timeline, amount, status and applicable payment actions. The lists refresh every 30 seconds while visible. Close the details panel to refresh the list immediately. Paystack remains in test mode.
- Migration 0008 keeps earlier bookings unassigned. To link an older or guest delivery, the customer provides the tracking number and the code under **My account**. Dispatch opens that delivery under **Deliveries → Link a customer account**, calls the original booking number and verifies the request before entering the code and confirming. This requires permission to change deliveries. Each booking can be linked once. No other bookings with the same phone number are included.
- Customers must sign in to see payment information for linked bookings. Guest payment lookup still uses the original booking session or tracking number and phone. Bookings from before the payments upgrade have no payment record.

## Customer ratings and rider reviews

Run `py run_local.py` to apply migration 0009 and rebuild all three dashboards. Existing completed deliveries with a linked customer and an assigned rider are eligible immediately.

1. In the customer dashboard, open **Deliveries** and select **Ready to rate**. Open a delivery, choose one to five stars and optionally add up to 500 characters. Submit once per delivery. Customers can reopen the delivery to see the moderation status. Dispatch must verify and link guest bookings first.
2. In the admin dashboard, open **Reviews**. Search by rider, tracking number or comment. Filter by rating and moderation status. Select the tracking number to check the delivery. Approve legitimate reviews regardless of rating. Hide spam, abuse and comments containing personal details. Moderators can reverse a decision. PhoenixRide records the latest moderator and decision time and preserves the original rating and text.
3. In the rider dashboard, open **Rider rating** for the average, star distribution and five most recent approved comments. Only approved ratings count. The rider feedback panel omits customer names and booking details. Submitted text appears exactly as written. Public tracking never includes reviews.

Superusers have full access. Other dispatch staff need delivery and rider viewing access plus **Can view review** to read the queue. Grant **Can change review** to moderators. Dashboards refresh every 30 seconds when visible.

## Live rider tracking

1. Create a delivery on the website as a signed-in customer. Assign it to an on-duty rider. After confirmation and pickup, the rider can share during **Picked up** or **Out for delivery**.
2. While stationary, open the [rider dashboard](http://127.0.0.1:8000/rider/), choose **Share live location** on that job and allow location access. Only one delivery per rider can receive updates at a time. Sharing is optional and starts again only with a new tap after the page reloads.
3. Open **Track latest** or the delivery row in the [customer dashboard](http://127.0.0.1:8000/customer/). The homepage tracker also shows the map to the owner. For new guest bookings use the original booking session (last ten guest bookings). A guest payment lookup does not unlock GPS. Ask dispatch to verify and link older bookings to a customer account.
4. Keep the rider page visible. For a local test, use two windows side by side. Allow device location in the operating system too. The rider page requests a fresh reading roughly every ten seconds. The visible map checks every six seconds. The circle shows reported accuracy. Drag to explore and press the crosshair to follow again.
5. Use **Stop** to end sharing. Reassignment, cancellation, delivery, rider logout or going off duty also end access. The map clears on the next check. Lost connectivity, a locked screen or browser suspension can interrupt updates. A position expires after 60 seconds at most. Reopen the rider page and restart sharing if needed.

The local launcher listens only on the computer's loopback interface. For real phones, use a properly deployed HTTPS site with a shared backend. The local Django process keeps the latest point in its memory cache. No travel history is written to SQLite. For multiple workers use a private shared expiring cache and serialize updates per rider across workers.

Leaflet loads the visible map area from [OpenStreetMap](https://www.openstreetmap.org/copyright) over the internet. This reveals the approximate viewed area and viewer IP to the tile service. PhoenixRide sends no booking numbers or customer details to it. Review the [tile policy](https://operations.osmfoundation.org/policies/tiles/) and provision an appropriate tile provider before scaling up.

## Booking and dispatch

1. Enter the pickup, destination, service, name and phone. Review before submitting. The server validates the details, saves the request and returns a random tracking number. Keep the receipt number. No email or SMS is sent.
2. Sign into the delivery dashboard with your existing Django staff account, open Deliveries, search by tracking number, customer, phone or location, and open the request. Contact the customer about the price and pickup time.
3. Save each change as it happens. The sequence is Request received, Confirmed, Picked up, Out for delivery and Delivered. Cancellation is possible before delivery. Both cancellation and delivery are final. The history records the account and time of each change.
4. Enter the number in Track Delivery or use the receipt link. The visible tracker refreshes every 30 seconds until a final stage. The live map appears during eligible deliveries for the booking owner. A tracking number alone shows milestones only. The public lookup omits addresses, names, phone numbers, parcel contents and notes. The contact form remains an email composer.

Use a separate staff account for each dispatcher. Grant staff status and the view permission for Delivery. Grant change for status updates and add for creating bookings. The dashboard and Django admin share one session. Signing out ends both. Reserve superuser access for the owner. To reset an administrator password locally, run the following from the project folder, replacing USERNAME.

```powershell
& "$HOME\.phoenixride\venv\Scripts\python.exe" backend\manage.py changepassword USERNAME
```

## Dashboard

Open the dashboard at the Django address after a build. Select any total or queue to filter deliveries. The overview shows all-time counts and seven-day booking trends grouped by current status. Analytics covers bookings created in the selected period in Accra time. The activity log uses the time each status changed. Lists refresh every 30 seconds while visible with the details panel closed. Press / to search. Use the account menu to reduce motion.

## Rider management

Use the existing Django launcher after updating. It applies migration 0002 automatically. Existing bookings start unassigned. Back up the local database with the server stopped before upgrading.

1. In **Dashboard → Riders**, click **Add rider**. Enter a name, unique phone number and vehicle. Area and registration are optional. A local Ghanaian phone number is stored in +233 format.
2. Use **Assign delivery** on an on-duty rider, select an open unassigned booking and confirm. Alternatively, open a booking from Deliveries and use **Assign rider**. Choose **Change** to reassign or remove a rider. Contact the rider directly about pickup. Set up login access separately. No automatic message is sent.
3. A rider can hold multiple jobs. Off-duty riders keep their current assignments and cannot receive new ones. Delivered and cancelled bookings retain their rider for history and no longer count as active. Assignment changes are recorded privately inside each booking. Update the delivery status separately when the parcel moves.
4. Search by name, phone, service area, vehicle or registration. The counts on each card open the matching jobs. The **Unassigned** button shows open deliveries awaiting a rider.

Superusers already have full access. For other staff, use Django admin to grant **View delivery** and **View rider**. Grant **Change delivery** to assign and update bookings. Grant **Add rider** and **Change rider** to manage profiles and duty status.

## Rider login and dashboard

With the server stopped, back up the database before updating. Running the launcher applies all pending migrations, keeping all rider profiles and assignments. Logins are opt-in for each profile.

1. With the owner account, open **Dashboard → Riders → Login access**. Pick a unique username and a temporary password. Share those details privately. For delegated account management, a staff account needs **View delivery**, **View rider** and **Can manage rider login access**.
2. Open [Rider login](http://127.0.0.1:8000/rider/) through the website footer. You can keep dispatch open in another tab. The first login requires a password change. Use the same login access panel to reset or disable credentials. Going off duty preserves access to assigned jobs.
3. Riders can open assigned jobs, call customers and launch Google Maps for either address. Opening a map sends that address to Google. Riders confirm each step in order. Riders cannot cancel or reassign work. Customers can cancel before pickup. Only dispatch can reassign work. Updates reach the same delivery record used for tracking. The dashboard refreshes every 30 seconds while visible and when returning to the tab. History keeps the last 30 closed jobs without customer contact details.
4. The launcher listens only on this computer. A rider on a separate phone needs a deployed HTTPS site and its address. Keep the local development server private.

## Proof of delivery

1. Once a parcel is **Out for delivery**, the assigned rider can choose **Mark as delivered**. Select who accepted it, enter their name, confirm the handover and choose **Save proof**. Dispatch and Django admin also require these details when completing a delivery.
2. Open **Dashboard → Proof of delivery** to find a receipt by tracking number, recipient, location or the person who recorded it. Filter by handover date, open the receipt and choose **Print receipt** to print or save a PDF.

The receipt records the signed-in user's confirmation and the server time when saved. It does not collect a recipient signature or independently verify identity. Public tracking and rider history omit recipient details. Migration 0004 preserves earlier deliveries without creating receipts for them.

## In-app notifications

Use the bell in the dispatch or rider dashboard. Choose **Unread** to filter the list. Open a row to review its delivery, select the orange dot to mark just that alert as read, or choose **Mark all as read**. Read status is private to your account. The list refreshes when you open it and with dashboard updates, normally every 30 seconds while visible.

- Dispatch sees new bookings, completed deliveries and cancellations. The history starts with events after migration 0005. Existing deliveries and proof records remain unchanged.
- Riders see current assignments. Reassignment removes the old alert, and closing a job removes it from the rider inbox. Completed jobs remain in the rider's existing History view.
- Customers see a temporary banner when the status of the delivery they are currently tracking changes. Selecting the banner returns to tracking. Clearing the number stops updates. There are no background push, email or SMS messages.

## Delivery pricing and fare calculator

- Enter a pickup address, drop-off address and service in **Book a delivery** to get an estimate before providing contact details. A preview sends just these three fields to Django. Enter areas as part of real addresses, for example “Oxford Street, Osu” and “East Legon”. The sample Local Delivery base fee of GH₵15.00 plus the A–B route fee of GH₵8.00 gives GH₵23.00.
- Open **Dashboard → Pricing** as the owner. To delegate, grant staff **View delivery** and **Can change rate card**. Edit **Service fees**, **Route fees** and the comma-separated **Areas** in zones A, B and C. Route fees apply in both directions. A zero route fee adds nothing to the base. A blank service fee requests a quote.
- The **Test a fare** panel previews edits before you select **Save rates**. The initial figures and zone assignments are examples. Check them before clearing **Label estimates as sample rates** and saving. Each save affects new requests only.
- Matching uses whole area names, ignoring case and punctuation. More specific names such as East Legon Hills take priority over East Legon. Unknown or conflicting zones and services with blank fees go to dispatch for a manual quote. Nationwide and international shipping start with blank fees. Prices use the selected service and areas. The booking saves the calculated total as the delivery fee.
- Migration 0006 leaves previous deliveries without a fare. Each new booking stores its own estimate or manual-quote status. The rate card version is checked at submission and retries preserve the original receipt. Fare details are available to dispatch and on the customer’s receipt. They are excluded from public tracking.

## Cancellations and refunds

1. From **Customer → Deliveries**, open your own booking at **Request received** or **Confirmed**. Select **Cancel delivery**, choose a reason and confirm. Cancellation is final. After pickup, contact dispatch. Staff can cancel an undelivered order from its details. The reason appears in the private timeline. Cancelled jobs leave the rider’s active list and stop sharing location.
2. Open **Dispatch → Cancellations**. Use **Needs attention** to review paid cancellations or outstanding checkouts. Unpaid cash bookings need no refund. On localhost, use **Verify with Paystack** for a pending checkout. A verified late payment goes into review.
3. For a single verified Mobile Money payment, check the order, reference and amount. Choose **Approve full refund** and **Confirm refund**. This uses the original test transaction and the full charge in GHS. It requires a configured Paystack test key, dispatch access and the Django permission `deliveries.change_refund` (included for superusers). No real funds move.
4. Use **Check refund status** on localhost. On an HTTPS test site, signed refund events also trigger a lookup. Customers can reopen the delivery or select **Check payment status** to see the latest recorded result.
5. If confirmation is missing, check the saved refund reference in Paystack. Investigate duplicate charges, failures and requests for more information there. PhoenixRide retains the original request and blocks a second submission. The status check only reads the result.

## Delivery payments

Stop the local server and back up the SQLite database before upgrading. Run `py run_local.py` to build and apply migration 0007. Payment records start with new bookings. Earlier deliveries keep their original workflow.

- **Cash on delivery** is available immediately. At handover, confirm receipt of the full amount and complete proof of delivery. PhoenixRide records the collector, timestamp and proof together. This records cash received by the rider or dispatcher, without tracking subsequent remittance.
- **Mobile Money** uses [Paystack hosted checkout](https://paystack.com/docs/payments/accept-payments/) in test mode only. Use sample bookings. A verified test transaction unlocks pickup for testing and does not collect real funds. Never dispatch a real parcel based on a test payment.
- **Manual quotes** require staff with permission to change deliveries. Agree on a fee first, then open **Dashboard → Payments**, choose the booking and set the fee once. The customer can open tracking and check the payment again. Both methods require a fee before pickup.
- **Payment review** lets staff search by tracking number or Paystack reference, filter by method or status, and recheck a checkout. Investigate reversals, duplicate successes and payments received after cancellation in Paystack. Full test refunds require staff approval. Staff cannot manually mark refunds as processed.

### Test Paystack locally

1. Stop the server. Run `py configure_paystack.py` and enter your Paystack test secret at the hidden prompt. The default file is `$HOME\.phoenixride\paystack-test.key` outside the repository. An environment variable named `PAYSTACK_SECRET_KEY` takes precedence. Live keys are rejected. Never place secrets in React, Git or a public web directory.
2. Restart with `py run_local.py` and open http://127.0.0.1:8000/ in the same browser. Select Mobile Money during review, submit a sample request and save the tracking number. Enter an email for the Paystack receipt. Use [Paystack test details](https://paystack.com/docs/payments/test-payments/) on the hosted page. PhoenixRide never asks for wallet credentials.
3. After the redirect, Django verifies the transaction against the saved amount in pesewas, reference, test domain, currency and channel. If the return is interrupted, use **Track delivery → Check payment status**. In a different session enter the original booking phone number first. Resume an existing checkout if still pending.
4. Localhost cannot receive provider webhooks. For a publicly reachable HTTPS test deployment, set `PAYSTACK_CALLBACK_URL` to `https://your-host/api/payments/return/` and configure `https://your-host/api/payments/webhook/` in Paystack test settings. For a signing secret beginning with `whsec_`, set `PAYSTACK_WEBHOOK_SECRET` on the server. Without that variable PhoenixRide checks the legacy X-Paystack-Signature using the test key. Signed charge.success events trigger server verification. Never expose the development server.

## Storage and deployment

Local database and key files live in `$HOME\.phoenixride` outside the project and XAMPP. Keep the directory private. Stop the server and back up db.sqlite3 and django.key before moving machines. Setting PHOENIX_DATA_DIR to a different absolute private folder selects a separate database and environment.

This configuration is for local development. Keep the development server on loopback. Public deployment needs a Python host, production settings with DEBUG disabled, appropriate hosts, secure cookies and HTTPS, static asset serving, shared rate limits, persistent storage, backups and a data retention policy. A static upload of dist alone cannot serve bookings.

## Development checks

```powershell
npm test
npm run build
Push-Location backend
& "$HOME\.phoenixride\venv\Scripts\python.exe" manage.py test
Pop-Location
```

- backend/deliveries contains the schema, migration, booking form, JSON endpoints and admin.
- src/api.js sends same-origin JSON requests with Django CSRF protection.
- src/components/Booking.jsx and Tracking.jsx handle the customer workflow.
- Keep the six service names in src/content.js and backend/deliveries/models.py aligned.
- Edit the business email and optional phone in src/delivery.js. Verify service coverage and support hours before launch.

The original logo and six services are retained. The courier, packing and handover photos are AI-generated brand illustrations.
