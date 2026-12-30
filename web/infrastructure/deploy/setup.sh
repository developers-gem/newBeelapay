#!/bin/sh
# Writes .env with your addresses and new random secrets. Never overwrites an existing one.
#   ./setup.sh example.com +211900000001
# The phone number is what the first super admin signs in with.
set -eu
cd "$(dirname "$0")"

domain="${1:-}"
phone="${2:-}"
[ -n "$domain" ] && printf %s "$phone" | grep -Eq '^\+?[0-9]{8,20}$' || {
  echo "Usage: ./setup.sh example.com +211900000001" >&2
  echo "The second part is the super admin's phone number, digits only, with the country code." >&2
  exit 1
}
[ ! -e .env ] || { echo ".env already exists. Edit it instead: new secrets would lock you out of your data." >&2; exit 1; }

secret() { openssl rand -hex 32; }
umask 077
admin_password=$(openssl rand -hex 10)

cat > .env <<EOF
# The address. It needs a DNS record pointing at this server.
SITE_DOMAIN=$domain

# The first super admin, created the first time the API starts. Changing these later does nothing.
SUPER_ADMIN_PHONE=$phone
SUPER_ADMIN_PASSWORD=$admin_password
SUPER_ADMIN_NAME="Super Admin"

# Gets HTTPS certificates automatically. Empty it if nginx already uses ports 80 and 443.
COMPOSE_PROFILES=https

# Demo settings. Before real customers use it: NODE_ENV=production, and both of the others false.
NODE_ENV=staging
SHOW_SIGNUP_CODES=true
SAMPLE_PROVIDER_CHARGES=true

# Website. true replaces "early access" with "Open an account".
LAUNCHED=false
# The app's pages in the two stores, once it is published there.
ANDROID_APP_URL=
IPHONE_APP_URL=
SUPPORT_EMAIL=info@beelagroup.com
SUPPORT_PHONE=
# true shows every screen with sample data and uses no server. See DEPLOY.md.
VITE_DEMO=false

# Secrets. Keep a private copy: the database password can't be changed here later.
POSTGRES_PASSWORD=$(secret)
JWT_ACCESS_SECRET=$(secret)
JWT_REFRESH_SECRET=$(secret)
DOCUMENT_SIGNING_SECRET=$(secret)
PAYMENT_PROVIDER_WEBHOOK_SECRET=$(secret)
CARD_ISSUER_WEBHOOK_SECRET=$(secret)
EOF
cat <<EOF
Created .env for $domain.

Super admin sign-in, once everything is running:
  Address:  https://$domain/admin
  Phone:    $phone
  Password: $admin_password
Change this password after signing in, under Profile & security.
EOF
