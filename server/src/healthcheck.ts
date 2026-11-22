// Docker HEALTHCHECK: asks the app's own /health endpoint and exits 0 (healthy) or 1 (unhealthy).
// Uses 127.0.0.1, not "localhost": inside containers "localhost" may resolve to IPv6 first, while the
// app listens on IPv4.
import http from 'node:http';
import https from 'node:https';

const port = Number(process.env.PORT ?? 3444);
const useHttps = process.env.HTTPS === 'true';
const client = useHttps ? https : http;

const req = client.request(
  {
    host: '127.0.0.1',
    port,
    path: '/health',
    timeout: 5000,
    // The certificate is issued for the Pi's address, not 127.0.0.1; this check only needs "is it alive".
    rejectUnauthorized: false,
  },
  (res) => process.exit(res.statusCode === 200 ? 0 : 1),
);
req.on('error', () => process.exit(1));
req.on('timeout', () => {
  req.destroy();
  process.exit(1);
});
req.end();
