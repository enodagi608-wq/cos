import { getServiceClient } from '@/lib/supabase/service';

export interface PlatformFaqItem {
  id: string;
  question_en: string;
  question_ar: string;
  answer_en: string;
  answer_ar: string;
  active: boolean;
}

export interface PlatformManagedServiceItem {
  id: string;
  name_en: string;
  name_ar: string;
  category: string;
  default_duration_minutes: number;
  active: boolean;
}

export interface PlatformShortcutItem {
  id: string;
  name: string;
  short_name?: string;
  description?: string;
  url: string;
  icon?: string;
}

export interface PlatformSettings {
  id: string;
  platform_name: string;
  short_name: string;
  tagline_en: string;
  tagline_ar: string;
  logo_url: string;
  theme_color: string;
  background_color: string;
  support_email: string;
  support_phone: string;
  rules_en: string;
  rules_ar: string;
  privacy_en: string;
  privacy_ar: string;
  help_title_en: string;
  help_title_ar: string;
  help_content_en: string;
  help_content_ar: string;
  help_faqs: PlatformFaqItem[];
  managed_services: PlatformManagedServiceItem[];
  pwa_shortcuts: PlatformShortcutItem[];
}

export const DEFAULT_PLATFORM_SETTINGS: PlatformSettings = {
  id: 'default',
  platform_name: 'COS',
  short_name: 'COS',
  tagline_en: 'Clinic Operating System',
  tagline_ar: 'نظام تشغيل العيادات',
  logo_url: '/icon.svg',
  theme_color: '#0E7A8B',
  background_color: '#0F172A',
  support_email: 'support@cos.nilelink.app',
  support_phone: '+961 1 000 000',
  rules_en:
    '1. Platform Usage: Clinics must maintain accurate practitioner credentials, schedules, and service details.\n2. Appointments & Check-In: Confirmations, rescheduling, and cancellations follow each clinic\'s published policy.\n3. Subscription Quotas: Active clinics operate within the doctor, staff, patient, appointment, and messaging limits of their active plan.',
  rules_ar:
    '١. استخدام المنصة: تلتزم العيادات بدقة بيانات الأطباء وجداول المواعيد والخدمات.\n٢. المواعيد وتسجيل الحضور: يخضع التأكيد وإعادة الجدولة والإلغاء لسياسة العيادة المختارة.\n٣. حدود الاشتراك: تعمل كل عيادة ضمن حدود الأطباء والموظفين والمرضى والمواعيد المحددة في خطتها.',
  privacy_en:
    'COS isolates every clinic tenant via PostgreSQL Row-Level Security (RLS). Sensitive patient access is logged in an immutable audit trail, and patients may manage privacy preferences from the patient portal.',
  privacy_ar:
    'يعزل نظام COS بيانات كل عيادة بالكامل عبر سياسات الأمان على مستوى الصفوف (RLS)، كما يوثق الوصول للبيانات الحساسة في سجل تدقيق غير قابل للتعديل.',
  help_title_en: 'Help & Support Center',
  help_title_ar: 'مركز المساعدة والدعم',
  help_content_en:
    'Browse operational guides, booking policies, and troubleshooting tips or open a direct clinic support ticket.',
  help_content_ar:
    'تصفح إرشادات التشغيل وسياسات الحجز ونصائح الاستخدام أو افتح تذكرة دعم مباشر لعيادتك.',
  help_faqs: [
    {
      id: 'faq-booking',
      question_en: 'How do patients confirm and check in for an appointment?',
      question_ar: 'كيف يؤكد المرضى مواعيدهم ويسجلون حضورهم؟',
      answer_en:
        'Patients receive a booking confirmation with an interactive QR code and WhatsApp notification. Reception scans the QR code on arrival to check them in immediately.',
      answer_ar:
        'يستلم المريض تأكيد الحجز مع رمز QR وإشعار واتساب، ويقوم الاستقبال بمسح الرمز فور الوصول لتسجيل الحضور.',
      active: true,
    },
    {
      id: 'faq-plans',
      question_en: 'How do subscription plan limits work?',
      question_ar: 'كيف تعمل حدود خطط الاشتراك؟',
      answer_en:
        'Each clinic plan defines limits for doctors, staff members, patients, monthly appointments, storage, and notifications.',
      answer_ar:
        'تحدد كل خطة اشتراك عدد الأطباء والموظفين والمرضى والمواعيد الشهرية ومساحة التخزين والإشعارات.',
      active: true,
    },
  ],
  managed_services: [
    {
      id: 'svc-consultation',
      name_en: 'General Consultation',
      name_ar: 'استشارة عامة',
      category: 'General Medicine',
      default_duration_minutes: 30,
      active: true,
    },
    {
      id: 'svc-dental',
      name_en: 'Dental Checkup & Cleaning',
      name_ar: 'فحص وتنظيف الأسنان',
      category: 'Dentistry',
      default_duration_minutes: 45,
      active: true,
    },
    {
      id: 'svc-pediatrics',
      name_en: 'Pediatric Examination',
      name_ar: 'فحص الأطفال',
      category: 'Pediatrics',
      default_duration_minutes: 30,
      active: true,
    },
  ],
  pwa_shortcuts: [
    {
      id: 'sc-reception',
      name: 'Reception Desk',
      short_name: 'Reception',
      description: 'Open live reception queue & QR check-in',
      url: '/reception',
      icon: '/pwa-192x192.png',
    },
    {
      id: 'sc-appointments',
      name: 'Appointments',
      short_name: 'Schedule',
      description: 'View and manage clinic appointments',
      url: '/appointments',
      icon: '/pwa-192x192.png',
    },
    {
      id: 'sc-patients',
      name: 'Patients',
      short_name: 'Patients',
      description: 'Open patient directory & medical history',
      url: '/patients',
      icon: '/pwa-192x192.png',
    },
    {
      id: 'sc-portal',
      name: 'Patient Portal',
      short_name: 'Portal',
      description: 'Open patient appointments & health profile',
      url: '/patient/dashboard',
      icon: '/pwa-192x192.png',
    },
  ],
};

