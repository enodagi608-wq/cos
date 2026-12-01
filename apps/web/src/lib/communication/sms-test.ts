import type { SupabaseClient } from '@supabase/supabase-js';
import { TwilioSmsProvider, normalizePhoneNumber } from '@cos/communication';
import { providerConfigsFromEnv } from './engine';
import { getServiceClient } from '@/lib/supabase/service';

export interface ResolvedTwilioConfig {
  accountSid: string;
  authToken: string;
  fromNumber: string;
}

export interface OwnerSmsDestination {
  clinicName: string;
  ownerUserId: string | null;
  destination: string;
  source: 'owner' | 'clinic';
}

export interface SmsTestStatus {
  twilioConfigured: boolean;
  fromNumberMasked: string | null;
  recipientConfigured: boolean;
  recipientPhoneMasked: string | null;
  recipientSource: 'owner' | 'clinic' | null;
}

export function maskPhoneNumber(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const normalized = normalizePhoneNumber(phone);
  if (!normalized) return null;
  const hasPlus = normalized.startsWith('+');
  const digits = hasPlus ? normalized.slice(1) : normalized;
  if (digits.length <= 4) {
    return `${hasPlus ? '+' : ''}••••`;
  }
  const prefixLen = Math.min(3, Math.max(1, digits.length - 4));
  const prefix = digits.slice(0, prefixLen);
  const suffix = digits.slice(-3);
  return `${hasPlus ? '+' : ''}${prefix}••••${suffix}`;
}

export function getTwilioConfigFromEnv(): ResolvedTwilioConfig | null {
  const raw = providerConfigsFromEnv().twilio as
    | { accountSid?: string; authToken?: string; fromNumber?: string }
    | undefined;
  const accountSid = raw?.accountSid?.trim() ?? '';
  const authToken = raw?.authToken?.trim() ?? '';
  const fromNumber = raw?.fromNumber ? normalizePhoneNumber(raw.fromNumber) : '';
  if (!accountSid || !authToken || !fromNumber) {
    return null;
  }
  return { accountSid, authToken, fromNumber };
}

export async function resolveClinicOwnerSmsDestination(
  supabase: SupabaseClient,
  clinicId: string,
): Promise<{ clinicName: string; ownerUserId: string | null; destination: string | null; source: 'owner' | 'clinic' | null }> {
  const [clinicRes, ownerMembershipRes] = await Promise.all([
    supabase
      .from('clinics')
      .select('id, name, phone')
      .eq('id', clinicId)
      .maybeSingle(),
    supabase
      .from('clinic_users')
      .select('user_id, is_owner, role')
      .eq('clinic_id', clinicId)
      .eq('status', 'active')
      .or('is_owner.eq.true,role.eq.owner'),
  ]);

  const clinic = clinicRes.data as { id?: string; name?: string | null; phone?: string | null } | null;
  const clinicName = clinic?.name?.trim() || 'COS Clinic';

  const memberships = (ownerMembershipRes.data ?? []) as Array<{
    user_id?: string | null;
    is_owner?: boolean | null;
    role?: string | null;
  }>;
  const prioritizedOwner =
    memberships.find((m) => m.is_owner === true) ??
    memberships.find((m) => m.role === 'owner') ??
    null;
  const ownerUserId = prioritizedOwner?.user_id ?? null;

  let ownerPhoneRaw: string | null = null;
  if (ownerUserId) {
    const { data: userRow } = await supabase
      .from('users')
      .select('id, phone')
      .eq('id', ownerUserId)
      .maybeSingle();

    ownerPhoneRaw = (userRow as { phone?: string | null } | null)?.phone ?? null;

    // Non-owner managers/receptionists are blocked by users_select RLS when reading the owner's row.
    // Once clinic membership and ownerUserId are verified above, fetch only the owner's phone if needed.
    if (!ownerPhoneRaw && process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const serviceClient = getServiceClient();
      const { data: serviceUserRow } = await serviceClient
        .from('users')
        .select('id, phone')
        .eq('id', ownerUserId)
        .maybeSingle();
      ownerPhoneRaw = (serviceUserRow as { phone?: string | null } | null)?.phone ?? null;
    }
  }

  const { normalizeSmsDestination } = await import('./status-notifications');
  const normalizedOwnerPhone = ownerPhoneRaw ? normalizeSmsDestination(ownerPhoneRaw) : '';
  if (normalizedOwnerPhone) {
    return {
      clinicName,
      ownerUserId,
      destination: normalizedOwnerPhone,
      source: 'owner',
    };
  }

  const normalizedClinicPhone = clinic?.phone ? normalizeSmsDestination(clinic.phone) : '';
  if (normalizedClinicPhone) {
    return {
      clinicName,
      ownerUserId,
      destination: normalizedClinicPhone,
      source: 'clinic',
    };
  }

  return {
    clinicName,
    ownerUserId,
    destination: null,
    source: null,
  };
}

export async function getSmsTestStatus(
  supabase: SupabaseClient,
  clinicId: string,
): Promise<SmsTestStatus> {
  const twilio = getTwilioConfigFromEnv();
  const ownerInfo = await resolveClinicOwnerSmsDestination(supabase, clinicId);

  return {
    twilioConfigured: Boolean(twilio),
    fromNumberMasked: maskPhoneNumber(twilio?.fromNumber),
    recipientConfigured: Boolean(ownerInfo.destination),
    recipientPhoneMasked: maskPhoneNumber(ownerInfo.destination),
    recipientSource: ownerInfo.source,
  };
}

export async function sendTwilioTestSms(
  config: ResolvedTwilioConfig,
  destination: string,
  clinicName: string,
) {
  const provider = new TwilioSmsProvider({
    accountSid: config.accountSid,
    authToken: config.authToken,
    fromNumber: config.fromNumber,
  });

  const title = 'Test SMS';
  const body = `[${clinicName}] Test SMS: Your Twilio SMS notification settings are working properly.`;
  const result = await provider.send({ to: destination, subject: title, body });
  return { title, body, result };
}
