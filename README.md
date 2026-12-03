# Dial Registry & Web

Community tweaks registry (`feed.json`) and interactive Setup Builder website for [Dial](https://github.com/m3rcha/dial).

## Structure

- `tweaks/` — Declarative community tweak definitions (`schemaVersion: 1`).
- `scripts/build-feed.mjs` — Validates tweaks and builds `feed.json` + site catalog data.
- `site/` — Static web app for browsing tweaks and generating `dial:v1:` Setup Codes.
- `feed.json` — Live feed consumed by Dial (`https://raw.githubusercontent.com/m3rcha/dial-registry/main/feed.json`).

## Validate & Build

```bash
npm test
npm run build
```

## License

[MIT](LICENSE)
