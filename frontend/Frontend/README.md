# Frontend ProjectFlow

Application React/Vite reliée à l’API Express de `../../Backend`. Le guide racine [`../../README.md`](../../README.md) décrit la configuration de PostgreSQL, le lancement des deux serveurs dans des terminaux séparés, et le déploiement sans Docker.

## Lancer en développement

Depuis ce dossier, copiez `.env.example` vers `.env.local` si le fichier n’existe pas, puis :

```powershell
npm ci
npm run dev
```

Vite sert le site sur `http://localhost:5173` et relaie `/api` vers `http://localhost:4000`. Configurez `VITE_API_URL` et, si nécessaire, `VITE_DEV_API_TARGET` dans `.env.local`. Lancez aussi l’API séparément avec `npm run dev` dans `../../Backend`.

## Construire

```powershell
npm run build
npm run lint
npm run preview
```

En développement, Vite relaie `/api` vers le backend. En production, publiez `dist` sur un hébergeur statique et configurez cet hébergeur pour transmettre `/api` au service backend, ou définissez `VITE_API_URL` avec l’URL publique de l’API.
