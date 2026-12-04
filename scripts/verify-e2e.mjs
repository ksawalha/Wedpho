import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const API_PORT = 5091;
const API_BASE = `http://127.0.0.1:${API_PORT}`;
const TEST_DATA_DIR = path.join(os.tmpdir(), `wedpho-e2e-${Date.now()}`);
fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true });
fs.mkdirSync(TEST_DATA_DIR, { recursive: true });

class CookieSession {
  constructor(name) {
    this.name = name;
    this.cookies = new Map();
  }
  async req(urlPath, opts = {}) {
    const headers = new Headers(opts.headers || {});
    if (this.cookies.size > 0) {
      headers.set('Cookie', Array.from(this.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; '));
    }
    if (opts.json !== undefined) {
      headers.set('Content-Type', 'application/json');
      opts.body = JSON.stringify(opts.json);
    }
    const res = await fetch(`${API_BASE}${urlPath}`, { ...opts, headers });
    const setCookies = typeof res.headers.getSetCookie === 'function' ? res.headers.getSetCookie() : [];
    for (const raw of setCookies) {
      const pair = raw.split(';')[0];
      const eq = pair.indexOf('=');
      if (eq > 0) {
        const k = pair.slice(0, eq).trim();
        const v = pair.slice(eq + 1).trim();
        if (!v) this.cookies.delete(k);
        else this.cookies.set(k, v);
      }
    }
    const text = await res.text();
    let data = null;
    try {
      data = text ? JSON.parse(text) : null;
    } catch {
      data = text;
    }
    return { status: res.status, headers: res.headers, data, rawText: text };
  }
}

async function waitForHealth() {
  let lastErr;
  for (let i = 0; i < 30; i++) {
    try {
      const r = await fetch(`${API_BASE}/api/healthz`);
      if (r.ok) return await r.json();
      lastErr = new Error(`HTTP ${r.status}`);
    } catch (e) {
      lastErr = e;
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`API server failed to become healthy: ${lastErr}`);
}

function resolveApiTarget() {
  if (process.env.WEDPHO_API_EXE) {
    return { cmd: path.resolve(process.env.WEDPHO_API_EXE), args: [] };
  }
  const candidates = ['net10.0', 'net9.0'];
  for (const tfm of candidates) {
    const dir = path.resolve(`services/wedpho-api/bin/Debug/${tfm}`);
    const exe = path.join(dir, 'Wedpho.Api.exe');
    const dll = path.join(dir, 'Wedpho.Api.dll');
    if (process.platform === 'win32' && fs.existsSync(exe)) {
      return { cmd: exe, args: [] };
    }
    if (fs.existsSync(dll)) {
      return { cmd: 'dotnet', args: ['exec', dll] };
    }
  }
  return {
    cmd: 'dotnet',
    args: ['run', '--no-launch-profile', '--project', path.resolve('services/wedpho-api/Wedpho.Api.csproj')],
  };
}

const { cmd: apiExe, args: apiArgs } = resolveApiTarget();

const apiProc = spawn(
  apiExe,
  apiArgs,
  {
    env: {
      ...process.env,
      ASPNETCORE_ENVIRONMENT: 'Development',
      API_INTERNAL_PORT: String(API_PORT),
      SQLITE_DB_PATH: path.join(TEST_DATA_DIR, 'wedpho-test.db'),
      PHOTO_LOCAL_STORAGE_PATH: path.join(TEST_DATA_DIR, 'uploads'),
    },
    stdio: ['ignore', 'pipe', 'pipe'],
  },
);

let serverLogs = '';
apiProc.stdout.on('data', (d) => (serverLogs += d.toString()));
apiProc.stderr.on('data', (d) => (serverLogs += d.toString()));

try {
  const health = await waitForHealth();
  assert.equal(health.status, 'ok');
  console.log('1. Healthz passed:', health);

  const anon = new CookieSession('anon');
  const couple = new CookieSession('couple');
  const couple2 = new CookieSession('couple2');
  const photo = new CookieSession('photographer');
  const admin = new CookieSession('admin');

  // 2. Discovery & Filtering (3.1 Req.5, Req.6, Req.7, Req.8)
  const listAll = await anon.req('/api/photographers');
  assert.equal(listAll.status, 200);
  assert.ok(listAll.data.length >= 4, 'Expected at least 4 approved seeded studios');
  assert.ok(listAll.data.every((p) => p.verified === true), 'Only approved verified studios should be listed');
  assert.ok(!listAll.data.some((p) => p.studioName.includes('Maya')), 'Pending photographer must not be listed (4.2.2)');

  const filtered = await anon.req('/api/photographers?style=Editorial&service=Photography&minPrice=300&maxPrice=2000&minRating=4');
  assert.equal(filtered.status, 200);
  assert.ok(filtered.data.length >= 1);

  // 3. Authentication, Consent, Email Verification, Lockout (4.3.1, 4.3.3)
  const noConsent = await anon.req('/api/auth/register', {
    method: 'POST',
    json: {
      fullName: 'Test Couple',
      email: 'noconsent@wedpho.jo',
      password: 'Password123!',
      role: 'Couple',
      consentGiven: false,
      shareWithThirdParties: false,
    },
  });
  assert.equal(noConsent.status, 400);

  // Lockout after 5 failed attempts (4.3.1)
  const lockoutTarget = 'omar.layla@wedpho.jo';
  for (let i = 0; i < 5; i++) {
    const fail = await couple2.req('/api/auth/login', {
      method: 'POST',
      json: { email: lockoutTarget, password: 'WrongPassword!' },
    });
    assert.ok(fail.status === 401 || fail.status === 423);
  }
  const locked = await couple2.req('/api/auth/login', {
    method: 'POST',
    json: { email: lockoutTarget, password: 'WedphoCouple123!' },
  });
  assert.equal(locked.status, 423, 'Account should lock after 5 failed attempts');
  console.log('2. Auth consent & 5-attempt lockout passed');

  // Sign in Couple, Photographer (Lina), Admin
  assert.equal((await couple.req('/api/auth/login', { method: 'POST', json: { email: 'couple@wedpho.jo', password: 'WedphoCouple123!' } })).status, 200);
  assert.equal((await photo.req('/api/auth/login', { method: 'POST', json: { email: 'lina@wedpho.jo', password: 'WedphoPhoto123!' } })).status, 200);
  assert.equal((await admin.req('/api/auth/login', { method: 'POST', json: { email: 'admin@wedpho.jo', password: 'WedphoAdmin123!' } })).status, 200);

  // RBAC: Couple & Photographer cannot open Admin portal (4.3.2)
  assert.equal((await couple.req('/api/admin/dashboard')).status, 403);
  assert.equal((await photo.req('/api/admin/dashboard')).status, 403);
  assert.equal((await admin.req('/api/admin/dashboard')).status, 200);
  console.log('3. RBAC enforcement passed');

  // 4. Booking Lifecycle EFSM + Pseudocode Double-Booking Check (3.2 Req.1-8)
  const linaCard = listAll.data.find((p) => p.studioName.includes('Lina'));
  const linaProfile = (await anon.req(`/api/photographers/${linaCard.id}`)).data;
  const pkgId = linaProfile.packages[0].id;
  const futureDate = '2027-06-15';

  // First package booking on 2027-06-15 (preset package: no estimatedHours or custom services required)
  const b1Res = await couple.req('/api/bookings', {
    method: 'POST',
    json: {
      photographerId: linaCard.id,
      packageId: pkgId,
      requestType: 'Package',
      eventDate: futureDate,
      locations: ["Groom's home in Abdoun", 'Four Seasons Amman'],
      notes: 'First booking on date',
    },
  });
  assert.equal(b1Res.status, 201);
  const b1 = b1Res.data;
  assert.equal(b1.status, 'Pending');
  assert.equal(b1.estimatedHours, 0);

  // Photographer accepts first package booking -> Confirmed immediately (confirmed_on_date == 0)
  const b1Accept = await photo.req(`/api/bookings/${b1.id}`, {
    method: 'PATCH',
    json: { action: 'accept-package' },
  });
  assert.equal(b1Accept.status, 200);
  assert.equal(b1Accept.data.status, 'Confirmed');

  // Second package booking on SAME date 2027-06-15 -> Pseudocode triggers requires_second_booking_confirmation
  const b2Res = await couple.req('/api/bookings', {
    method: 'POST',
    json: {
      photographerId: linaCard.id,
      packageId: pkgId,
      requestType: 'Package',
      eventDate: futureDate,
      locations: ['Jabal Amman'],
      receptionIncluded: false,
      services: ['Photography'],
      estimatedHours: 3,
    },
  });
  assert.equal(b2Res.status, 201);
  const b2 = b2Res.data;

  const b2NoConfirm = await photo.req(`/api/bookings/${b2.id}`, {
    method: 'PATCH',
    json: { action: 'accept-package' },
  });
  assert.equal(b2NoConfirm.status, 409);
  assert.equal(b2NoConfirm.data.code, 'requires_second_booking_confirmation');

  // Now explicitly confirm second booking
  const b2Confirm = await photo.req(`/api/bookings/${b2.id}`, {
    method: 'PATCH',
    json: { action: 'accept-package', confirmSecondBooking: true },
  });
  assert.equal(b2Confirm.status, 200);
  assert.equal(b2Confirm.data.status, 'Confirmed');
  assert.equal(b2Confirm.data.secondBookingConfirmed, true);

  // Cancel confirmed booking requires confirmCancellation + predefined reason (3.2 Req.8, 4.2.3)
  const badCancel = await couple.req(`/api/bookings/${b2.id}`, {
    method: 'PATCH',
    json: { action: 'cancel', cancelReason: 'Not in list', confirmCancellation: true },
  });
  assert.equal(badCancel.status, 400);

  const missingConfirmCancel = await couple.req(`/api/bookings/${b2.id}`, {
    method: 'PATCH',
    json: { action: 'cancel', cancelReason: 'Schedule changed', confirmCancellation: false },
  });
  assert.equal(missingConfirmCancel.status, 409);

  const okCancel = await couple.req(`/api/bookings/${b2.id}`, {
    method: 'PATCH',
    json: { action: 'cancel', cancelReason: 'Schedule changed', confirmCancellation: true },
  });
  assert.equal(okCancel.status, 200);
  assert.equal(okCancel.data.status, 'Cancelled');

  // Custom quote flow + withdraw flow
  const b3Res = await couple.req('/api/bookings', {
    method: 'POST',
    json: {
      photographerId: linaCard.id,
      packageId: null,
      requestType: 'Custom',
      eventDate: '2027-07-20',
      locations: ['Dabouq'],
      receptionIncluded: true,
      services: ['Photography'],
      estimatedHours: 6,
    },
  });
  assert.equal(b3Res.status, 201);
  const b3Withdraw = await couple.req(`/api/bookings/${b3Res.data.id}`, {
    method: 'PATCH',
    json: { action: 'withdraw', cancelReason: 'Event postponed' },
  });
  assert.equal(b3Withdraw.status, 200);
  assert.equal(b3Withdraw.data.status, 'Cancelled');
  assert.equal(b3Withdraw.data.cancelReason, 'Event postponed');

  console.log('4. EFSM booking lifecycle & pre-booking pseudocode checks passed');

  // 5. Resumable Chunked Photo Upload, Delivery, Access Control (3.3, 4.1.3, 4.2.2, 4.2.5)
  const sampleBytes = Buffer.from('FAKE_JPEG_DATA_FOR_WEDPHO_RESUMABLE_UPLOAD_TEST_1234567890');
  const initRes = await photo.req(`/api/bookings/${b1.id}/photos/resumable/init`, {
    method: 'POST',
    json: { fileName: 'wedding-01.jpg', contentType: 'image/jpeg', sizeBytes: sampleBytes.length },
  });
  assert.equal(initRes.status, 200);
  const { sessionId } = initRes.data;

  // Upload first half, inspect resumable status, then upload second half
  const mid = Math.floor(sampleBytes.length / 2);
  const c1 = await photo.req(`/api/bookings/${b1.id}/photos/resumable/${sessionId}/chunk?offset=0`, {
    method: 'PUT',
    body: sampleBytes.subarray(0, mid),
  });
  assert.equal(c1.status, 200);
  assert.equal(c1.data.uploadedBytes, mid);

  const statusRes = await photo.req(`/api/bookings/${b1.id}/photos/resumable/${sessionId}`);
  assert.equal(statusRes.status, 200);
  assert.equal(statusRes.data.uploadedBytes, mid);

  const c2 = await photo.req(`/api/bookings/${b1.id}/photos/resumable/${sessionId}/chunk?offset=${mid}`, {
    method: 'PUT',
    body: sampleBytes.subarray(mid),
  });
  assert.equal(c2.status, 200);
  assert.equal(c2.data.uploadedBytes, sampleBytes.length);

  const compRes = await photo.req(`/api/bookings/${b1.id}/photos/resumable/${sessionId}/complete`, {
    method: 'POST',
    json: { fileName: 'wedding-01.jpg', contentType: 'image/jpeg', sizeBytes: sampleBytes.length, objectKey: initRes.data.objectKey },
  });
  assert.equal(compRes.status, 201);
  const uploadedPhotoId = compRes.data.id;

  // Before deliver-photos, couple cannot list photos
  assert.equal((await couple.req(`/api/bookings/${b1.id}/photos`)).status, 409);

  // Deliver photos
  const deliverRes = await photo.req(`/api/bookings/${b1.id}`, {
    method: 'PATCH',
    json: { action: 'deliver-photos' },
  });
  assert.equal(deliverRes.status, 200);
  assert.equal(deliverRes.data.photosDelivered, true);

  // Couple CAN list & download; Admin CANNOT open private booking photos (4.2.2)
  const couplePhotos = await couple.req(`/api/bookings/${b1.id}/photos`);
  assert.equal(couplePhotos.status, 200);
  assert.equal(couplePhotos.data.length, 1);
  assert.equal((await admin.req(`/api/bookings/${b1.id}/photos`)).status, 404);
  assert.equal((await admin.req(`/api/photos/${uploadedPhotoId}/download-url`, { method: 'POST' })).status, 404);

  const zipArchive = await fetch(`${API_BASE}/api/bookings/${b1.id}/photos/archive`, {
    headers: { Cookie: Array.from(couple.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ') },
  });
  assert.equal(zipArchive.status, 200);
  assert.ok(zipArchive.headers.get('content-type').includes('application/zip'));
  console.log('5. Resumable upload, delivery, ZIP archive, and 4.2.2 private photo isolation passed');

  // 6. Print Order Creation, Progression, Locking, & Export (3.5 Req.2-7)
  const poCreate = await couple.req('/api/print-orders', {
    method: 'POST',
    json: {
      bookingId: b1.id,
      items: [{ photoId: uploadedPhotoId, printSizeId: linaProfile.printSizes[0].id, quantity: 3 }],
    },
  });
  assert.equal(poCreate.status, 201);
  const poId = poCreate.data.id;

  assert.equal((await photo.req(`/api/print-orders/${poId}`, { method: 'PATCH', json: { status: 'Accepted' } })).status, 200);
  assert.equal((await photo.req(`/api/print-orders/${poId}`, { method: 'PATCH', json: { status: 'Sent to print' } })).status, 200);
  // Skipping Ready -> Delivered must fail
  assert.equal((await photo.req(`/api/print-orders/${poId}`, { method: 'PATCH', json: { status: 'Delivered' } })).status, 409);

  const poExport = await fetch(`${API_BASE}/api/print-orders/${poId}/export`, {
    headers: { Cookie: Array.from(photo.cookies.entries()).map(([k, v]) => `${k}=${v}`).join('; ') },
  });
  assert.equal(poExport.status, 200);
  assert.ok(poExport.headers.get('content-type').includes('application/zip'));
  console.log('6. Print order creation, sequential state transitions, and ZIP export passed');

  // 7. Admin Approval, Audit Log, Breach List, PDPL Export (3.6, 4.3.4, 4.3.6)
  const pendingRegs = (await admin.req('/api/admin/photographer-registrations')).data;
  const maya = pendingRegs.find((p) => p.studioName.includes('Maya'));
  assert.ok(maya, 'Seeded pending photographer Maya should appear in admin queue');
  const approveRes = await admin.req(`/api/admin/photographer-registrations/${maya.id}/decision`, {
    method: 'POST',
    json: { decision: 'approve' },
  });
  assert.equal(approveRes.status, 200);
  assert.equal(approveRes.data.approvalStatus, 'Approved');

  const afterApproveList = (await anon.req('/api/photographers')).data;
  assert.ok(afterApproveList.some((p) => p.studioName.includes('Maya')), 'Approved photographer should now appear publicly');

  const breachAffected = await admin.req('/api/admin/breach-affected-users');
  assert.equal(breachAffected.status, 200);
  assert.ok(breachAffected.data.length >= 5);

  const auditEntries = (await admin.req('/api/admin/audit-log')).data;
  assert.ok(auditEntries.some((a) => a.action === 'Approve photographer'));

  const dataExport = await couple.req('/api/account/me/export');
  assert.equal(dataExport.status, 200);
  assert.ok(dataExport.data.account.email === 'couple@wedpho.jo');
  console.log('7. Admin approval, audit log, PDPL breach tools, and personal data export passed');

  console.log('\nALL E2E API VERIFICATION CHECKS PASSED!');
} catch (err) {
  console.error('E2E VERIFICATION FAILED:', err);
  console.error('--- SERVER LOGS ---\n' + serverLogs);
  process.exitCode = 1;
} finally {
  apiProc.kill();
  await new Promise((r) => setTimeout(r, 500));
  try {
    fs.rmSync(TEST_DATA_DIR, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  } catch {}
}
