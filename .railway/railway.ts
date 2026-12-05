import {
  defineRailway,
  github,
  image,
  preserve,
  project,
  service,
  volume,
} from 'railway/iac';

export default defineRailway(() => {
  const publicUrl = 'https://marginsbible.com';
  const publicDomain = new URL(publicUrl).hostname;
  const happyviewData = volume('happyview-data', { sizeMB: 1024 });
  const indexerData = volume('annotation-indexer-data', { sizeMB: 1024 });
  const indexer = service('annotation-indexer', {
    source: github('a-type/marginalia', { checkSuites: false }),
    build: {
      builder: 'DOCKERFILE',
      dockerfilePath: 'Indexer.Dockerfile',
    },
    replicas: { sfo: 1 },
    volumeMounts: {
      '/data': indexerData,
    },
    env: {
      HOST: '::',
      PORT: '3000',
      INDEXER_DATABASE_PATH: '/data/annotations.sqlite',
    },
  });

  const margins = service('margins-bible', {
    source: github('a-type/marginalia', { checkSuites: false }),
    build: {
      builder: 'DOCKERFILE',
      dockerfilePath: 'Dockerfile',
    },
    replicas: { sfo: 1 },
    env: {
      APP_URL: publicUrl,
      HOST: '0.0.0.0',
      NODE_ENV: 'production',
      PORT: '3000',
      VITE_HAPPYVIEW_CLIENT_KEY: preserve(),
    },
  });

  const happyview = service('happyview', {
    source: image('ghcr.io/gamesgamesgamesgamesgames/happyview:3.0.0-beta.40'),
    replicas: { sfo: 1 },
    volumeMounts: {
      '/data': happyviewData,
    },
    env: {
      BASE_PATH: '/api',
      DATABASE_URL: 'sqlite:///data/happyview.sqlite?mode=rwc',
      HOST: '0.0.0.0',
      PORT: '3000',
      PUBLIC_URL: margins.env.APP_URL,
      ALLOW_PRIVATE_HOSTS: indexer.env.RAILWAY_PRIVATE_DOMAIN,
      RUST_LOG: 'happyview=info,tower_http=info',
      SESSION_SECRET: preserve(),
      TOKEN_ENCRYPTION_KEY: preserve(),
    },
  });

  const caddy = service('caddy', {
    source: github('a-type/marginalia', { checkSuites: false }),
    build: {
      builder: 'DOCKERFILE',
      dockerfilePath: 'Caddy.Dockerfile',
    },
    replicas: { sfo: 1 },
    domains: [{ domain: publicDomain, port: 80 }],
    env: {
      APP_PRIVATE_DOMAIN: margins.env.RAILWAY_PRIVATE_DOMAIN,
      CADDY_SITE_ADDRESS: ':80',
      HAPPYVIEW_BASE_PATH: happyview.env.BASE_PATH,
      HAPPYVIEW_PRIVATE_DOMAIN: happyview.env.RAILWAY_PRIVATE_DOMAIN,
    },
  });

  return project('miraculous-connection', {
    resources: [margins, happyview, indexer, caddy, happyviewData, indexerData],
  });
});
