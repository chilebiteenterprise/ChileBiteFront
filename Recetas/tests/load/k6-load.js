import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:4321';
const MODE = (__ENV.K6_MODE || 'smoke_stress').toLowerCase();

export const options =
  MODE === 'heavy'
    ? {
        stages: [
          { duration: '15s', target: 20 },
          { duration: '30s', target: 80 },
          { duration: '15s', target: 150 },
          { duration: '15s', target: 0 },
        ],
        thresholds: {
          http_req_failed: ['rate<0.02'],
          http_req_duration: ['p(95)<2000'],
        },
      }
    : {
        stages: [
          { duration: '5s', target: 15 },
          { duration: '10s', target: 45 },
          { duration: '5s', target: 75 },
          { duration: '5s', target: 0 },
        ],
        thresholds: {
          http_req_failed: ['rate<0.02'],
          http_req_duration: ['p(95)<2000'],
        },
      };

export default function () {
  const resHome = http.get(`${BASE_URL}/`, {
    responseCallback: http.expectedStatuses(200, 429),
  });
  check(resHome, { 'GET / 200 o 429 (sin 5xx)': (r) => r.status === 200 || r.status === 429 });

  const resStatus = http.get(`${BASE_URL}/api/payments/status`, {
    responseCallback: http.expectedStatuses(200, 429),
  });
  check(resStatus, { 'GET /api/payments/status 200 o 429': (r) => r.status === 200 || r.status === 429 });

  const resCopilot = http.get(`${BASE_URL}/api/copilot`, {
    responseCallback: http.expectedStatuses(200, 429),
  });
  check(resCopilot, { 'GET /api/copilot 200 o 429': (r) => r.status === 200 || r.status === 429 });

  const resAdmin = http.get(`${BASE_URL}/api/admin/dashboard`, {
    responseCallback: http.expectedStatuses(401, 429),
  });
  check(resAdmin, { 'GET /api/admin/dashboard bloquea 401/429': (r) => r.status === 401 || r.status === 429 });

  sleep(0.2);
}