export function sanitizeLogoUrl(value: unknown): string {
  if (typeof value !== 'string') return DEFAULT_PLATFORM_SETTINGS.logo_url;
  const trimmed = value.trim();
  if (!trimmed) return DEFAULT_PLATFORM_SETTINGS.logo_url;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return trimmed;
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  if (/^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) return trimmed;
  return DEFAULT_PLATFORM_SETTINGS.logo_url;
}

export function sanitizeRelativeShortcutUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null;
  return trimmed;
}

export function normalizePlatformSettings(row?: Record<string, unknown> | null): PlatformSettings {
  if (!row) return DEFAULT_PLATFORM_SETTINGS;

  const faqs = Array.isArray(row.help_faqs)
    ? (row.help_faqs as PlatformFaqItem[]).filter((item) => item && typeof item.id === 'string')
    : DEFAULT_PLATFORM_SETTINGS.help_faqs;

  const services = Array.isArray(row.managed_services)
    ? (row.managed_services as PlatformManagedServiceItem[]).filter((item) => item && typeof item.id === 'string')
    : DEFAULT_PLATFORM_SETTINGS.managed_services;

  const shortcuts = Array.isArray(row.pwa_shortcuts)
    ? (row.pwa_shortcuts as PlatformShortcutItem[])
        .map((item) => {
          const safeUrl = sanitizeRelativeShortcutUrl(item?.url);
          if (!safeUrl || !item?.name) return null;
          return {
            id: String(item.id || safeUrl),
            name: String(item.name).slice(0, 45),
            short_name: item.short_name ? String(item.short_name).slice(0, 20) : undefined,
            description: item.description ? String(item.description).slice(0, 120) : undefined,
            url: safeUrl,
            icon: '/pwa-192x192.png',
          } satisfies PlatformShortcutItem;
        })
        .filter(Boolean) as PlatformShortcutItem[]
    : DEFAULT_PLATFORM_SETTINGS.pwa_shortcuts;

  return {
    id: 'default',
    platform_name:
      typeof row.platform_name === 'string' && row.platform_name.trim()
        ? row.platform_name.trim()
        : DEFAULT_PLATFORM_SETTINGS.platform_name,
    short_name:
      typeof row.short_name === 'string' && row.short_name.trim()
        ? row.short_name.trim().slice(0, 12)
        : DEFAULT_PLATFORM_SETTINGS.short_name,
    tagline_en:
      typeof row.tagline_en === 'string' && row.tagline_en.trim()
        ? row.tagline_en.trim()
        : DEFAULT_PLATFORM_SETTINGS.tagline_en,
    tagline_ar:
      typeof row.tagline_ar === 'string' && row.tagline_ar.trim()
        ? row.tagline_ar.trim()
        : DEFAULT_PLATFORM_SETTINGS.tagline_ar,
    logo_url: sanitizeLogoUrl(row.logo_url),
    theme_color:
      typeof row.theme_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(row.theme_color)
        ? row.theme_color
        : DEFAULT_PLATFORM_SETTINGS.theme_color,
    background_color:
      typeof row.background_color === 'string' && /^#[0-9a-fA-F]{6}$/.test(row.background_color)
        ? row.background_color
        : DEFAULT_PLATFORM_SETTINGS.background_color,
    support_email:
      typeof row.support_email === 'string' && row.support_email.trim()
        ? row.support_email.trim()
        : DEFAULT_PLATFORM_SETTINGS.support_email,
    support_phone:
      typeof row.support_phone === 'string' && row.support_phone.trim()
        ? row.support_phone.trim()
        : DEFAULT_PLATFORM_SETTINGS.support_phone,
    rules_en:
      typeof row.rules_en === 'string' && row.rules_en.trim()
        ? row.rules_en
        : DEFAULT_PLATFORM_SETTINGS.rules_en,
    rules_ar:
      typeof row.rules_ar === 'string' && row.rules_ar.trim()
        ? row.rules_ar
        : DEFAULT_PLATFORM_SETTINGS.rules_ar,
    privacy_en:
      typeof row.privacy_en === 'string' && row.privacy_en.trim()
        ? row.privacy_en
        : DEFAULT_PLATFORM_SETTINGS.privacy_en,
    privacy_ar:
      typeof row.privacy_ar === 'string' && row.privacy_ar.trim()
        ? row.privacy_ar
        : DEFAULT_PLATFORM_SETTINGS.privacy_ar,
    help_title_en:
      typeof row.help_title_en === 'string' && row.help_title_en.trim()
        ? row.help_title_en
        : DEFAULT_PLATFORM_SETTINGS.help_title_en,
    help_title_ar:
      typeof row.help_title_ar === 'string' && row.help_title_ar.trim()
        ? row.help_title_ar
        : DEFAULT_PLATFORM_SETTINGS.help_title_ar,
    help_content_en:
      typeof row.help_content_en === 'string' && row.help_content_en.trim()
        ? row.help_content_en
        : DEFAULT_PLATFORM_SETTINGS.help_content_en,
    help_content_ar:
      typeof row.help_content_ar === 'string' && row.help_content_ar.trim()
        ? row.help_content_ar
        : DEFAULT_PLATFORM_SETTINGS.help_content_ar,
    help_faqs: faqs,
    managed_services: services,
    pwa_shortcuts: shortcuts.length > 0 ? shortcuts : DEFAULT_PLATFORM_SETTINGS.pwa_shortcuts,
  };
}

export async function getPlatformSettings(): Promise<PlatformSettings> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SERVICE_ROLE_KEY) {
    return DEFAULT_PLATFORM_SETTINGS;
  }

  try {
    const service = getServiceClient();
    const { data, error } = await service
      .from('platform_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error || !data) {
      return DEFAULT_PLATFORM_SETTINGS;
    }

    return normalizePlatformSettings(data as Record<string, unknown>);
  } catch {
    return DEFAULT_PLATFORM_SETTINGS;
  }
}
