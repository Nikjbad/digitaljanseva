import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { createApp } from '../src/app.js';

function request(server, path, options = {}) {
  return new Promise((resolve, reject) => {
    const addr = server.address();
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: addr.port,
        path,
        method: options.method || 'GET',
        headers: options.headers || {},
      },
      (res) => {
        let body = '';
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => {
          resolve({ status: res.statusCode, headers: res.headers, body });
        });
      },
    );
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

test('API security headers, request ID, 404, and RBAC guards', async () => {
  const app = createApp();
  const server = app.listen(0);
  try {
    // 1. Unknown route returns structured 404 + Helmet + Request ID
    const notFound = await request(server, '/api/v1/does-not-exist');
    assert.equal(notFound.status, 404);
    assert.ok(notFound.headers['x-request-id']);
    assert.equal(notFound.headers['x-content-type-options'], 'nosniff');
    assert.equal(JSON.parse(notFound.body).error.code, 'NOT_FOUND');

    // 2. Protected routes reject unauthenticated callers with 401
    const me = await request(server, '/api/v1/auth/me');
    assert.equal(me.status, 401);

    const adminMetrics = await request(server, '/api/v1/admin/metrics');
    assert.equal(adminMetrics.status, 401);

    const docsList = await request(server, '/api/v1/documents');
    assert.equal(docsList.status, 401);

    // 3. OpenAPI JSON endpoint is reachable
    const spec = await request(server, '/api/v1/openapi.json');
    assert.equal(spec.status, 200);
    assert.equal(JSON.parse(spec.body).info.title, 'DigitalJanSeva Production REST API');

    // 4. AI status endpoint never leaks API key
    const aiStatus = await request(server, '/api/v1/ai/status');
    assert.equal(aiStatus.status, 200);
    assert.equal(aiStatus.body.includes('AI_API_KEY'), false);
    assert.equal(JSON.parse(aiStatus.body).data.apiKey, undefined);
  } finally {
    server.close();
  }
});

test('Registration validation returns actionable field errors', async () => {
  const app = createApp();
  const server = app.listen(0);
  try {
    const invalidPassword = await request(server, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Test Citizen',
        email: 'test@example.com',
        phone: '',
        password: 'password1',
        acceptPrivacyPolicy: true,
      }),
    });
    assert.equal(invalidPassword.status, 400);
    assert.equal(JSON.parse(invalidPassword.body).error.details[0].message, 'Password must contain an uppercase letter');

    const invalidPhone = await request(server, '/api/v1/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Test Citizen',
        email: 'test@example.com',
        phone: '123',
        password: 'Password1',
        acceptPrivacyPolicy: true,
      }),
    });
    assert.equal(invalidPhone.status, 400);
    assert.equal(JSON.parse(invalidPhone.body).error.details[0].message, 'Enter a valid 10-digit Indian mobile number');
  } finally {
    server.close();
  }
});
