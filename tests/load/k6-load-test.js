import http from 'k6/http';
import { check, sleep } from 'k6';

const BASE_URL = __ENV.API_URL || 'http://localhost:4000/api/v1';

export const options = {
  stages: [
    { duration: '20s', target: 15 },
    { duration: '40s', target: 50 },
    { duration: '20s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<500'],
    http_req_failed: ['rate<0.02'],
  },
};

export default function () {
  // 1. Health check
  const health = http.get(`${BASE_URL}/health`);
  check(health, { 'health 200': (r) => r.status === 200 });

  // 2. Public form catalog search
  const forms = http.get(`${BASE_URL}/forms?search=PAN&limit=10`);
  check(forms, { 'forms 200': (r) => r.status === 200 });

  // 3. Categories listing
  const cats = http.get(`${BASE_URL}/forms/categories`);
  check(cats, { 'categories 200': (r) => r.status === 200 });

  sleep(1);
}
