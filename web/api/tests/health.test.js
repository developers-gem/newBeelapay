import './helpers/testEnv.js';
import { describe, it, expect } from 'vitest';
import request from 'supertest';

const { createApp } = await import('../src/app.js');
const app = createApp();

/**
 * No real MongoDB connection is opened in this test (see
 * tests/helpers/fakeCollection.js for why). mongoose.connection.readyState
 * is therefore 0 (disconnected), which /health correctly reports as "down"
 * for the mongodb dependency — i.e. this test verifies the health endpoint's
 * *reporting logic* is honest about an unreachable dependency, which is
 * exactly the behavior you want from a health check.
 */
describe('GET /api/v1/health', () => {
  it('responds with a structured health payload reflecting real dependency state', async () => {
    const res = await request(app).get('/api/v1/health');
    expect([200, 503]).toContain(res.status);
    expect(res.body.service).toBe('beelapay-api');
    expect(res.body.dependencies).toHaveProperty('mongodb');
    expect(res.body.dependencies.mongodb.status).toBe('down'); // honest: not connected in this unit test
  });

  it('echoes/generates a correlation id header', async () => {
    const res = await request(app).get('/api/v1/health');
    expect(res.headers['x-correlation-id']).toBeTruthy();
  });
});

describe('GET /api/docs', () => {
  it('serves the API documentation (the spec must parse with the server\'s own YAML reader)', async () => {
    const res = await request(app).get('/api/docs/');
    expect(res.status).toBe(200);
  });
});

describe('errorHandler', () => {
  it('answers 404, not 500, when an address holds something that is not an id', async () => {
    const { default: mongoose } = await import('mongoose');
    const { errorHandler } = await import('../src/middleware/errorHandler.js');
    let castError;
    try {
      new mongoose.Query().cast(mongoose.model('Probe', new mongoose.Schema({})), { _id: 'abc' });
    } catch (err) {
      castError = err;
    }
    const res = { status(code) { this.code = code; return this; }, json(body) { this.body = body; } };
    errorHandler(castError, { correlationId: 'c' }, res);
    expect([res.code, res.body.error.code]).toEqual([404, 'NOT_FOUND']);
  });
});
