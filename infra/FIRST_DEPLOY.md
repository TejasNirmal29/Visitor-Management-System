# Visitmi — first deploy bootstrap

CI never uses passwordless broad sudo. The `deploy` user writes under
`/opt/visitor-management-system` and runs Docker only. Host nginx is admin-only.
**Do not** add `NOPASSWD: ALL`.

## One-time production (as admin)

```bash
DEPLOY_USER=deploy

sudo mkdir -p /opt/visitor-management-system
sudo chown -R "$DEPLOY_USER:$DEPLOY_USER" /opt/visitor-management-system

DATA=/mnt/racca-data/visitmi
sudo mkdir -p \
  "$DATA/database" \
  "$DATA/uploads" \
  "$DATA/export" \
  "$DATA/backups/database" \
  "$DATA/backups/uploads"
sudo chown -R 70:70     "$DATA/database"
sudo chown -R 1000:1000 "$DATA/uploads" "$DATA/export"
sudo chown root:root    "$DATA/backups" "$DATA/backups/database" "$DATA/backups/uploads"
sudo chmod 700          "$DATA/database"
sudo chmod 700          "$DATA/backups" "$DATA/backups/database" "$DATA/backups/uploads"
```

After the first CI deploy copies `infra/nginx/sites-available/visitmi.conf`:

```bash
SITE_SRC=/opt/visitor-management-system/infra/nginx/sites-available/visitmi.conf
sudo mkdir -p /etc/nginx/sites-available /etc/nginx/sites-enabled
sudo cp "$SITE_SRC" /etc/nginx/sites-available/visitmi.conf
sudo ln -sfn /etc/nginx/sites-available/visitmi.conf /etc/nginx/sites-enabled/visitmi.conf
# Obtain TLS certs for visitmi.raccainfotech.com via certbot if missing
sudo nginx -t && sudo systemctl reload nginx
```

Visitmi is single-slot (ports 3003/8003/5004); no flip sudoers file.

## SSH (from Windows PowerShell)

```powershell
ssh -i "$env:USERPROFILE\.ssh\deploy_key" deploy@43.242.226.33
```

GitHub Actions secrets should match this host:

- `SSH_HOST` = `43.242.226.33`
- `SSH_USER` = `deploy`
- `SSH_PRIVATE_KEY` = contents of `deploy_key`

## Secrets hygiene

- Keep every `.env*` at mode `600`.
- Keep `SSH_PRIVATE_KEY` only in GitHub Actions.
- Enable GitHub Environment protection on `production` where used.
- `APP_ENCRYPTION_KEY` may be set as a dedicated GitHub secret. If omitted, the
  deployment workflow derives a purpose-specific key from `OTP_SECRET`. Keep
  `OTP_SECRET` stable while encrypted OAuth/TOTP credentials exist; rotating it
  changes the derived encryption key and requires re-encrypting those credentials
  before the rotation.
