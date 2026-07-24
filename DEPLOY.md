Using environment variables and GitHub Secrets for VisitMi

**Production domain:** `https://visitmi.raccainfotech.com`

**Hardened deploy (least privilege):** see [infra/FIRST_DEPLOY.md](infra/FIRST_DEPLOY.md).
CI must **not** use `sudo` for mkdir/chown or host nginx. Admin bootstraps
`/opt/visitor-management-system` and `/mnt/racca-data/visitmi` once; nginx site
install is interactive admin only. Keep `.env*` at mode `600`. **Do not** grant
`deploy` `NOPASSWD: ALL`.

SSH (Windows PowerShell):

```powershell
ssh -i "$env:USERPROFILE\.ssh\deploy_key" deploy@43.242.226.33
```

1. Local / server env file

- Copy `.env.production.example` to `.env.production` on the server and fill in secret values (DB password, SMTP credentials, JWT_SECRET, etc.).
- Keep `.env.production` out of git (add to `.gitignore`).
- Mode `600`, owned by the deploy user.
- Set `APP_URL`, `BACKEND_URL`, and `ALLOWED_ORIGINS` to `https://visitmi.raccainfotech.com`.

2. GitHub Actions / Secrets (recommended for CI-based deploy)

- Prefer the existing `.github/workflows/deploy.yml` (do not copy the obsolete sudo nginx snippets below).
- Required secrets are defined in that workflow (`SSH_HOST`, `SSH_USER`, `SSH_PRIVATE_KEY`, DB/SMTP/JWT, etc.).
- Use `SSH_HOST=43.242.226.33`, `SSH_USER=deploy`, and the private key from `%USERPROFILE%\.ssh\deploy_key`.

3. Host nginx (admin once — not CI)

```bash
# After first deploy has copied infra/nginx/sites-available/visitmi.conf:
SITE_SRC=/opt/visitor-management-system/infra/nginx/sites-available/visitmi.conf
sudo cp "$SITE_SRC" /etc/nginx/sites-available/visitmi.conf
sudo ln -sfn /etc/nginx/sites-available/visitmi.conf /etc/nginx/sites-enabled/visitmi.conf
sudo nginx -t && sudo systemctl reload nginx
```

4. Notes & security

- Never echo secrets into public logs. Use GitHub Secrets and masked outputs.
- On the server, protect `.env.production` with mode `600`.
- The SSH deploy user must already own `/opt/visitor-management-system` (see FIRST_DEPLOY.md).
