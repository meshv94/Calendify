/**
 * __tests__/routes/auth.test.js
 *
 * Integration tests for POST /api/auth/register and POST /api/auth/login.
 *
 * Strategy:
 *   - Mock the mysql2/promise pool so no real DB is required.
 *   - Mock bcryptjs to make hashing/comparing deterministic and instant.
 *   - Use supertest to drive the full Express middleware stack.
 */

// ── Set required env vars before app loads ────────────────────────────────
process.env.DB_HOST     = 'localhost';
process.env.DB_USER     = 'test';
process.env.DB_PASSWORD = 'test';
process.env.DB_NAME     = 'test';
process.env.JWT_SECRET  = 'test-secret-key-for-jest';
process.env.NODE_ENV    = 'test';

// ── Mock MySQL pool ───────────────────────────────────────────────────────
const mockExecute = jest.fn();
const mockQuery   = jest.fn();

jest.mock('mysql2/promise', () => ({
  createPool: () => ({
    execute:       mockExecute,
    query:         mockQuery,
    getConnection: jest.fn().mockResolvedValue({
      execute:          mockExecute,
      query:            mockQuery,
      beginTransaction: jest.fn().mockResolvedValue(),
      commit:           jest.fn().mockResolvedValue(),
      rollback:         jest.fn().mockResolvedValue(),
      release:          jest.fn(),
    }),
    end: jest.fn().mockResolvedValue(),
  }),
}));

// ── Mock Winston logger to silence test output ────────────────────────────
jest.mock('../../src/config/logger', () => ({
  error: jest.fn(),
  warn:  jest.fn(),
  info:  jest.fn(),
  http:  jest.fn(),
  debug: jest.fn(),
}));

// ── Mock bcryptjs ─────────────────────────────────────────────────────────
jest.mock('bcryptjs', () => ({
  hash:    jest.fn().mockResolvedValue('$hashed$'),
  compare: jest.fn(),
}));

const request = require('supertest');
const bcrypt  = require('bcryptjs');
const app     = require('../../src/app');

afterEach(() => jest.clearAllMocks());

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/register
// ─────────────────────────────────────────────────────────────────────────────

describe('POST /api/auth/register', () => {
  const validBody = {
    name:     'Test User',
    email:    'test@example.com',
    password: 'Password123!',
  };

  test('201 — creates user and returns tokens', async () => {
    // email-exists check returns no row
    mockExecute.mockResolvedValueOnce([[]])
    // INSERT returns insertId
               .mockResolvedValueOnce([{ insertId: 42 }])
    // SELECT new user row
               .mockResolvedValueOnce([[{
                 id: 42, name: 'Test User', email: 'test@example.com',
                 timezone: 'UTC', created_at: new Date(),
               }]])
    // INSERT refresh token
               .mockResolvedValueOnce([{ insertId: 1 }]);

    const res = await request(app).post('/api/auth/register').send(validBody);

    expect(res.status).toBe(201);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toHaveProperty('accessToken');
  });

  test('409 — returns CONFLICT when email is already registered', async () => {
    // email-exists check returns one row
    mockExecute.mockResolvedValueOnce([[{ id: 1 }]]);

    const res = await request(app).post('/api/auth/register').send(validBody);

    expect(res.status).toBe(409);
    expect(res.body.success).toBe(false);
  });

  test('422 — rejects invalid email format', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validBody, email: 'not-an-email' });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  test('422 — rejects short password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ ...validBody, password: 'abc' });

    expect(res.status).toBe(422);
    expect(res.body.success).toBe(false);
  });

  test('422 — rejects missing required fields', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ email: 'x@x.com' });   // missing name + password

    expect(res.status).toBe(422);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// POST /api/auth/login
// ─────────────────────────────────────────────────────────────────────────────

describe('POST /api/auth/login', () => {
  const credentials = { email: 'test@example.com', password: 'Password123!' };

  const dbUser = {
    id: 1, name: 'Test User', email: 'test@example.com',
    password_hash: '$hashed$', is_active: 1,
    timezone: 'UTC', created_at: new Date(),
  };

  test('200 — returns tokens on valid credentials', async () => {
    mockExecute
      .mockResolvedValueOnce([[dbUser]])     // findByEmail
      .mockResolvedValueOnce([{ insertId: 99 }]);  // INSERT refresh token

    bcrypt.compare.mockResolvedValueOnce(true);

    const res = await request(app).post('/api/auth/login').send(credentials);

    expect(res.status).toBe(200);
    expect(res.body.data).toHaveProperty('accessToken');
    expect(res.body.data).toHaveProperty('refreshToken');
  });

  test('401 — wrong password', async () => {
    mockExecute.mockResolvedValueOnce([[dbUser]]);
    bcrypt.compare.mockResolvedValueOnce(false);

    const res = await request(app).post('/api/auth/login').send(credentials);

    expect(res.status).toBe(401);
    expect(res.body.success).toBe(false);
  });

  test('401 — unknown email', async () => {
    mockExecute.mockResolvedValueOnce([[]]);   // user not found

    const res = await request(app).post('/api/auth/login').send(credentials);

    expect(res.status).toBe(401);
  });

  test('422 — rejects missing email', async () => {
    const res = await request(app)
      .post('/api/auth/login')
      .send({ password: 'Password123!' });

    expect(res.status).toBe(422);
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// GET /api/health
// ─────────────────────────────────────────────────────────────────────────────

describe('GET /api/health', () => {
  test('200 — returns health status', async () => {
    const res = await request(app).get('/api/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expect(res.body).toHaveProperty('uptime');
    expect(res.body).toHaveProperty('timestamp');
  });
});

// ─────────────────────────────────────────────────────────────────────────────
// 404 catch-all
// ─────────────────────────────────────────────────────────────────────────────

describe('404 handler', () => {
  test('returns 404 for unknown routes', async () => {
    const res = await request(app).get('/api/no-such-route');
    expect(res.status).toBe(404);
    expect(res.body.code).toBe('NOT_FOUND');
  });
});
