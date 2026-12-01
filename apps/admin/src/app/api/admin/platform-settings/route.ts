import { NextRequest, NextResponse } from 'next/server';
import {
  assertAdminJsonRequest,
  assertAdminOrigin,
  requireAdmin,
  requireSuperAdmin,
} from '@/lib/admin/auth';
import { platformSettingsUpdateSchema } from '@/lib/admin/validators';
import { badRequest, fromZodError } from '@/lib/admin/errors';

export const runtime = 'nodejs';

export const DEFAULT_PLATFORM_SETTINGS = {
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

export async function GET() {
  try {
    const { supabase } = await requireAdmin();
    const { data, error } = await supabase
      .from('platform_settings')
      .select('*')
      .eq('id', 'default')
      .maybeSingle();

    if (error) return badRequest('Unable to load platform settings');
    return NextResponse.json({ data: data ?? DEFAULT_PLATFORM_SETTINGS });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json(
      { code: 'INTERNAL_ERROR', message: 'Failed to load platform settings' },
      { status: 500 },
    );
  }
}

export async function PUT(request: NextRequest) {
  try {
    assertAdminOrigin(request);
    assertAdminJsonRequest(request);
    const { supabase, internalUserId, user } = await requireSuperAdmin();

    const body = await request.json().catch(() => null);
    if (!body) return badRequest('Invalid JSON body');

    const parsed = platformSettingsUpdateSchema.safeParse(body);
    if (!parsed.success) return fromZodError(parsed.error);

    const payload = {
      id: 'default',
      ...parsed.data,
      updated_by: internalUserId,
    };

    const { data, error } = await supabase
      .from('platform_settings')
      .upsert(payload, { onConflict: 'id' })
      .select('*')
      .single();

    if (error || !data) {
      return badRequest('Unable to save platform settings');
    }

    await supabase.from('platform_events').insert({
      event_type: 'platform_settings_updated',
      severity: 'info',
      message: `Platform CMS & PWA settings updated (${parsed.data.pwa_shortcuts.length} shortcuts, ${parsed.data.managed_services.length} services)`,
      actor_id: user.id,
    });

    return NextResponse.json({ data });
  } catch (error: unknown) {
    if (error instanceof NextResponse) return error;
    return NextResponse.json(
      { code: 'INTERNAL_ERROR', message: 'Failed to save platform settings' },
      { status: 500 },
    );
  }
}
