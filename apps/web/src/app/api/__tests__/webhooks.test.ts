import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import crypto from 'node:crypto';

vi.mock('@/lib/supabase/service', () => ({
  getServiceClient: vi.fn(() => ({
    from: vi.fn().mockReturnThis(),
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    single: vi.fn().mockResolvedValue({ data: null, error: null }),
    maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
  })),
}));

describe('Payment & WhatsApp Webhook Security Tests', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('Payment Webhooks (Stripe / Providers)', () => {
    it('rejects forged payment webhook request with invalid signature', async () => {
      const { POST } = await import('@/app/api/webhooks/payments/route');
      const forgedPayload = JSON.stringify({ id: 'evt_test_123', type: 'invoice.payment_succeeded' });
      
      const req = new NextRequest('http://localhost:3000/api/webhooks/payments?provider=stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'stripe-signature': 't=1234567890,v1=forged_invalid_signature_hex_value',
        },
        body: forgedPayload,
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
      const data = await res.json();
      expect(data.error).toMatch(/verification failed/i);
    });

    it('rejects request with missing signature header', async () => {
      const { POST } = await import('@/app/api/webhooks/payments/route');
      const forgedPayload = JSON.stringify({ id: 'evt_test_123' });
      
      const req = new NextRequest('http://localhost:3000/api/webhooks/payments?provider=stripe', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: forgedPayload,
      });

      const res = await POST(req);
      expect(res.status).toBe(400);
    });
  });

  describe('WhatsApp Webhook Security (Meta API)', () => {
    const VERIFY_TOKEN = 'test-meta-verify-token';
    const SECRET = 'test-meta-app-secret-123456789';

    beforeEach(() => {
      process.env.META_WHATSAPP_WEBHOOK_VERIFY_TOKEN = VERIFY_TOKEN;
      process.env.META_WHATSAPP_WEBHOOK_SECRET = SECRET;
    });

    it('GET: rejects invalid verify_token during hub challenge', async () => {
      const { GET } = await import('@/app/api/communication/webhooks/whatsapp/route');
      const req = new NextRequest(
        'http://localhost:3000/api/communication/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=wrong_token&hub.challenge=test_challenge_code',
      );

      const res = await GET(req);
      expect(res.status).toBe(403);
      const text = await res.text();
      expect(text).toContain('Verification failed');
    });

    it('GET: accepts valid verify_token and echoes back challenge', async () => {
      const { GET } = await import('@/app/api/communication/webhooks/whatsapp/route');
      const challenge = 'valid_challenge_12345';
      const req = new NextRequest(
        `http://localhost:3000/api/communication/webhooks/whatsapp?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=${challenge}`,
      );

      const res = await GET(req);
      expect(res.status).toBe(200);
      const text = await res.text();
      expect(text).toBe(challenge);
    });

    it('POST: rejects forged request with invalid HMAC signature', async () => {
      const { POST } = await import('@/app/api/communication/webhooks/whatsapp/route');
      const body = JSON.stringify({ object: 'whatsapp_business_account', entry: [] });

      const req = new NextRequest('http://localhost:3000/api/communication/webhooks/whatsapp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Hub-Signature-256': 'sha256=0000000000000000000000000000000000000000000000000000000000000000',
        },
        body,
      });

      const res = await POST(req);
      expect(res.status).toBe(401);
      const text = await res.text();
      expect(text).toContain('Invalid webhook signature');
    });

    it('POST: rejects request without X-Hub-Signature-256 header', async () => {
      const { POST } = await import('@/app/api/communication/webhooks/whatsapp/route');
      const body = JSON.stringify({ object: 'whatsapp_business_account' });

      const req = new NextRequest('http://localhost:3000/api/communication/webhooks/whatsapp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body,
      });

      const res = await POST(req);
      expect(res.status).toBe(401);
    });

    it('POST: accepts correctly signed HMAC-SHA256 payload with valid signature', async () => {
      const { POST } = await import('@/app/api/communication/webhooks/whatsapp/route');
      const rawBody = JSON.stringify({
        object: 'whatsapp_business_account',
        entry: [
          {
            id: 'WHATSAPP_ID',
            changes: [
              {
                value: {
                  messaging_product: 'whatsapp',
                  metadata: { display_phone_number: '12345', phone_number_id: '12345' },
                  statuses: [],
                },
                field: 'messages',
              },
            ],
          },
        ],
      });

      const hmac = crypto.createHmac('sha256', SECRET);
      hmac.update(rawBody);
      const signature = `sha256=${hmac.digest('hex')}`;

      const req = new NextRequest('http://localhost:3000/api/communication/webhooks/whatsapp', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Hub-Signature-256': signature,
        },
        body: rawBody,
      });

      const res = await POST(req);
      expect(res.status).toBe(200);
      const json = await res.json();
      expect(json.success).toBe(true);
    });
  });
});
