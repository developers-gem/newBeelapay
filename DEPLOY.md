# Putting BeelaPay on your server

Everything runs on one server, at one address:

| Address | What it is |
|---|---|
| `example.com` | Public website |
| `example.com/app` | Web app for customers and shops |
| `example.com/admin` | Administration, for you and your staff |
| `example.com/api` | API, also used by the mobile app |

**This is a demo version.** Bank transfers, mobile money, cards, exchange rates and SMS are
simulated. Don't take real money or real identity documents with it.

## What you need

- A Linux server with 4 GB of memory and 20 GB of free disk. MongoDB 7 needs a processor with AVX, which
  the cheapest virtual servers sometimes lack.
- [Docker](https://docs.docker.com/engine/install/), including Docker Compose.
- A DNS "A" record for `example.com` pointing at the server.
- Ports 80 and 443 open.

## Install

1. Copy the source code to the server and open the deployment folder:

   ```bash
   unzip beelapay-source.zip && cd beelapay/web/infrastructure/deploy
   ```

2. Create the settings file, with your own domain and the super admin's phone number. This also creates
   random passwords and keys:

   ```bash
   ./setup.sh example.com +211900000001
   ```

   It prints the super admin's password. You can also find it in `.env`.

3. Build and start. The first time takes several minutes. The databases are set up automatically:

   ```bash
   docker compose up -d --build
   ```

4. Check that everything says "running" or "healthy". `migrate` should say "Exited (0)":

   ```bash
   docker compose ps -a
   ```

5. Open `https://example.com/admin` and sign in with that phone number and password. Then change the
   password under Profile & security.

## Administration

| Page | What you do there |
|---|---|
| All users | Find any customer, shop or staff member, see their details and activity, suspend or reactivate them |
| Staff | Add staff, choose what each may do, suspend them, give them a new password. Super admins only |
| Activity | See who did what, when and from which address, for everyone or one person |

Some actions, such as reversing a payment, need a second staff member to approve them, so add at least
one more person under Staff.

If the super admin forgets the password, create a new one on the server:

```bash
docker compose exec api npm run create-staff -- --phone +211900000001 --reset-password
```

## If nginx already runs on the server

1. In `.env`, empty this line: `COMPOSE_PROFILES=`
2. Start as above. BeelaPay then listens only on the server itself, on port 8080.
3. Add this block, then get a certificate with `certbot --nginx`:

   ```nginx
   server {
     listen 80;
     server_name example.com;
     client_max_body_size 10m;
     location / {
       proxy_pass http://127.0.0.1:8080;
       proxy_set_header Host $host;
       proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
       proxy_set_header X-Forwarded-Proto $scheme;
     }
   }
   ```

If Cloudflare or a load balancer sits in front as well, set `TRUST_PROXY: 3` for `api` in
`docker-compose.yml`. Otherwise all visitors share one rate limit,
and the activity log shows the wrong addresses.

## Showing it to someone

1. Open an account at `https://example.com/app/register`. The code appears on screen, because no SMS is sent.
2. Choose a PIN, then create and activate a wallet.
3. Add money. It is test money.
4. Under identity verification, upload **both** an ID and a selfie. Any picture works. With only one, it is rejected.
5. Sign in as staff and approve the customer. They can then order cards.

Codes for password and PIN resets are never shown on screen, since anyone could then take over an account.
You can read them on the server:

```bash
docker compose logs api | grep sandbox-sms | tail -3
```

## Showing the prototype instead

The prototype has every screen, including the ones that are design only, filled with sample data. It needs no
database and nothing anyone types leaves their browser. Two ways to host it:

- **On its own, on any web space:** run this in `web`, then upload everything in `web/prototype/dist`:

  ```bash
  npm ci && ./scripts/build-prototype.sh
  ```

- **At the normal addresses:** put `VITE_DEMO=true` in `.env` and run `docker compose up -d --build`.
  Set it back to `false` for the live version, which never shows sample data.

`web/documentation/24_Prototype.md` lists what works on the server and what is design only.

## Changing something

- **Prices, interest, banks and provider charges:** in the administration area, under Prices and settings.
- **Address, or website wording:** edit `.env`, then run `docker compose up -d --build`.
- **New source code:** back up, replace the files but keep `web/infrastructure/deploy/.env`, then run the same
  command. Database updates run by themselves.
- **Coming from a version with `app.` and `api.` addresses:** add `SUPER_ADMIN_PHONE=` and
  `SUPER_ADMIN_PASSWORD=` (10 characters or more) to `.env`, then run
  `docker compose up -d --build --remove-orphans`. They are only used if there is no super admin yet.
  Rebuild the phone apps with the new API address below.

## Backup

Do this daily, and keep copies on another machine, together with `.env`:

```bash
docker compose exec -T postgres pg_dump -U beelapay -Fc beelapay_ledger > ledger.dump
```

```bash
docker compose exec -T mongodb mongodump --quiet --archive --gzip --db beelapay > app.gz
```

```bash
docker compose exec -T api tar -C /data/documents -cf - . > documents.tar
```

To restore on a new, empty server, use the same `.env` and start only the databases:

```bash
docker compose up -d --wait postgres mongodb
```

```bash
docker compose exec -T postgres pg_restore -U beelapay -d beelapay_ledger < ledger.dump
```

```bash
docker compose exec -T mongodb mongorestore --quiet --archive --gzip < app.gz
```

```bash
docker compose up -d --build --wait api && docker compose exec -T api tar -C /data/documents -xf - < documents.tar
```

```bash
docker compose up -d --build
```

`docker compose down` stops everything and keeps the data. Adding `-v` **deletes all data**.

## Mobile app

The Android app must be built with your API address:

```bash
cd mobile && flutter build apk --release --dart-define=API_BASE_URL=https://example.com/api/v1
```

The iPhone app needs a Mac. See `mobile/ios/README.md`.

## If something is wrong

| What you see | What to do |
|---|---|
| Any problem | `docker compose logs --tail 100 api` |
| Certificate warning, or no page | Check the DNS record and ports 80 and 443, then `docker compose logs caddy` |
| "No connection to BeelaPay" in the web app | The API is not running. Look at `docker compose ps -a` and its log |
| No super admin to sign in with | `docker compose logs api \| grep "super admin"` says why |
| `mongodb` keeps restarting | The processor has no AVX. Use another server type |
| Password authentication failed | `.env` was replaced after the database was created. Put the original back |

## Before real customers

In `.env`, set `NODE_ENV=production`, `SHOW_SIGNUP_CODES=false` and `SAMPLE_PROVIDER_CHARGES=false`.
That alone is not enough: BeelaPay also needs its licences and approvals, and real SMS, bank, mobile-money,
card and exchange-rate services. See `web/documentation/19_Production_Readiness_Operations.md` and
`web/documentation/22_MVP_Gap_Analysis.md`.
