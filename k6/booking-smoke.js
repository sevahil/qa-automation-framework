/* global __ENV */
import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.RESTFUL_BOOKER_BASE_URL || 'https://restful-booker.herokuapp.com';

export const options = {
  vus: 2,
  duration: '20s',
  thresholds: {
    http_req_failed: ['rate<0.05'],
    http_req_duration: ['p(95)<2000'],
  },
};

export default function () {
  const ping = http.get(`${BASE_URL}/ping`);
  check(ping, {
    'ping is 2xx': (r) => r.status >= 200 && r.status < 300,
  });

  const authPayload = JSON.stringify({ username: 'admin', password: 'password123' });
  const authParams = { headers: { 'Content-Type': 'application/json' } };
  const auth = http.post(`${BASE_URL}/auth`, authPayload, authParams);
  check(auth, {
    'auth is 200': (r) => r.status === 200,
    'auth returns a token': (r) => r.json('token') !== undefined,
  });

  const listing = http.get(`${BASE_URL}/booking`);
  check(listing, {
    'booking list is 200': (r) => r.status === 200,
  });

  sleep(1);
}
