#!/usr/bin/env node
/**
 * Seeds all 8 example user accounts (super_admin, support, owner, manager,
 * doctor, receptionist, nurse, patient) and the Lebanon placeholder clinic
 * ("Cedars Care Clinic", slug: "cedars-care-beirut") into Supabase Auth + DB.
 *
 * Usage:
 *   SEED_TEST_PASSWORD="YourStrongPassword123!" npm run db:seed:examples
 *
 * Requires SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and SUPABASE_SERVICE_ROLE_KEY.
 * Intended for development, staging, or pre-launch QA — never expose public test credentials in production.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const root = process.cwd();
const require = createRequire(import.meta.url);

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, 'utf8');
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env) || !process.env[key]) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(root, '.env.local'));
loadEnvFile(path.join(root, '.env'));

const supabasePkgPath = require.resolve('@supabase/supabase-js', {
  paths: [root, path.join(root, 'apps/web')],
});
const { createClient } = require(supabasePkgPath);

const supabaseUrl = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    '[seed-examples] Missing SUPABASE_URL (or NEXT_PUBLIC_SUPABASE_URL) and/or SUPABASE_SERVICE_ROLE_KEY.',
  );
  console.error('[seed-examples] Configure your .env file first, then re-run: npm run db:seed:examples');
  process.exit(1);
}

const explicitPassword = (process.env.SEED_TEST_PASSWORD || '').trim();
const generatedPassword = !explicitPassword;
const testPassword = explicitPassword || `${crypto.randomBytes(9).toString('base64url')}A1!`;

if (testPassword.length < 8) {
  console.error('[seed-examples] SEED_TEST_PASSWORD must be at least 8 characters.');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const ORGANIZATION = {
  id: '10000000-0000-4000-8000-000000000001',
  name: 'Cedars Care Healthcare Group',
  slug: 'cedars-care-group',
  email: 'info@cedarscare-demo.lb',
  phone: '+961 1 350 420',
  country: 'Lebanon',
  status: 'active',
};

const CLINIC = {
  id: '20000000-0000-4000-8000-000000000001',
  organization_id: ORGANIZATION.id,
  name: 'Cedars Care Clinic',
  slug: 'cedars-care-beirut',
  email: 'info@cedarscare-demo.lb',
  phone: '+961 1 350 420',
  whatsapp_phone: '+961 3 350 420',
  country: 'Lebanon',
  governorate: 'beirut',
  area: 'Hamra',
  city: 'Hamra',
  address: 'Hamra Street, Building 42, Beirut, Lebanon',
  timezone: 'Asia/Beirut',
  currency: 'USD',
  language: 'ar',
  languages: ['ar', 'en', 'fr'],
  map_lat: 33.8966,
  map_lng: 35.4823,
  about:
    'Verified multidisciplinary Lebanese medical center in Hamra, Beirut offering cardiology, general medicine, and preventive care with bilingual support and instant online booking.',
  status: 'active',
  registration_status: 'active',
  is_demo: true,
  is_published: true,
  setup_completion: 100,
  slot_interval_minutes: 15,
  cancellation_window_minutes: 120,
};

const ACCOUNTS = [
  {
    id: '00000000-0000-4000-8000-000000000001',
    role: 'super_admin',
    scope: 'platform',
    email: 'superadmin@cos-demo.lb',
    phone: '+961 70 100 001',
    display_name: 'Tariq Mansour',
  },
  {
    id: '00000000-0000-4000-8000-000000000002',
    role: 'support',
    scope: 'platform',
    email: 'support@cos-demo.lb',
    phone: '+961 70 100 002',
    display_name: 'Lina Darwish',
  },
  {
    id: '00000000-0000-4000-8000-000000000003',
    role: 'owner',
    scope: 'clinic',
    is_owner: true,
    email: 'owner@cos-demo.lb',
    phone: '+961 70 100 003',
    display_name: 'Nadia Karam',
  },
  {
    id: '00000000-0000-4000-8000-000000000004',
    role: 'manager',
    scope: 'clinic',
    is_owner: false,
    email: 'manager@cos-demo.lb',
    phone: '+961 70 100 004',
    display_name: 'Rami Farah',
  },
  {
    id: '00000000-0000-4000-8000-000000000005',
    role: 'doctor',
    scope: 'clinic',
    is_owner: false,
    email: 'doctor@cos-demo.lb',
    phone: '+961 70 100 005',
    display_name: 'Dr. Karim Haddad',
  },
  {
    id: '00000000-0000-4000-8000-000000000006',
    role: 'receptionist',
    scope: 'clinic',
    is_owner: false,
    email: 'reception@cos-demo.lb',
    phone: '+961 70 100 006',
    display_name: 'Sara Chahine',
  },
  {
    id: '00000000-0000-4000-8000-000000000007',
    role: 'nurse',
    scope: 'clinic',
    is_owner: false,
    email: 'nurse@cos-demo.lb',
    phone: '+961 70 100 007',
    display_name: 'Jana Nassar',
  },
  {
    id: '00000000-0000-4000-8000-000000000008',
    role: 'patient',
    scope: 'patient',
    email: 'patient@cos-demo.lb',
    phone: '+961 71 200 101',
    display_name: 'Zeina Moussa',
  },
];

async function findAllAuthUsersByEmail() {
  const map = new Map();
  let page = 1;
  while (true) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const users = data?.users ?? [];
    for (const user of users) {
      if (user.email) {
        map.set(user.email.toLowerCase(), user);
      }
    }
    if (users.length < 200) break;
    page += 1;
  }
  return map;
}

async function ensureAuthUser(existingByEmail, account) {
  const key = account.email.toLowerCase();
  const existing = existingByEmail.get(key);
  const metadata = {
    display_name: account.display_name,
    role: account.role,
    governorate: 'beirut',
    area: 'Hamra',
    city: 'Hamra',
  };

  if (existing) {
    const updatePayload = {
      email_confirm: true,
      user_metadata: { ...(existing.user_metadata ?? {}), ...metadata },
    };
    if (explicitPassword || generatedPassword) {
      updatePayload.password = testPassword;
    }
    const { data, error } = await supabase.auth.admin.updateUserById(existing.id, updatePayload);
    if (error) throw error;
    return data.user.id;
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email: account.email,
    password: testPassword,
    email_confirm: true,
    user_metadata: metadata,
  });
  if (error) throw error;
  return data.user.id;
}

function assertNoError(result, label) {
  if (result.error) {
    throw new Error(`[seed-examples] ${label} failed: ${result.error.message}`);
  }
}

async function main() {
  console.log('[seed-examples] Provisioning COS example accounts and Lebanon placeholder clinic...');

  const existingByEmail = await findAllAuthUsersByEmail();
  const authUidByRole = new Map();
  const internalUserIdByRole = new Map();

  for (const account of ACCOUNTS) {
    const authUid = await ensureAuthUser(existingByEmail, account);
    authUidByRole.set(account.role, authUid);

    if (account.scope !== 'patient') {
      const { data: userRow, error } = await supabase
        .from('users')
        .upsert(
          {
            id: account.id,
            auth_uid: authUid,
            email: account.email,
            phone: account.phone,
            display_name: account.display_name,
            status: 'active',
            registration_status: 'active',
            preferred_language: 'ar',
            governorate: 'beirut',
            area: 'Hamra',
            city: 'Hamra',
            location_lat: 33.8966,
            location_lng: 35.4823,
          },
          { onConflict: 'email' },
        )
        .select('id')
        .single();
      if (error) throw new Error(`[seed-examples] users upsert (${account.email}): ${error.message}`);
      internalUserIdByRole.set(account.role, userRow.id);
    }
  }

  for (const account of ACCOUNTS.filter((a) => a.scope === 'platform')) {
    const userId = internalUserIdByRole.get(account.role);
    assertNoError(
      await supabase.from('platform_staff').upsert(
        {
          user_id: userId,
          role: account.role,
          status: 'active',
        },
        { onConflict: 'user_id' },
      ),
      `platform_staff (${account.role})`,
    );
  }

  const { data: orgRow, error: orgError } = await supabase
    .from('organizations')
    .upsert(ORGANIZATION, { onConflict: 'slug' })
    .select('id')
    .single();
  if (orgError) throw new Error(`[seed-examples] organization upsert: ${orgError.message}`);

  const { data: clinicRow, error: clinicError } = await supabase
    .from('clinics')
    .upsert({ ...CLINIC, organization_id: orgRow.id }, { onConflict: 'slug' })
    .select('id')
    .single();
  if (clinicError) throw new Error(`[seed-examples] clinic upsert: ${clinicError.message}`);
  const clinicId = clinicRow.id;

  const year = new Date().getUTCFullYear();
  assertNoError(
    await supabase
      .from('appointment_sequences')
      .upsert({ clinic_id: clinicId, year, last_number: 2 }, { onConflict: 'clinic_id,year' }),
    'appointment_sequences',
  );

  // Working hours: Mon–Sat (1..6) 08:00–18:00, Sun (0) closed
  const workingHoursRows = [0, 1, 2, 3, 4, 5, 6].map((day) => ({
    clinic_id: clinicId,
    day_of_week: day,
    start_time: '08:00:00',
    end_time: '18:00:00',
    is_active: day !== 0,
  }));
  assertNoError(
    await supabase.from('working_hours').upsert(workingHoursRows, { onConflict: 'clinic_id,day_of_week' }),
    'working_hours',
  );

  assertNoError(
    await supabase.from('clinic_communication_settings').upsert(
      {
        clinic_id: clinicId,
        reminder_enabled: true,
        reminder_lead_times: [1440, 120],
        reminder_channels: ['email', 'whatsapp'],
        send_confirmation: true,
        send_cancellation: true,
        send_reschedule: true,
        send_status_whatsapp: true,
      },
      { onConflict: 'clinic_id' },
    ),
    'clinic_communication_settings',
  );

  const now = new Date();
  const in30Days = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000).toISOString();
  const { data: newPlan } = await supabase
    .from('plans')
    .select('id, version')
    .eq('slug', 'professional')
    .maybeSingle();

  if (newPlan?.id) {
    const { data: subRow, error: subErr } = await supabase
      .from('clinic_subscriptions')
      .upsert(
        {
          clinic_id: clinicId,
          plan_id: newPlan.id,
          plan_version_snapshot: { slug: 'professional', version: newPlan.version ?? 1 },
          status: 'active',
          billing_interval: 'monthly',
          current_period_start: now.toISOString(),
          current_period_end: in30Days,
          created_by: internalUserIdByRole.get('owner') ?? null,
        },
        { onConflict: 'clinic_id' },
      )
      .select('id')
      .single();
    if (subErr) throw new Error(`[seed-examples] clinic_subscriptions: ${subErr.message}`);

    await supabase.from('clinics').update({ subscription_id: subRow.id }).eq('id', clinicId);
  }

  const { data: legacyPlan } = await supabase
    .from('subscription_plans')
    .select('id')
    .eq('code', 'professional')
    .maybeSingle();
  if (legacyPlan?.id) {
    await supabase.from('subscriptions').upsert(
      {
        clinic_id: clinicId,
        plan_id: legacyPlan.id,
        status: 'active',
        current_period_start: now.toISOString(),
        current_period_end: in30Days,
      },
      { onConflict: 'clinic_id' },
    );
  }

  // Clinic staff memberships (owner, manager, doctor, receptionist, nurse)
  const clinicMemberships = ACCOUNTS.filter((a) => a.scope === 'clinic').map((account) => ({
    clinic_id: clinicId,
    user_id: internalUserIdByRole.get(account.role),
    role: account.role,
    is_owner: Boolean(account.is_owner),
    status: 'active',
    joined_at: now.toISOString(),
  }));
  assertNoError(
    await supabase.from('clinic_users').upsert(clinicMemberships, { onConflict: 'clinic_id,user_id' }),
    'clinic_users',
  );

  // Specialties lookup
  const { data: specialties } = await supabase.from('specialties').select('id, name');
  const specialtyIdByName = new Map((specialties ?? []).map((s) => [s.name, s.id]));

  const doctors = [
    {
      id: '30000000-0000-4000-8000-000000000001',
      clinic_id: clinicId,
      user_id: internalUserIdByRole.get('doctor') ?? null,
      specialty_id: specialtyIdByName.get('Cardiology') ?? null,
      name: 'Dr. Karim Haddad',
      license_number: 'LB-MED-4012',
      bio: 'Consultant cardiologist with 12 years of clinical experience in preventive cardiology and ECG diagnostics.',
      years_experience: 12,
      languages: ['ar', 'en', 'fr'],
      status: 'active',
      color: '#0E7A8B',
      is_public: true,
    },
    {
      id: '30000000-0000-4000-8000-000000000002',
      clinic_id: clinicId,
      user_id: null,
      specialty_id: specialtyIdByName.get('General Practice') ?? null,
      name: 'Dr. Maya Khoury',
      license_number: 'LB-MED-5189',
      bio: 'Family medicine specialist focused on primary care, preventive checkups, and chronic care coordination.',
      years_experience: 9,
      languages: ['ar', 'en'],
      status: 'active',
      color: '#2563EB',
      is_public: true,
    },
  ];
  assertNoError(await supabase.from('doctors').upsert(doctors, { onConflict: 'id' }), 'doctors');

  const doctorHours = doctors.flatMap((doc) =>
    [0, 1, 2, 3, 4, 5, 6].map((day) => ({
      doctor_id: doc.id,
      day_of_week: day,
      start_time: '09:00:00',
      end_time: '17:00:00',
      is_active: day !== 0,
    })),
  );
  assertNoError(
    await supabase.from('doctor_working_hours').upsert(doctorHours, { onConflict: 'doctor_id,day_of_week' }),
    'doctor_working_hours',
  );

  const services = [
    {
      id: '40000000-0000-4000-8000-000000000001',
      clinic_id: clinicId,
      name: 'Cardiology Consultation',
      name_ar: 'استشارة قلبية',
      description: 'Comprehensive cardiovascular examination, blood pressure check, and treatment plan.',
      duration_minutes: 30,
      price: 60,
      color: '#0E7A8B',
      active: true,
      is_public: true,
    },
    {
      id: '40000000-0000-4000-8000-000000000002',
      clinic_id: clinicId,
      name: 'General Medical Checkup',
      name_ar: 'فحص طبي عام',
      description: 'Full primary care evaluation and vital signs review.',
      duration_minutes: 30,
      price: 40,
      color: '#10B981',
      active: true,
      is_public: true,
    },
    {
      id: '40000000-0000-4000-8000-000000000003',
      clinic_id: clinicId,
      name: 'Follow-up Visit',
      name_ar: 'زيارة متابعة',
      description: 'Post-consultation review of lab results and medication response.',
      duration_minutes: 20,
      price: 30,
      color: '#6366F1',
      active: true,
      is_public: true,
    },
    {
      id: '40000000-0000-4000-8000-000000000004',
      clinic_id: clinicId,
      name: 'ECG & Cardiac Screening',
      name_ar: 'تخطيط وفحص القلب',
      description: '12-lead ECG screening with immediate physician review.',
      duration_minutes: 45,
      price: 75,
      color: '#F59E0B',
      active: true,
      is_public: true,
    },
  ];
  assertNoError(await supabase.from('services').upsert(services, { onConflict: 'id' }), 'services');

  const doctorServices = [
    { doctor_id: doctors[0].id, service_id: services[0].id },
    { doctor_id: doctors[0].id, service_id: services[2].id },
    { doctor_id: doctors[0].id, service_id: services[3].id },
    { doctor_id: doctors[1].id, service_id: services[1].id },
    { doctor_id: doctors[1].id, service_id: services[2].id },
  ];
  assertNoError(
    await supabase.from('doctor_services').upsert(doctorServices, { onConflict: 'doctor_id,service_id' }),
    'doctor_services',
  );

  // Sample patients (Zeina linked to patient@cos-demo.lb auth_uid, plus Walid walk-in)
  const patientAuthUid = authUidByRole.get('patient');
  const patients = [
    {
      id: '50000000-0000-4000-8000-000000000001',
      clinic_id: clinicId,
      first_name: 'Zeina',
      last_name: 'Moussa',
      name: 'Zeina Moussa',
      phone: '+961 71 200 101',
      email: 'patient@cos-demo.lb',
      auth_uid: patientAuthUid,
      gender: 'female',
      date_of_birth: '1992-05-14',
      governorate: 'beirut',
      area: 'Hamra',
      city: 'Hamra',
      consent_for_treatment: true,
      consent_for_data_processing: true,
      consent_for_contact: true,
      status: 'active',
    },
    {
      id: '50000000-0000-4000-8000-000000000002',
      clinic_id: clinicId,
      first_name: 'Walid',
      last_name: 'Abi Khalil',
      name: 'Walid Abi Khalil',
      phone: '+961 76 300 202',
      email: 'walid.sample@cedarscare-demo.lb',
      auth_uid: null,
      gender: 'male',
      date_of_birth: '1986-11-03',
      governorate: 'beirut',
      area: 'Verdun',
      city: 'Verdun',
      consent_for_treatment: true,
      consent_for_data_processing: true,
      consent_for_contact: true,
      status: 'active',
    },
  ];
  assertNoError(await supabase.from('patients').upsert(patients, { onConflict: 'id' }), 'patients');

  assertNoError(
    await supabase.from('patient_profiles').upsert(
      {
        patient_id: patients[0].id,
        blood_type: 'O+',
        allergies: ['Penicillin'],
        chronic_conditions: ['Mild Asthma'],
        emergency_contact_name: 'Samir Moussa',
        emergency_contact_phone: '+961 3 200 102',
        insurance_provider: 'Bankers Assurance Lebanon',
        insurance_number: 'BAL-994120',
      },
      { onConflict: 'patient_id' },
    ),
    'patient_profiles',
  );

  // Sample upcoming & completed appointments (avoid conflict if already seeded)
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  tomorrow.setUTCHours(8, 0, 0, 0); // 10:00/11:00 Beirut time
  const tomorrowEnd = new Date(tomorrow.getTime() + 30 * 60 * 1000);

  const lastWeek = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  lastWeek.setUTCHours(9, 0, 0, 0);
  const lastWeekEnd = new Date(lastWeek.getTime() + 30 * 60 * 1000);

  const appointments = [
    {
      id: '60000000-0000-4000-8000-000000000001',
      appointment_number: 'APT-DEMO-2026-0001',
      clinic_id: clinicId,
      doctor_id: doctors[0].id,
      patient_id: patients[0].id,
      service_id: services[0].id,
      status: 'confirmed',
      start_time: tomorrow.toISOString(),
      end_time: tomorrowEnd.toISOString(),
      timezone: 'Asia/Beirut',
      source: 'online',
      confirmation_token: 'cedars-demo-qr-confirm-2026',
      confirmed_at: now.toISOString(),
      notes: 'Annual preventive cardiology consultation.',
      created_by: internalUserIdByRole.get('receptionist') ?? null,
    },
    {
      id: '60000000-0000-4000-8000-000000000002',
      appointment_number: 'APT-DEMO-2026-0002',
      clinic_id: clinicId,
      doctor_id: doctors[1].id,
      patient_id: patients[0].id,
      service_id: services[1].id,
      status: 'completed',
      start_time: lastWeek.toISOString(),
      end_time: lastWeekEnd.toISOString(),
      timezone: 'Asia/Beirut',
      source: 'reception',
      confirmation_token: 'cedars-demo-qr-past-2026',
      confirmed_at: lastWeek.toISOString(),
      notes: 'Routine checkup completed.',
      created_by: internalUserIdByRole.get('receptionist') ?? null,
    },
  ];

  for (const apt of appointments) {
    const { data: existingApt } = await supabase
      .from('appointments')
      .select('id')
      .eq('id', apt.id)
      .maybeSingle();
    if (!existingApt) {
      assertNoError(await supabase.from('appointments').insert(apt), `appointments (${apt.appointment_number})`);
    }
  }

  console.log('\n[seed-examples] Placeholder Clinic Ready:');
  console.log(`  Name: Cedars Care Clinic (مركز الأرز الطبي)`);
  console.log(`  Slug: ${CLINIC.slug}  ->  /clinics/${CLINIC.slug}`);
  console.log(`  Location: ${CLINIC.area}, Beirut, ${CLINIC.country} (${CLINIC.timezone})`);
  console.log('\n[seed-examples] Example Accounts Provisioned (8 roles):');
  for (const account of ACCOUNTS) {
    console.log(`  - ${account.role.padEnd(13)} | ${account.email.padEnd(25)} | ${account.display_name}`);
  }
  console.log('\n[seed-examples] Shared test password for this run:');
  console.log(`  Password: ${testPassword}`);
  if (generatedPassword) {
    console.log('  (Tip: re-run with SEED_TEST_PASSWORD="YourPassword123!" to choose a custom password.)');
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
